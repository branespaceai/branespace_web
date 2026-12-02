"""Verify RPM metadata, exact application/helper dependencies and retained package pairs."""

import json
import re
import sys
import xml.etree.ElementTree as ET

REPO = "{http://linux.duke.edu/metadata/repo}"
COMMON = "{http://linux.duke.edu/metadata/common}"
RPM = "{http://linux.duke.edu/metadata/rpm}"


def require(condition):
    if not condition:
        raise ValueError("Selected DNF 4 repository and package evidence differ")


def parse_xml(text):
    require("<!DOCTYPE" not in text and "<!ENTITY" not in text)
    return ET.fromstring(text)


def one(parent, name):
    nodes = parent.findall(name)
    require(len(nodes) == 1)
    return nodes[0]


def catalog(doc):
    root = parse_xml(doc["repomd"])
    require(root.tag == REPO + "repomd")
    inventory = {row["path"]: row for row in doc["metadata"]}
    bound = {}
    seen = set()
    for node in root.findall(REPO + "data"):
        path = one(node, REPO + "location").attrib["href"]
        kind = node.attrib["type"]
        require(path in inventory and path not in seen and kind not in bound)
        seen.add(path)
        row = inventory[path]
        digest = one(node, REPO + "checksum")
        require(digest.attrib == {"type": "sha256"} and digest.text == row["sha256"])
        require(one(node, REPO + "size").text == str(row["size"]))
        bound[kind] = path
        if kind == "primary":
            open_digest = one(node, REPO + "open-checksum")
            require(open_digest.attrib == {"type": "sha256"} and re.fullmatch("[a-f0-9]{64}", open_digest.text))
            require(path.endswith(("-primary.xml.gz", "-primary.xml.zst")))
            opened = {"path": path, "openSha": open_digest.text, "size": int(one(node, REPO + "open-size").text)}
            require(0 < opened["size"] <= 1024 * 1024)
    require("primary" in bound)
    return {"primary": opened, "paths": sorted(seen)}


def packages(xml, doc, revision):
    root = parse_xml(xml)
    rows = root.findall(COMMON + "package")
    require(root.tag == COMMON + "metadata" and root.get("packages") == str(len(rows)) and 2 <= len(rows) <= 128)
    result = {}
    for node in rows:
        name = one(node, COMMON + "name").text
        evr = one(node, COMMON + "version").attrib
        release = evr.get("rel", "")
        require(re.fullmatch(r"[1-9][0-9]{0,3}", release) and int(release) <= revision)
        require(evr == {"epoch": "0", "ver": doc["version"], "rel": release})
        require(name in ("branespace", doc["helper"]) and (name, release) not in result)
        require(node.attrib.get("type") == "rpm" and one(node, COMMON + "arch").text == doc["arch"])
        digest = one(node, COMMON + "checksum")
        require(digest.attrib == {"type": "sha256", "pkgid": "YES"} and re.fullmatch(r"[a-f0-9]{64}", digest.text))
        require(one(node, COMMON + "location").attrib == {"href": "packages/" + digest.text + ".rpm"})
        size = int(one(node, COMMON + "size").attrib["package"])
        require(size > 0)
        if name == "branespace":
            requires = one(one(node, COMMON + "format"), RPM + "requires")
            isa = {"aarch64": "aarch-64", "x86_64": "x86-64"}[doc["arch"]]
            helper = doc["helper"] + "(" + isa + ")"
            required = [e.attrib for e in requires.findall(RPM + "entry") if e.get("name") == helper]
            require(required == [{"name": helper, "flags": "EQ", **evr}])
        result[name, release] = (digest.text, size)
    require(all((name, rel) in result for _, rel in result for name in ("branespace", doc["helper"])))
    require(len(set(row[0] for row in result.values())) == len(result) and (doc["helper"], str(revision)) in result)
    return result


def verify(doc):
    release = doc["release"]
    current = packages(doc["primary"], doc, int(release))
    previous = {}
    if "previous" in doc:
        prior = doc["previous"]
        require(prior["revision"] < int(release))
        previous = packages(prior["primary"], doc, prior["revision"])
    require(current == {**previous, **{(name, release): (row["sha256"], row["size"]) for name, row in doc["current"].items()}})
    require(dict(current.values()) == doc["packages"])


if __name__ == "__main__":
    try:
        body = json.load(sys.stdin)
        if sys.argv[1:] == ["--root"]:
            print(json.dumps(catalog(body)))
        else:
            verify(body)
    except (KeyError, ValueError, TypeError, ET.ParseError):
        sys.exit("The selected DNF 4 primary catalog does not bind the exact application and helper RPMs.")
