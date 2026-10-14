#!/usr/bin/env python3
"""Create a canonical Branespace .bspkg without importing plugin code.

python3 package-plugin.py --canonicalize path/to/plugin
# Commit the canonical source before recording its immutable commit.
python3 package-plugin.py path/to/plugin output.bspkg
"""

import argparse
import io
import json
import os
import stat
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo


def pairs(items):
    value = {}
    for key, item in items:
        if key in value:
            raise ValueError("Duplicate JSON key")
        value[key] = item
    return value


def invalid_number(value):
    raise ValueError("Only integer JSON numbers are supported")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--canonicalize",
        action="store_true",
        help="Rewrite only plugin.json; commit this change before packaging",
    )
    parser.add_argument("directory", type=Path)
    parser.add_argument("output", type=Path, nargs="?")
    args = parser.parse_args()
    root = args.directory
    if root.is_symlink() or not root.is_dir():
        parser.error("Choose a real plugin directory")
    manifest = root / "plugin.json"
    if manifest.is_symlink():
        parser.error("Symlinked manifests are unsupported")
    original = manifest.read_bytes()
    value = json.loads(
        original.decode("utf-8"),
        object_pairs_hook=pairs,
        parse_float=invalid_number,
        parse_constant=invalid_number,
    )
    canonical = json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
        allow_nan=False,
    ).encode("utf-8")
    if args.canonicalize:
        manifest.write_bytes(canonical)
        print("Canonical plugin.json saved. Commit it before packaging.")
        return
    if not args.output or original != canonical:
        parser.error(
            "Provide an output path and canonical plugin.json (use --canonicalize, then commit)"
        )
    if args.output.resolve().is_relative_to(root.resolve()):
        parser.error("Write the package outside the source directory")
    files = {}
    for path in sorted(root.rglob("*")):
        if path.is_symlink():
            parser.error("Symlinks are unsupported")
        if path.is_dir():
            continue
        name = path.relative_to(root).as_posix()
        if (
            not name.isascii()
            or len(name) > 240
            or len(name.split("/")) > 16
            or any(ord(c) < 32 or ord(c) == 127 or c in "\\:" for c in name)
        ):
            parser.error("Unsupported package path")
        descriptor = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
        with os.fdopen(descriptor, "rb") as stream:
            info = os.fstat(stream.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_size > 8 * 1024 * 1024:
                parser.error("Unsupported file or file size")
            files[name] = stream.read(8 * 1024 * 1024 + 1)
        if len(files) > 128 or sum(map(len, files.values())) > 8 * 1024 * 1024:
            parser.error("Package exceeds the intake limit")
    if not {"LICENSE", "plugin.json"} <= files.keys() or not files["LICENSE"]:
        parser.error("A manifest and complete license text are required")
    if len({name.lower() for name in files}) != len(files):
        parser.error("Case-insensitive path collision")
    output = io.BytesIO()
    with ZipFile(output, "w", compression=ZIP_STORED, allowZip64=False) as package:
        for name, data in files.items():
            member = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            member.create_system = 3
            member.external_attr = 0o100644 << 16
            package.writestr(member, data)
    raw = output.getvalue()
    if len(raw) > 8 * 1024 * 1024:
        parser.error("Package exceeds the intake limit")
    with args.output.open("xb") as stream:
        stream.write(raw)
    print(
        "Canonical package saved. Use the exact committed source directory and commit in the portal."
    )


if __name__ == "__main__":
    main()
