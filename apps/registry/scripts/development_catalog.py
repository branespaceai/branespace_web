"""Prepare inert, non-publishable Registry snapshots from explicitly selected sources.

Run with the selected Core's Python environment. Nothing loads plugin code, contacts
Git remotes, changes a Branespace home, or writes a Registry database.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import subprocess
import sys
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo

CATALOG_MODE = "local-development-v1"
MAX_PLUGINS = 64
MAX_PACKAGE_BYTES = 67_108_864
PUBLISHER = "local-development"
COMPATIBILITY = {"kernel": "unqualified-development", "platforms": []}
NOTICE = "Local development snapshot; not a published or qualified release."


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def git_coordinate(path: Path) -> dict:
    def git(*args: str) -> str | None:
        result = subprocess.run(
            ["git", "-C", str(path), *args],
            capture_output=True,
            text=True,
            timeout=10,
        )
        return result.stdout.strip() if result.returncode == 0 else None

    commit = git("rev-parse", "HEAD")
    return {
        "commit": commit,
        "dirty": bool(git("status", "--porcelain", "--untracked-files=normal")) if commit else None,
        "nonPublishable": True,
    }


def read_sources(path: Path) -> list[Path]:
    if path.stat().st_size > 65_536:
        raise ValueError("Source selection exceeds 65536 bytes.")
    selection = json.loads(path.read_text())
    if set(selection) != {"schemaVersion", "plugins"} or selection["schemaVersion"] != 1:
        raise ValueError("Expected schemaVersion 1 and an explicit plugins list.")
    entries = selection["plugins"]
    if not isinstance(entries, list) or not 1 <= len(entries) <= MAX_PLUGINS:
        raise ValueError(f"Select 1 through {MAX_PLUGINS} plugin directories.")
    sources = []
    for entry in entries:
        if set(entry) != {"path", "nonPublishable"} or entry["nonPublishable"] is not True:
            raise ValueError("Every source must explicitly declare nonPublishable: true.")
        if not isinstance(entry["path"], str) or not entry["path"]:
            raise ValueError("Every source needs an explicit directory path.")
        source = (path.parent / entry["path"]).resolve(strict=True)
        if not source.is_dir():
            raise ValueError("A selected source is not a directory.")
        sources.append(source)
    if len(set(sources)) != len(sources):
        raise ValueError("Duplicate source directory.")
    return sources


def validate_listing(manifest, summary: str) -> None:
    from branespace.app.services.extensions.registry.contracts import (
        RegistryProtocolValidationError,
    )
    from branespace.app.services.extensions.registry.parsing import parse_registry_catalog_page

    # Core's source manifest and its remote catalog protocol have different bounds.
    # Validate the inert listing too; one invalid item would reject a whole page.
    item = {
        "id": manifest.id,
        "slug": "plugin-" + digest(manifest.id.encode()),
        "displayName": manifest.name,
        "summary": summary,
        "currentVersion": manifest.version,
        "releaseChannel": "alpha",
        "publisher": {
            "id": PUBLISHER,
            "slug": PUBLISHER,
            "displayName": "Local development",
            "description": NOTICE,
            "verification": "unverified",
        },
        "trustMode": "trusted-native",
        "verification": "unverified",
        "categories": ["Development snapshots"],
        "tags": ["development", "non-publishable"],
        "iconUrl": "/icons/agentic.svg",
        "licenseSpdx": "NOASSERTION",
        "compatibility": COMPATIBILITY,
        "updatedAt": "1970-01-01T00:00:00Z",
        "featured": True,
        "official": False,
    }
    try:
        parse_registry_catalog_page(
            {"items": [item], "page": 1, "pageSize": 1, "total": 1, "totalPages": 1},
            approved_base_url="http://127.0.0.1:5179",
            expected_page=1,
            expected_page_size=1,
        )
    except RegistryProtocolValidationError as error:
        raise ValueError(f"Registry listing validation failed: {error}") from error


def prepare_plugin(source: Path) -> tuple[dict, bytes]:
    from branespace.app.runtime.plugins.artifacts import (
        snapshot_plugin_runtime_artifact_stage,
        stage_plugin_runtime_artifacts,
    )
    from branespace.app.runtime.plugins.catalog_metadata import read_plugin_catalog_metadata
    from branespace.app.runtime.plugins.manifest_io import load_plugin_manifest

    manifest_path = source / "plugin.json"
    manifest = load_plugin_manifest(manifest_path)
    metadata = read_plugin_catalog_metadata(manifest_path, manifest.id)
    summary = metadata.get("summary") or manifest.name
    description = metadata.get("description") or summary
    validate_listing(manifest, summary)
    raw = manifest_path.read_bytes()
    if len(raw) > 262_144 or json.loads(raw)["id"] != manifest.id:
        raise ValueError("Manifest changed during validation.")
    # Capture only declared artifacts/migrations through Core's inert file boundary.
    # The bytes are never imported or executed. Arbitrary repository files, dotfiles,
    # credentials, build caches and undeclared documentation are not packaged.
    paths = tuple(dict.fromkeys((*manifest.runtime_artifacts, *manifest.migrations)))
    contents = {"plugin.json": raw}
    if paths:
        with tempfile.TemporaryDirectory(prefix="registry-source-stage-") as temporary:
            staged = stage_plugin_runtime_artifacts(
                app_home=Path(temporary),
                plugin_id=manifest.id,
                source_root=source,
                artifact_paths=paths,
            )
            snapshot = snapshot_plugin_runtime_artifact_stage(
                app_home=Path(temporary),
                plugin_id=manifest.id,
                runtime_artifact_revision=staged.runtime_artifact_revision,
            )
            if "plugin.json" in dict(snapshot.contents):
                raise ValueError("Runtime artifacts must not shadow the manifest.")
            contents.update(snapshot.contents)
    if load_plugin_manifest(manifest_path) != manifest or manifest_path.read_bytes() != raw:
        raise ValueError("Manifest changed while capturing its declared files.")
    output = io.BytesIO()
    with ZipFile(output, "w", compression=ZIP_STORED) as archive:
        for name, data in sorted(contents.items()):
            member = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            member.create_system = 3
            member.external_attr = 0o100644 << 16
            archive.writestr(member, data)
    package = output.getvalue()
    if len(package) > MAX_PACKAGE_BYTES:
        raise ValueError("Development package exceeds the Registry's 64 MiB envelope.")
    coordinate = git_coordinate(source)
    return {
        "id": manifest.id,
        "name": manifest.name,
        "version": manifest.version,
        "catalogSummary": summary,
        "catalogDescription": description,
        "source": {"path": str(source), **coordinate},
        "manifest": raw.decode("utf-8"),
        "manifestSha256": digest(raw),
        "artifactSha256": digest(package),
        "artifactSizeBytes": len(package),
        "files": [
            {"path": name, "sha256": digest(data), "sizeBytes": len(data)}
            for name, data in sorted(contents.items())
        ],
    }, package


def sql_value(value) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def insert(table: str, values: dict, suffix: str = "") -> str:
    return (
        f"INSERT INTO {table} ({', '.join(values)}) VALUES "
        f"({', '.join(sql_value(value) for value in values.values())}) {suffix};"
    )


def import_sql(bundle: dict) -> str:
    """One D1 execute batch: reject collisions before changing current pointers."""
    now = bundle["preparedAt"]
    statements = [
        "-- Local development only. Never execute against a production database.",
        "CREATE TABLE registry_import_guard (reason TEXT CONSTRAINT registry_catalog_conflict CHECK (reason IS NULL));",
        "INSERT INTO registry_import_guard SELECT 'wrong catalog mode' FROM registry_metadata "
        f"WHERE key = 'catalog_mode' AND value != {sql_value(CATALOG_MODE)};",
    ]
    for plugin in bundle["plugins"]:
        # A reviewed bundle is a snapshot, not permission to replace a newer
        # advertisement when an old import is replayed after another update.
        statements.append(
            "INSERT INTO registry_import_guard SELECT 'stale reviewed snapshot; prepare again' "
            f"FROM plugins WHERE id = {sql_value(plugin['id'])} "
            f"AND updated_at > {sql_value(now)};"
        )
        pid, version = sql_value(plugin["id"]), sql_value(plugin["version"])
        # Never relabel changed bytes under an existing immutable release coordinate.
        statements.append(
            "INSERT INTO registry_import_guard SELECT 'release bytes changed; bump the plugin version' "
            f"FROM plugin_versions WHERE plugin_id = {pid} AND version = {version} AND "
            f"(manifest_sha256 != {sql_value(plugin['manifestSha256'])} OR "
            f"artifact_sha256 != {sql_value(plugin['artifactSha256'])} OR "
            f"artifact_size_bytes != {plugin['artifactSizeBytes']});"
        )
        statements.append(
            "INSERT INTO registry_import_guard SELECT 'plugin belongs to another publisher' "
            f"FROM plugins WHERE id = {pid} AND publisher_id != '{PUBLISHER}' AND "
            "EXISTS (SELECT 1 FROM plugin_versions v WHERE v.plugin_id = plugins.id "
            "AND v.status != 'quarantined');"
        )
    statements += [
        "DROP TABLE registry_import_guard;",
        insert(
            "registry_metadata",
            {"key": "catalog_mode", "value": CATALOG_MODE, "updated_at": now},
            "ON CONFLICT(key) DO NOTHING",
        ),
        insert(
            "publishers",
            {
                "id": PUBLISHER,
                "slug": PUBLISHER,
                "display_name": "Local development",
                "description": NOTICE,
                "verification_status": "unverified",
                "created_at": now,
                "updated_at": now,
            },
            "ON CONFLICT(id) DO NOTHING",
        ),
        insert(
            "categories",
            {"id": "development", "name": "Development snapshots", "description": NOTICE},
            "ON CONFLICT(id) DO NOTHING",
        ),
    ]
    for plugin in bundle["plugins"]:
        pid = sql_value(plugin["id"])
        slug = "plugin-" + digest(plugin["id"].encode())
        statements.append(
            insert(
                "plugins",
                {
                    "id": plugin["id"],
                    "slug": slug,
                    "publisher_id": PUBLISHER,
                    "display_name": plugin["name"],
                    "summary": plugin.get("catalogSummary") or plugin["name"],
                    "description": plugin.get("catalogDescription") or plugin.get("catalogSummary") or plugin["name"],
                    "trust_mode": "trusted-native",
                    "verification": "unverified",
                    "current_version": plugin["version"],
                    "release_channel": "alpha",
                    "license_spdx": "NOASSERTION",
                    "icon_url": "/icons/agentic.svg",
                    "compatibility_json": json.dumps(COMPATIBILITY),
                    "tags_json": '["development","non-publishable"]',
                    "screenshots_json": "[]",
                    "featured": 1,
                    "official": 0,
                    "status": "published",
                    "search_text": (
                        f"{plugin['id']} {plugin['name']} "
                        f"{plugin.get('catalogSummary', '')} development"
                    ).lower(),
                    "created_at": now,
                    "updated_at": now,
                },
                "ON CONFLICT(id) DO UPDATE SET "
                + ", ".join(
                    f"{key} = excluded.{key}"
                    for key in (
                        "slug",
                        "publisher_id",
                        "display_name",
                        "summary",
                        "description",
                        "trust_mode",
                        "verification",
                        "current_version",
                        "release_channel",
                        "license_spdx",
                        "icon_url",
                        "compatibility_json",
                        "tags_json",
                        "screenshots_json",
                        "featured",
                        "official",
                        "status",
                        "search_text",
                        "updated_at",
                    )
                )
                + ", source_repository_url = NULL, documentation_url = NULL",
            )
        )
        statements.append(
            insert(
                "plugin_versions",
                {
                    "plugin_id": plugin["id"],
                    "version": plugin["version"],
                    "channel": "alpha",
                    "published_at": now,
                    "changelog": NOTICE,
                    "manifest_json": plugin["manifest"],
                    "manifest_sha256": plugin["manifestSha256"],
                    "artifact_r2_key": f"packages/{plugin['artifactSha256']}.bspkg",
                    "artifact_sha256": plugin["artifactSha256"],
                    "artifact_size_bytes": plugin["artifactSizeBytes"],
                    "signature_status": "prototype-unsigned",
                    "compatibility_json": json.dumps(COMPATIBILITY),
                    "status": "published",
                },
                "ON CONFLICT(plugin_id, version) DO NOTHING",
            )
        )
        # Replace obsolete prototype listing decorations, never invent permissions
        # or compatibility from a runtime implementation. The exact manifest is inspectable.
        for table in (
            "plugin_categories",
            "plugin_permissions",
            "plugin_dependencies",
            "plugin_contributions",
        ):
            statements.append(f"DELETE FROM {table} WHERE plugin_id = {pid};")
        statements.append(
            insert("plugin_categories", {"plugin_id": plugin["id"], "category_id": "development"})
        )
    statements.append(
        insert(
            "registry_metadata",
            {
                "key": "catalog_revision",
                "value": bundle["snapshotSha256"],
                "updated_at": now,
            },
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        )
    )
    return "\n".join(statements) + "\n"


def snapshot_digest(plugins: list[dict]) -> str:
    coordinates = [
        {
            key: plugin.get(key, NOTICE)
            for key in (
                "id",
                "version",
                "manifestSha256",
                "artifactSha256",
                "catalogSummary",
                "catalogDescription",
            )
        }
        for plugin in plugins
    ]
    return digest(json.dumps(coordinates, sort_keys=True).encode())


def check_sources(sources_file: Path, core_root: Path, bundle_path: Path) -> dict:
    """Compare explicit current sources with a reviewed bundle without writes/egress."""
    if not (core_root / "branespace/app/runtime/plugins/manifest_io.py").is_file():
        raise ValueError("--core-root must name an explicit Branespace Core checkout.")
    sys.path.insert(0, str(core_root))
    bundle = verify_bundle(bundle_path, verify_sql=False)
    reviewed = {plugin["id"]: plugin for plugin in bundle["plugins"]}
    current = {}
    for source in read_sources(sources_file):
        plugin, _ = prepare_plugin(source)
        if plugin["id"] in current:
            raise ValueError(f"Duplicate canonical plugin id: {plugin['id']}")
        current[plugin["id"]] = plugin
    differences = []
    for plugin_id in sorted(reviewed.keys() | current.keys()):
        old, new = reviewed.get(plugin_id), current.get(plugin_id)
        if old is None:
            state = "not_in_reviewed_snapshot"
        elif new is None:
            state = "no_longer_selected"
        elif old["version"] != new["version"]:
            state = "release_changed"
        elif any(old[key] != new[key] for key in ("manifestSha256", "artifactSha256")):
            state = "same_version_bytes_changed"
        elif any(
            old.get(key, NOTICE) != new.get(key, NOTICE)
            for key in ("catalogSummary", "catalogDescription")
        ):
            state = "listing_changed"
        else:
            continue
        differences.append(
            {
                "id": plugin_id,
                "state": state,
                "reviewedVersion": old["version"] if old else None,
                "sourceVersion": new["version"] if new else None,
            }
        )
    return {"matches": not differences, "differences": differences}


def prepare(sources_file: Path, core_root: Path, destination: Path) -> dict:
    if not (core_root / "branespace/app/runtime/plugins/manifest_io.py").is_file():
        raise ValueError("--core-root must name an explicit Branespace Core checkout.")
    sys.path.insert(0, str(core_root))
    if destination.exists():
        raise ValueError("Output already exists; choose a new review bundle directory.")
    sources = read_sources(sources_file)
    plugins, packages = [], {}
    for source in sources:
        plugin, package = prepare_plugin(source)
        if any(item["id"] == plugin["id"] for item in plugins):
            raise ValueError(f"Duplicate canonical plugin id: {plugin['id']}")
        plugins.append(plugin)
        packages[plugin["artifactSha256"]] = package
    plugins.sort(key=lambda plugin: plugin["id"])
    bundle = {
        "schemaVersion": 1,
        "mode": CATALOG_MODE,
        "nonPublishable": True,
        "preparedAt": datetime.now(UTC).isoformat(),
        "core": {"path": str(core_root), **git_coordinate(core_root)},
        "snapshotSha256": snapshot_digest(plugins),
        "plugins": plugins,
    }
    # No partial bundle is visible if validation fails. The bundle contains local
    # provenance and source files; keep it private and outside public/static assets.
    destination.mkdir(parents=True, mode=0o700)
    for sha256, package in packages.items():
        (destination / f"{sha256}.bspkg").write_bytes(package)
    (destination / "catalog.json").write_text(json.dumps(bundle, indent=2) + "\n")
    (destination / "catalog.sql").write_text(import_sql(bundle))
    return bundle


def verify_bundle(path: Path, *, verify_sql: bool = True) -> dict:
    bundle = json.loads((path / "catalog.json").read_text())
    if bundle.get("mode") != CATALOG_MODE or bundle.get("nonPublishable") is not True:
        raise ValueError("Only explicitly non-publishable development bundles are accepted.")
    if not 1 <= len(bundle["plugins"]) <= MAX_PLUGINS:
        raise ValueError("Invalid bundle size.")
    ids = set()
    for plugin in bundle["plugins"]:
        sha256 = plugin["artifactSha256"]
        if not isinstance(sha256, str) or not re.fullmatch(r"[0-9a-f]{64}", sha256):
            raise ValueError("Invalid artifact hash.")
        package_path = path / f"{sha256}.bspkg"
        if package_path.stat().st_size > MAX_PACKAGE_BYTES:
            raise ValueError("Package exceeds the supported envelope.")
        package = package_path.read_bytes()
        if digest(package) != sha256 or len(package) != plugin["artifactSizeBytes"]:
            raise ValueError("Package integrity mismatch.")
        raw = plugin["manifest"].encode()
        manifest = json.loads(raw)
        if (
            digest(raw) != plugin["manifestSha256"]
            or manifest["id"] != plugin["id"]
            or manifest["version"] != plugin["version"]
            or plugin["id"] in ids
        ):
            raise ValueError("Manifest coordinate or integrity mismatch.")
        with ZipFile(io.BytesIO(package)) as archive:
            inventory = [
                {
                    "path": info.filename,
                    "sha256": digest(archive.read(info)),
                    "sizeBytes": info.file_size,
                }
                for info in archive.infolist()
            ]
            if inventory != plugin["files"]:
                raise ValueError("Packaged file inventory differs from the reviewed catalog.")
            if archive.read("plugin.json") != raw:
                raise ValueError("Packaged manifest differs from catalog manifest.")
        ids.add(plugin["id"])
    if verify_sql and (path / "catalog.sql").read_text() != import_sql(bundle):
        raise ValueError("Import SQL differs from the reviewed catalog.")
    return bundle


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--core-root", type=Path)
    parser.add_argument("--sources", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--verify", type=Path)
    parser.add_argument("--check", type=Path)
    args = parser.parse_args()
    try:
        if args.check:
            if not args.core_root or not args.sources or args.output or args.verify:
                parser.error("Checking requires --core-root, --sources and --check bundle.")
            result = check_sources(
                args.sources.resolve(strict=True),
                args.core_root.resolve(strict=True),
                args.check.resolve(strict=True),
            )
            print(json.dumps(result, indent=2))
            raise SystemExit(0 if result["matches"] else 1)
        if args.verify:
            bundle = verify_bundle(args.verify.resolve(strict=True))
        else:
            if not args.core_root or not args.sources or not args.output:
                parser.error("Preparation requires --core-root, --sources and --output.")
            bundle = prepare(
                args.sources.resolve(strict=True),
                args.core_root.resolve(strict=True),
                args.output.resolve(),
            )
        print(
            json.dumps(
                {
                    "mode": bundle["mode"],
                    "snapshotSha256": bundle["snapshotSha256"],
                    "plugins": [
                        {"id": p["id"], "version": p["version"]} for p in bundle["plugins"]
                    ],
                },
                indent=2,
            )
        )
    except (OSError, ValueError) as error:
        parser.exit(1, f"Development catalog rejected: {error}\n")


if __name__ == "__main__":
    main()
