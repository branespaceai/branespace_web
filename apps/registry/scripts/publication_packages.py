"""Prepare complete inert packages from exact clean first-party Git coordinates."""

import json
import re
import subprocess
from pathlib import Path

from branespace import release_identity
from branespace.app.runtime.plugins.catalog_metadata import read_plugin_catalog_metadata
from branespace.app.runtime.plugins.sources import discover_source_plugins
from branespace.app.runtime.registry_acquisition.archive import (
    package_bytes,
    verify_archive,
)
from branespace.app.runtime.registry_acquisition.profile import (
    PROFILE,
    closed,
    digest,
    encode,
    release_document,
)

REPOSITORY = "https://github.com/branespaceai/branespace_plugins"
# Reviewed, explicitly synthetic RSA test vectors with no external account.
# Keep corresponding test source in the AGPL package; changed bytes require review.
SYNTHETIC_KEY_FIXTURES = {
    "channel.googlechat/tests/doubles.py":
        "cb164388bc5b43354ba626b262aef7416ac3fda7ee083e6cd3892f6d084415c6",
}


def git(root, *args, input=None):
    return subprocess.run(
        ["git", "-C", str(root), *args],
        input=input,
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    ).stdout


def source_contents(root: Path, commit: str, subpath: str):
    entries = git(root, "ls-tree", "-r", "-z", commit, "--", subpath).split(b"\0")
    items = []
    for entry in entries:
        if not entry:
            continue
        info, raw_path = entry.split(b"\t", 1)
        mode, kind, object_id = info.split()
        if mode not in {b"100644", b"100755"} or kind != b"blob":
            raise ValueError(
                "Package source contains an indirect or unsupported Git entry."
            )
        name = raw_path.decode().removeprefix(subpath + "/")
        if name == raw_path.decode():
            raise ValueError("Package source escaped its exact subpath.")
        if re.search(
            r"(^|/)(\.env|\.dev\.vars|id_rsa|id_ed25519)$|\.(pem|p12|pfx)$", name
        ):
            raise ValueError(
                f"Package source contains a credential-shaped path: {name}"
            )
        items.append((name, object_id))
    stream = git(
        root, "cat-file", "--batch", input=b"".join(oid + b"\n" for _, oid in items)
    )
    contents, offset = {}, 0
    for name, oid in items:
        newline = stream.index(b"\n", offset)
        actual, kind, size = stream[offset:newline].split()
        if actual != oid or kind != b"blob":
            raise ValueError("Git object readback changed.")
        length = int(size)
        raw = stream[newline + 1 : newline + 1 + length]
        offset = newline + 2 + length
        # Reject encoded key material, not a parser's literal PEM delimiter.
        if re.search(
            rb"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----[\r\n]+"
            rb"[A-Za-z0-9+/=\r\n]{32,}-----END (?:[A-Z]+ )?PRIVATE KEY-----",
            raw,
        ) and SYNTHETIC_KEY_FIXTURES.get(subpath + "/" + name) != digest(raw):
            raise ValueError(f"Package source contains private-key material: {name}")
        contents[name] = raw
    if offset != len(stream):
        raise ValueError("Git object readback is incomplete.")
    return contents


def release_compatibility(manifest, host, selected, requires_hf5, registry_id):
    host = closed(host, "platforms architectures")
    core_version = release_identity.__version__
    if requires_hf5 is not None:
        core_version = getattr(release_identity, "REGISTRY_CORE_COMPATIBILITY", None)
        if (
            core_version != "0.1.0-hf5"
            or selected != {manifest["id"]}
            or requires_hf5 != manifest["version"]
        ):
            raise ValueError("The selected release or Core does not match --requires-hf5.")
    elif registry_id == "ai.branespace.registry.official":
        # Older Core checkouts expose only their exact distribution version.
        core_version = getattr(release_identity, "REGISTRY_CORE_BASELINE", core_version)
        if core_version != "0.1.0":
            raise ValueError("Unsupported official Core baseline.")
    return {"python": "3.14", "coreVersion": core_version, **host}


def package_source(coordinate, manifest, contents, host):
    """Consume only the operator's approval from the private compatibility copy."""
    names = (*contents, *manifest.runtime_artifacts, *manifest.migrations)
    if any(name.casefold() == "source.json" for name in names):
        raise ValueError("SOURCE.json is reserved for publisher provenance.")
    if "onboarding" not in host:
        return encode(coordinate)

    from branespace.app.services.onboarding import provider_catalog
    from branespace.kernel.services.extensions.plugins import activation, manifest_loader

    version = host.pop("onboarding")
    if (
        version != manifest.version
        or not re.fullmatch(r"(?:0|[1-9][0-9]{0,5})(?:\.(?:0|[1-9][0-9]{0,5})){2}", version)
        or manifest.id not in provider_catalog.onboarding_provider_policy().by_plugin_id
        or manifest.type != "provider"
        or not manifest.runtime_artifacts
        or not contents.keys() >= set(manifest.runtime_artifacts)
        or manifest != manifest_loader.validate_plugin_manifest(json.loads(contents["plugin.json"]))
    ):
        raise ValueError("Expected an exact known onboarding provider release.")
    return encode({**coordinate, "onboarding": activation.manifest_contract_digest(manifest)})


def prepare(
    *,
    root: Path,
    source_roots: list[Path],
    registry_id: str,
    compatibility: dict,
    selected: set[str],
    requires_hf5: str | None = None,
):
    root = root.resolve(strict=True)
    if Path(git(root, "rev-parse", "--show-toplevel").decode().strip()) != root:
        raise ValueError("Publication requires the explicit plugin repository root.")
    if git(root, "status", "--porcelain"):
        raise ValueError("Publication source must be a clean committed repository.")
    remote = git(root, "remote", "get-url", "origin").decode().strip()
    if remote not in {
        REPOSITORY,
        REPOSITORY + ".git",
        "git@github.com:branespaceai/branespace_plugins.git",
    }:
        raise ValueError(
            "Publication source must be the approved official plugin monorepo."
        )
    commit = git(root, "rev-parse", "HEAD").decode().strip()
    discovery = discover_source_plugins(source_roots)
    if discovery.errors or discovery.conflicts:
        raise ValueError("Explicit plugin discovery is incomplete or conflicting.")
    records = [
        record
        for record in discovery.records
        if not selected or record.manifest.id in selected
    ]
    if selected and {record.manifest.id for record in records} != selected:
        raise ValueError("A requested publication plugin was not discovered.")
    for plugin_id, host in compatibility.items():
        if not isinstance(host, dict):
            raise ValueError("Expected a compatibility object for each plugin.")
        if "onboarding" in host and plugin_id not in selected:
            raise ValueError("Select each onboarding provider with --plugin.")
    license_text = git(root, "show", commit + ":LICENSE")
    releases, objects, targets = [], {}, {}
    for record in records:
        source = Path(record.manifest_path).parent
        subpath = source.relative_to(root).as_posix()
        contents = source_contents(root, commit, subpath)
        if "LICENSE" in contents and contents["LICENSE"] != license_text:
            contents["LICENSE.component"] = contents["LICENSE"]
        contents["LICENSE"] = license_text
        manifest = json.loads(contents["plugin.json"])
        coordinate = {"repository": REPOSITORY, "commit": commit, "subpath": subpath}
        host = compatibility[manifest["id"]].copy()
        contents["SOURCE.json"] = package_source(coordinate, record.manifest, contents, host)
        catalog = read_plugin_catalog_metadata(source / "plugin.json", manifest["id"])
        raw = package_bytes(contents)
        release = {
            "schemaVersion": 1,
            "profile": PROFILE,
            "registryId": registry_id,
            "pluginId": manifest["id"],
            "version": manifest["version"],
            "name": manifest["name"],
            "manifestSha256": digest(contents["plugin.json"]),
            "package": {
                "target": f"packages/{digest(raw)}.bspkg",
                "sha256": digest(raw),
                "sizeBytes": len(raw),
            },
            "source": coordinate,
            "license": "AGPL-3.0-only",
            "compatibility": release_compatibility(
                manifest, host, selected, requires_hf5, registry_id
            ),
            "files": [
                {"path": name, "sha256": digest(data), "sizeBytes": len(data)}
                for name, data in sorted(contents.items())
            ],
        }
        release_raw = encode(release)
        validated = release_document(
            release_raw,
            registry_id=registry_id,
            plugin_id=manifest["id"],
            version=manifest["version"],
        )
        verify_archive(raw, validated)
        summary = (
            catalog.get("summary")
            or (manifest.get("skills") or [{}])[0].get("description")
            or manifest["name"]
        )
        description = catalog.get("description") or summary
        category = (
            "skills"
            if manifest["type"] == "skill"
            else "providers"
            if "provider" in subpath
            else "plugins"
        )
        releases.append(
            {
                "releaseSha256": digest(release_raw),
                "manifest": contents["plugin.json"].decode(),
                "summary": summary,
                "description": description,
                "category": category,
            }
        )
        for logical, data in (
            (release["package"]["target"], raw),
            (f"releases/{manifest['id']}/{manifest['version']}.json", release_raw),
        ):
            objects[digest(data)] = data
            targets[logical] = data
    if git(root, "rev-parse", "HEAD").decode().strip() != commit or git(
        root, "status", "--porcelain"
    ):
        raise ValueError("Plugin source coordinate changed during preparation.")
    return releases, objects, targets
