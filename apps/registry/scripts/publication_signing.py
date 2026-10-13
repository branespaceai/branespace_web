"""Operator-owned TUF signing; key material never appears in command output."""

import base64
import os
import stat
from datetime import UTC, datetime, timedelta
from pathlib import Path

from cryptography.hazmat.primitives.serialization import (
    Encoding,
    PrivateFormat,
    NoEncryption,
    load_pem_private_key,
)
from securesystemslib.signer import CryptoSigner
from tuf.api.metadata import (
    MetaFile,
    Metadata,
    Root,
    Snapshot,
    TargetFile,
    Targets,
    Timestamp,
)

ROLES = ("root", "targets", "snapshot", "timestamp")


def private_read(path: Path) -> bytes:
    descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(descriptor, "rb") as stream:
        info = os.fstat(stream.fileno())
        if (
            not stat.S_ISREG(info.st_mode)
            or info.st_uid != os.getuid()
            or info.st_mode & 0o077
            or info.st_size > 65536
        ):
            raise ValueError("Signing authority must be a private, owned regular file.")
        return stream.read(65537)


def private_write(path: Path, raw: bytes):
    descriptor = os.open(
        path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600
    )
    with os.fdopen(descriptor, "wb") as stream:
        stream.write(raw)
        stream.flush()
        os.fsync(stream.fileno())


def initialize_keys(directory: Path):
    directory.mkdir(mode=0o700, parents=True, exist_ok=False)
    signers = {role: CryptoSigner.generate_ed25519() for role in ROLES}
    for role, signer in signers.items():
        private_write(directory / f"{role}.pem", signer.private_bytes)
    root = Root(
        expires=datetime.now(UTC) + timedelta(days=365), consistent_snapshot=True
    )
    for role, signer in signers.items():
        root.add_key(signer.public_key, role)
    metadata = Metadata(root)
    metadata.sign(signers["root"])
    private_write(directory / "root.json", metadata.to_bytes())
    import secrets

    private_write(directory / "owner-token", secrets.token_urlsafe(48).encode())


def signer(directory: Path, role: str):
    if role not in ROLES:
        raise ValueError("Unknown signing role.")
    return CryptoSigner(
        load_pem_private_key(private_read(directory / f"{role}.pem"), None)
    )


def worker_secrets(directory: Path):
    result = {
        "REGISTRY_PUBLICATION_TOKEN": private_read(directory / "owner-token").decode()
    }
    for role in ("timestamp", "snapshot"):
        key = load_pem_private_key(private_read(directory / f"{role}.pem"), None)
        der = key.private_bytes(Encoding.DER, PrivateFormat.PKCS8, NoEncryption())
        result[f"REGISTRY_TUF_{role.upper()}_KEY"] = base64.b64encode(der).decode()
    return result


def signed_metadata(
    directory: Path, new_targets: dict[str, bytes], previous: dict[str, bytes]
):
    now = datetime.now(UTC)
    current = {role: Metadata.from_bytes(raw) for role, raw in previous.items()}
    targets = Targets(
        version=(current["targets"].signed.version + 1 if "targets" in current else 1),
        expires=now + timedelta(days=89),
    )
    if "targets" in current:
        targets.targets.update(current["targets"].signed.targets)
    for path, raw in new_targets.items():
        target = TargetFile.from_data(path, raw, ["sha256"])
        if (
            path in targets.targets
            and targets.targets[path].to_dict() != target.to_dict()
        ):
            raise ValueError("Immutable target already identifies different bytes.")
        targets.targets[path] = target

    def sign(value, role):
        result = Metadata(value)
        result.sign(signer(directory, role))
        return result.to_bytes()

    targets_raw = sign(targets, "targets")
    snapshot_version = (
        current["snapshot"].signed.version + 1 if "snapshot" in current else 1
    )
    snapshot_raw = sign(
        Snapshot(
            version=snapshot_version,
            expires=now + timedelta(days=6),
            meta={
                "targets.json": MetaFile.from_data(
                    targets.version, targets_raw, ["sha256"]
                )
            },
        ),
        "snapshot",
    )
    timestamp_version = (
        current["timestamp"].signed.version + 1 if "timestamp" in current else 1
    )
    timestamp_raw = sign(
        Timestamp(
            version=timestamp_version,
            expires=now + timedelta(hours=23),
            snapshot_meta=MetaFile.from_data(
                snapshot_version, snapshot_raw, ["sha256"]
            ),
        ),
        "timestamp",
    )
    return {
        "root": private_read(directory / "root.json"),
        "targets": targets_raw,
        "snapshot": snapshot_raw,
        "timestamp": timestamp_raw,
    }
