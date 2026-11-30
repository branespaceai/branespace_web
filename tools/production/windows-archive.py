"""Read protected Windows application records from the already verified archive descriptor."""

import hashlib
import json
import os
import stat
import sys
import zipfile
from pathlib import PureWindowsPath


def inspect():
    expected = json.load(sys.stdin)
    with os.fdopen(3, "rb") as source, zipfile.ZipFile(source) as archive:
        entries = archive.infolist()
        if not 1 <= len(entries) <= 32768:
            raise ValueError("Invalid native archive inventory")
        for name, facts in expected.items():
            matches = [
                entry
                for entry in entries
                if PureWindowsPath(entry.filename).as_posix().casefold() == name
            ]
            if len(matches) != 1:
                raise ValueError("Missing or ambiguous native application record")
            entry = matches[0]
            if (
                entry.filename != name
                or entry.flag_bits & 1
                or stat.S_IFMT(entry.external_attr >> 16) not in (0, stat.S_IFREG)
                or entry.file_size != facts["size"]
                or not 0 < entry.file_size <= 4 * 1024**2
                or hashlib.sha256(archive.read(entry)).hexdigest() != facts["sha256"]
            ):
                raise ValueError("Protected Windows application record differs")


if __name__ == "__main__":
    try:
        inspect()
    except (ValueError, KeyError, OSError, RuntimeError, zipfile.BadZipFile):
        sys.exit(
            "The native Windows archive differs from its selected protected records."
        )
