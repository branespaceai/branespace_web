"""Materialize only the digest-pinned native publisher inputs in a fresh directory."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import tarfile
import urllib.parse
import urllib.request

DIGEST = re.compile(r"[0-9a-f]{64}")
ROOT = "https://branespace.ai"
MAX_OBJECT = 2 * 1024**3


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def private_write(path, data):
    with path.open("xb") as stream:
        stream.write(data)


class SameOrigin(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, message, headers, url):
        require(
            urllib.parse.urlsplit(url)[:2] == ("https", "branespace.ai"),
            "unexpected release origin",
        )
        return super().redirect_request(req, fp, code, message, headers, url)


def check_object(digest, size):
    require(DIGEST.fullmatch(digest) and type(size) is int and 0 < size <= MAX_OBJECT,
            "invalid object identity")


def verified_copy(stream, target, expected, size):
    check_object(expected, size)
    digest = hashlib.sha256()
    remaining = size
    with target.open("xb") as dest:
        while remaining:
            block = stream.read(min(1024 * 1024, remaining))
            require(block, "incomplete release object")
            dest.write(block)
            digest.update(block)
            remaining -= len(block)
        require(
            not stream.read(1) and digest.hexdigest() == expected,
            "release object differs",
        )


def safe_path(root, relative):
    p = PurePosixPath(relative)
    require(
        not p.is_absolute()
        and p.as_posix() == relative
        and ".." not in p.parts
        and all(re.fullmatch(r"[a-zA-Z0-9_+.~=-]+", v) for v in p.parts),
        "invalid repository path",
    )
    return root.joinpath(*p.parts)


def output_paths(directory, layout):
    roots = [directory / f"repository-{i}" for i in range(len(layout["trees"]))]
    targets, copies = {}, []

    def paths(value):
        if isinstance(value, list):
            return [paths(item) for item in value]
        if isinstance(value, dict):
            if set(value) == {"blob"}:
                digest = value["blob"]
                require(digest in layout["sizes"], "missing input")
                return str(targets.setdefault(digest, directory / "objects" / digest))
            if set(value) == {"tree"}:
                i = value["tree"]
                require(type(i) is int and 0 <= i < len(roots), "missing repository")
                return str(roots[i])
            return {k: paths(v) for k, v in value.items()}
        require(not isinstance(value, str) or not value.startswith("/"), "unexpected absolute path")
        return value

    # Keep explicit blobs in objects/. Write a tree-only digest straight to its first use.
    sources = paths(layout["sources"])
    for root, files in zip(roots, layout["trees"], strict=True):
        root.mkdir()
        windows = set(files) == {
            "BranespaceInstaller.exe", "application.zip", "payload.cat", "payload.json",
        }
        for relative, digest in files.items():
            require((windows or relative.startswith("production/")) and digest in layout["sizes"],
                    "invalid native feed input")
            dest = safe_path(root, relative)
            dest.parent.mkdir(parents=True, exist_ok=True)
            if digest in targets:
                copies.append((digest, dest))
            else:
                targets[digest] = dest
    return sources, targets, copies


def fetch(item):
    path, target, digest, size = item
    origin = urllib.request.build_opener(SameOrigin())
    origin.addheaders = [("User-Agent", "Branespace release verification"), ("Accept-Encoding", "identity")]
    with origin.open(ROOT + path, timeout=120) as stream:
        verified_copy(stream, target, digest, size)


def restore(archive, directory, archive_digest, selection_digest, active_base):
    os.umask(0o077)
    require(sha(archive) == archive_digest, "release transport digest differs")
    directory.mkdir(mode=0o700)
    objects = directory / "objects"
    objects.mkdir()
    with tarfile.open(archive, "r:") as package:
        members = {}
        for entry in package:
            require(
                entry.isfile()
                and entry.name not in members
                and (
                    entry.name in {"layout.json", "base.json", "selection.json"}
                    or DIGEST.fullmatch(entry.name)
                )
                and 0 < entry.size <= MAX_OBJECT
                and len(members) < 1024,
                "unexpected release transport member",
            )
            members[entry.name] = entry
        for name in ("layout.json", "base.json", "selection.json"):
            entry = members.pop(name)
            require(entry.size <= 1024 * 1024, "oversize release control")
            private_write(directory / name, package.extractfile(entry).read())
        base = directory / "base.json"
        selection = directory / "selection.json"
        require(
            sha(base) == active_base
            and sha(selection) == selection_digest
            and json.loads(selection.read_bytes())["baseSha256"] == active_base,
            "protected selection differs",
        )
        layout = json.loads((directory / "layout.json").read_bytes())
        require(
            set(layout) == {"sources", "sizes", "trees"}
            and len(layout["sizes"]) < 1024,
            "invalid transport layout",
        )
        prior = {row["sha256"]: row for row in json.loads(base.read_bytes())["files"]}
        sources, targets, copies = output_paths(directory, layout)
        retained = []
        for digest, size in layout["sizes"].items():
            check_object(digest, size)
            target = targets.get(digest, objects / digest)
            entry = members.pop(digest, None)
            if entry is not None:
                require(entry.size == size, "member length differs")
                with package.extractfile(entry) as stream:
                    verified_copy(stream, target, digest, size)
            else:
                row = prior[digest]
                urlpath = row["path"]
                require(row["size"] == size and urlpath.startswith("/downloads/")
                        and urllib.parse.urlsplit(urlpath).path == urlpath, "unrecognized retained download")
                retained.append((urlpath, target, digest, size))
        require(not members, "unused release transport member")
    retained.sort(key=lambda item: item[3], reverse=True)
    with ThreadPoolExecutor(4) as pool:
        for i in range(0, len(retained), 4):
            list(pool.map(fetch, retained[i:i+4]))
    for digest, dest in copies:
        with targets[digest].open("rb") as stream:
            verified_copy(stream, dest, digest, layout["sizes"][digest])
    pending = directory / "SOURCES.part"
    private_write(pending, json.dumps(sources).encode())
    require(not os.path.lexists(directory / "SOURCES.json"), "unexpected source manifest")
    pending.rename(directory / "SOURCES.json")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("archive", type=Path)
    p.add_argument("directory", type=Path)
    p.add_argument("archive_digest")
    p.add_argument("selection_digest")
    p.add_argument("active_base")
    a = p.parse_args()
    restore(a.archive, a.directory, a.archive_digest, a.selection_digest, a.active_base)
