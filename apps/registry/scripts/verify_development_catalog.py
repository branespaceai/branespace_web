"""Focused local-catalog regressions. Run with Core's Python; no live services."""

import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

from development_catalog import (
    check_sources,
    import_sql,
    prepare,
    prepare_plugin,
    read_sources,
    verify_bundle,
)

CORE = Path(sys.argv.pop(1)).resolve(strict=True)
sys.path.insert(0, str(CORE))
ROOT = Path(__file__).resolve().parents[1]


class DevelopmentCatalogTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.plugin = self.root / "plugin"
        self.plugin.mkdir()
        self.manifest = json.loads((CORE / "plugins/core.settings/plugin.json").read_text())
        self.manifest.update(
            id="dev.fixture.one",
            name="Example's plugin",
            version="1.0.0",
            entrypoints={"python": "provider:register"},
            runtime_artifacts=["provider.py"],
        )
        (self.plugin / "provider.py").write_text("raise RuntimeError('must never run')")
        self.write_manifest()
        self.sources = self.root / "sources.json"
        self.sources.write_text(
            json.dumps(
                {
                    "schemaVersion": 1,
                    "plugins": [
                        {"path": "plugin", "nonPublishable": True},
                    ],
                }
            )
        )

    def write_manifest(self):
        (self.plugin / "plugin.json").write_text(json.dumps(self.manifest))

    def prepare(self, name="candidate"):
        output = self.root / name
        return prepare(self.sources, CORE, output), output

    def database(self, latest=True):
        database = sqlite3.connect(":memory:")
        self.addCleanup(database.close)
        for migration in sorted((ROOT / "migrations").glob("*.sql")):
            if not latest and migration.name.startswith("0004_"):
                continue
            database.executescript(migration.read_text())
        return database

    def apply(self, database, bundle):
        try:
            database.executescript("BEGIN IMMEDIATE;\n" + import_sql(bundle) + "COMMIT;")
        except sqlite3.Error:
            database.rollback()
            raise

    def test_core_validation_and_exact_deterministic_package(self):
        first, package = prepare_plugin(self.plugin)
        second, repeated = prepare_plugin(self.plugin)
        self.assertEqual(package, repeated)
        self.assertEqual(first, second)
        self.assertEqual(first["manifest"], (self.plugin / "plugin.json").read_text())
        self.assertTrue(first["source"]["nonPublishable"])
        self.assertEqual(first["catalogSummary"], self.manifest["name"])
        self.assertEqual(first["catalogDescription"], self.manifest["name"])
        del self.manifest["id"]
        self.write_manifest()
        with self.assertRaises(ValueError):
            prepare_plugin(self.plugin)

    def test_owner_prose_updates_listing_without_changing_package_identity(self):
        before, package = prepare_plugin(self.plugin)
        sidecar = self.plugin / "catalog.json"
        sidecar.write_text(
            json.dumps(
                {
                    "schema_version": 1,
                    "plugin_id": self.manifest["id"],
                    "summary": "Connect a user's tool server.",
                    "description": "Configure a connection, select a gateway, then review access.",
                }
            )
        )
        after, repeated = prepare_plugin(self.plugin)
        self.assertEqual(package, repeated)
        self.assertEqual(before["manifestSha256"], after["manifestSha256"])
        self.assertEqual(before["artifactSha256"], after["artifactSha256"])
        self.assertNotIn("catalog.json", [item["path"] for item in after["files"]])
        bundle, output = self.prepare()
        self.assertEqual(verify_bundle(output), bundle)
        database = self.database()
        self.apply(database, bundle)
        row = database.execute(
            "SELECT summary, description FROM plugins WHERE id = ?", (self.manifest["id"],)
        ).fetchone()
        self.assertEqual(row, (after["catalogSummary"], after["catalogDescription"]))

    def test_source_valid_but_catalog_invalid_name_rejected_before_output(self):
        self.manifest["name"] = "x" * 201
        self.write_manifest()
        with self.assertRaisesRegex(ValueError, "Registry listing validation failed"):
            self.prepare()
        self.assertFalse((self.root / "candidate").exists())

    def test_source_selection_is_explicit_bounded_and_fail_closed(self):
        selection = json.loads(self.sources.read_text())
        selection["plugins"][0]["nonPublishable"] = False
        self.sources.write_text(json.dumps(selection))
        with self.assertRaisesRegex(ValueError, "nonPublishable"):
            read_sources(self.sources)
        selection["plugins"][0]["nonPublishable"] = True
        selection["plugins"].append(selection["plugins"][0])
        self.sources.write_text(json.dumps(selection))
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            read_sources(self.sources)

    def test_duplicate_id_in_distinct_directories_leaves_no_bundle(self):
        other = self.root / "other"
        other.mkdir()
        (other / "plugin.json").write_text(json.dumps(self.manifest))
        (other / "provider.py").write_bytes((self.plugin / "provider.py").read_bytes())
        self.sources.write_text(
            json.dumps(
                {
                    "schemaVersion": 1,
                    "plugins": [
                        {"path": "plugin", "nonPublishable": True},
                        {"path": "other", "nonPublishable": True},
                    ],
                }
            )
        )
        with self.assertRaisesRegex(ValueError, "Duplicate canonical"):
            self.prepare()
        self.assertFalse((self.root / "candidate").exists())

    def test_fresh_catalog_quarantines_only_prototype_releases(self):
        database = self.database()
        self.assertEqual(
            database.execute("SELECT count(*) FROM plugins WHERE status = 'published'").fetchone()[
                0
            ],
            0,
        )
        self.assertEqual(
            database.execute(
                "SELECT count(*) FROM plugin_versions WHERE status = 'quarantined'"
            ).fetchone()[0],
            8,
        )

    def test_migration_preserves_independent_release(self):
        database = self.database(latest=False)
        database.execute(
            "UPDATE plugin_versions SET artifact_sha256 = ? WHERE plugin_id = ?",
            ("a" * 64, "ai.branespace.provider.ollama"),
        )
        database.executescript(
            (ROOT / "migrations/0004_quarantine_prototype_catalog.sql").read_text()
        )
        self.assertEqual(
            database.execute(
                "SELECT status FROM plugins WHERE id = 'ai.branespace.provider.ollama'"
            ).fetchone()[0],
            "published",
        )

    def test_import_is_idempotent_and_preserves_history_on_upgrade(self):
        database = self.database()
        bundle, output = self.prepare()
        verify_bundle(output)
        self.apply(database, bundle)
        self.apply(database, bundle)
        self.manifest["version"] = "1.0.1"
        self.write_manifest()
        upgraded, _ = self.prepare("upgrade")
        self.apply(database, upgraded)
        current = database.execute(
            "SELECT current_version, official, verification, display_name FROM plugins WHERE id = ?",
            (self.manifest["id"],),
        ).fetchone()
        self.assertEqual(current, ("1.0.1", 0, "unverified", "Example's plugin"))
        self.assertEqual(
            database.execute(
                "SELECT count(*) FROM plugin_versions WHERE plugin_id = ?", (self.manifest["id"],)
            ).fetchone()[0],
            2,
        )

    def test_older_snapshot_replay_cannot_roll_back_current_advertisement(self):
        database = self.database()
        old, _ = self.prepare()
        self.apply(database, old)
        self.manifest["version"] = "1.0.1"
        self.write_manifest()
        new, _ = self.prepare("new")
        self.apply(database, new)
        with self.assertRaisesRegex(sqlite3.IntegrityError, "registry_catalog_conflict"):
            self.apply(database, old)
        row = database.execute(
            "SELECT current_version FROM plugins WHERE id = ?", (self.manifest["id"],)
        ).fetchone()
        self.assertEqual(row, ("1.0.1",))
        self.assertEqual(
            database.execute(
                "SELECT value FROM registry_metadata WHERE key = 'catalog_revision'"
            ).fetchone(),
            (new["snapshotSha256"],),
        )
        self.apply(database, new)

    def test_listing_change_advances_snapshot_without_changing_release_bytes(self):
        before, _ = self.prepare()
        (self.plugin / "catalog.json").write_text(
            json.dumps(
                {
                    "schema_version": 1,
                    "plugin_id": self.manifest["id"],
                    "summary": "Changed owner description.",
                    "description": "Configure your tools.",
                }
            )
        )
        after, _ = self.prepare("listing")
        self.assertNotEqual(before["snapshotSha256"], after["snapshotSha256"])
        self.assertEqual(
            before["plugins"][0]["artifactSha256"], after["plugins"][0]["artifactSha256"]
        )
        database = self.database()
        self.apply(database, before)
        self.apply(database, after)
        self.assertEqual(
            database.execute(
                "SELECT summary FROM plugins WHERE id = ?", (self.manifest["id"],)
            ).fetchone(),
            ("Changed owner description.",),
        )

    def test_explicit_source_check_reports_drift_without_changing_review_bundle(self):
        _, output = self.prepare()
        before = {path.name: path.read_bytes() for path in output.iterdir()}
        self.assertTrue(check_sources(self.sources, CORE, output)["matches"])
        (self.plugin / "provider.py").write_text("raise RuntimeError('changed, never executed')")
        drift = check_sources(self.sources, CORE, output)
        self.assertEqual(drift["differences"][0]["state"], "same_version_bytes_changed")
        self.manifest["version"] = "1.0.1"
        self.write_manifest()
        self.assertEqual(
            check_sources(self.sources, CORE, output)["differences"][0]["state"], "release_changed"
        )
        self.assertEqual(before, {path.name: path.read_bytes() for path in output.iterdir()})

    def test_source_check_reports_listing_and_inventory_drift(self):
        _, output = self.prepare()
        (self.plugin / "catalog.json").write_text(
            json.dumps(
                {
                    "schema_version": 1,
                    "plugin_id": self.manifest["id"],
                    "summary": "Changed owner description.",
                    "description": "Configure your tools.",
                }
            )
        )
        self.assertEqual(
            check_sources(self.sources, CORE, output)["differences"][0]["state"], "listing_changed"
        )
        self.manifest["id"] = "dev.fixture.other"
        self.write_manifest()
        (self.plugin / "catalog.json").unlink()
        result = check_sources(self.sources, CORE, output)
        self.assertEqual(
            [row["state"] for row in result["differences"]],
            [
                "no_longer_selected",
                "not_in_reviewed_snapshot",
            ],
        )

    def test_source_check_ignores_old_import_sql_but_import_still_rejects_it(self):
        _, output = self.prepare()
        (output / "catalog.sql").write_text("-- An earlier importer generated this SQL.")
        self.assertTrue(check_sources(self.sources, CORE, output)["matches"])
        with self.assertRaisesRegex(ValueError, "SQL differs"):
            verify_bundle(output)

    def test_changed_bytes_at_same_version_rejected_without_partial_writes(self):
        database = self.database()
        original, _ = self.prepare()
        self.apply(database, original)
        self.manifest["name"] = "Changed bytes at the same version"
        self.write_manifest()
        changed, _ = self.prepare("changed")
        with self.assertRaisesRegex(sqlite3.IntegrityError, "registry_catalog_conflict"):
            self.apply(database, changed)
        self.assertEqual(
            database.execute(
                "SELECT manifest_sha256 FROM plugin_versions WHERE plugin_id = ?",
                (self.manifest["id"],),
            ).fetchone()[0],
            original["plugins"][0]["manifestSha256"],
        )
        self.assertIsNone(
            database.execute(
                "SELECT name FROM sqlite_master WHERE name = 'registry_import_guard'"
            ).fetchone()
        )

    def test_missing_or_symlinked_artifact_fails_without_importing_code(self):
        from branespace.app.runtime.plugins.artifacts import PluginRuntimeArtifactError

        (self.plugin / "provider.py").unlink()
        with self.assertRaises(PluginRuntimeArtifactError):
            self.prepare()
        outside = self.root / "outside.py"
        outside.write_text("raise RuntimeError('must never run')")
        (self.plugin / "provider.py").symlink_to(outside)
        with self.assertRaises(PluginRuntimeArtifactError):
            self.prepare()
        (self.plugin / "provider.py").unlink()
        (self.plugin / "provider.py").write_bytes(outside.read_bytes())
        bundle, _ = self.prepare()
        self.assertIn("provider.py", [file["path"] for file in bundle["plugins"][0]["files"]])

    def test_corrupt_bundle_or_sql_fails_verification(self):
        bundle, output = self.prepare()
        package = output / f"{bundle['plugins'][0]['artifactSha256']}.bspkg"
        original = package.read_bytes()
        package.write_bytes(original + b"corruption")
        with self.assertRaisesRegex(ValueError, "integrity"):
            verify_bundle(output)
        package.write_bytes(original)
        (output / "catalog.sql").write_text("DELETE FROM plugins;")
        with self.assertRaisesRegex(ValueError, "SQL differs"):
            verify_bundle(output)


if __name__ == "__main__":
    unittest.main()
