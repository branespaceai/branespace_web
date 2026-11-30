"""Check the two qualified package records without extracting or executing RPM payloads."""

import json
import sys
import xml.etree.ElementTree as ET

REPO = "{http://linux.duke.edu/metadata/repo}"
COMMON = "{http://linux.duke.edu/metadata/common}"
RPM = "{http://linux.duke.edu/metadata/rpm}"


def require(condition):
    if not condition:
        raise ValueError("Selected CentOS repository and package evidence differ")


def parse_xml(text):
    require("<!DOCTYPE" not in text and "<!ENTITY" not in text)
    return ET.fromstring(text)


def one(parent, name):
    nodes = parent.findall(name)
    require(len(nodes) == 1)
    return nodes[0]


def verify(doc):
    root = parse_xml(doc["repomd"])
    require(root.tag == REPO + "repomd")
    inventory = {row["path"]: row for row in doc["metadata"]}
    seen = set()
    for node in root.findall(REPO + "data"):
        path = one(node, REPO + "location").attrib["href"]
        require(path in inventory and path not in seen)
        seen.add(path)
        row = inventory[path]
        digest = one(node, REPO + "checksum")
        require(digest.attrib == {"type": "sha256"} and digest.text == row["sha256"])
        require(one(node, REPO + "size").text == str(row["size"]))
        if node.attrib.get("type") == "primary":
            open_digest = one(node, REPO + "open-checksum")
            require(
                open_digest.attrib == {"type": "sha256"}
                and open_digest.text == doc["openedSha256"]
            )
            require(one(node, REPO + "open-size").text == str(doc["openedSize"]))
            require(path.endswith(("-primary.xml.gz", "-primary.xml.zst")))
    require(
        seen == set(inventory)
        and len(root.findall(REPO + 'data[@type="primary"]')) == 1
    )
    primary = parse_xml(doc["primary"])
    require(
        primary.tag == COMMON + "metadata" and primary.attrib.get("packages") == "2"
    )
    packages = doc["packages"]
    seen = set()
    for node in primary.findall(COMMON + "package"):
        name = one(node, COMMON + "name").text
        require(
            node.attrib.get("type") == "rpm" and name in packages and name not in seen
        )
        seen.add(name)
        require(one(node, COMMON + "arch").text == doc["arch"])
        version = {"epoch": "0", "ver": doc["version"], "rel": doc["release"]}
        require(one(node, COMMON + "version").attrib == version)
        expected = packages[name]
        digest = one(node, COMMON + "checksum")
        require(
            digest.attrib == {"type": "sha256", "pkgid": "YES"}
            and digest.text == expected["sha256"]
        )
        require(
            one(node, COMMON + "size").attrib.get("package") == str(expected["size"])
        )
        require(
            one(node, COMMON + "location").attrib
            == {"href": "packages/" + expected["sha256"] + ".rpm"}
        )
        if name == "branespace":
            requires = one(one(node, COMMON + "format"), RPM + "requires")
            isa = {"aarch64": "aarch-64", "x86_64": "x86-64"}[doc["arch"]]
            requirements = [
                entry.attrib
                for entry in requires.findall(RPM + "entry")
                if entry.attrib.get("name") == doc["helper"] + "(" + isa + ")"
            ]
            require(
                requirements
                == [{"name": doc["helper"] + "(" + isa + ")", "flags": "EQ", **version}]
            )
    require(seen == set(packages))


if __name__ == "__main__":
    try:
        verify(json.load(sys.stdin))
    except (KeyError, ValueError, TypeError, ET.ParseError):
        sys.exit(
            "The selected CentOS primary catalog does not bind the exact application and helper RPMs."
        )
