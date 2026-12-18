"""Offline publisher checks. Run with the selected Core checkout on PYTHONPATH."""

import unittest
from types import SimpleNamespace

from publication import endpoint, prepare_candidate


class PublicationEnvironmentTests(unittest.TestCase):
    def test_selecting_a_channel_requires_explicit_plugins_before_opening_authority(self):
        for channel in ("stable", "beta", "alpha"):
            with self.subTest(channel=channel), self.assertRaisesRegex(ValueError, "--plugin"):
                prepare_candidate(SimpleNamespace(release_channel=channel, plugin=None))

    def test_host_specific_publication_requires_one_newer_preserved_stable_release(self):
        for changed in (
            {"plugin": []}, {"plugin": ["one", "two"]}, {"release_channel": None},
            {"release_channel": "beta"}, {"preserve_current_version": None},
            {"requires_hf5": "1.0.2"}, {"requires_hf5": "1.0.9"},
            {"requires_hf5": "1.0.10rc1"}, {"preserve_current_version": "1.0.9rc1"},
        ):
            args = dict(plugin=["one"], release_channel="stable",
                        preserve_current_version="1.0.9", requires_hf5="1.0.10")
            with self.subTest(changed=changed), self.assertRaises(ValueError):
                prepare_candidate(SimpleNamespace(**(args | changed)))

    def test_only_the_selected_manifest_can_require_hf5(self):
        from unittest.mock import patch

        from publication_packages import release_compatibility

        official = "ai.branespace.registry.official"
        manifest = {"id": "one", "version": "0.4.1"}
        host = {"platforms": ["linux"], "architectures": ["x86_64"]}
        for version, core in ((None, "0.1.0"), ("0.4.1", "0.1.0-hf5")):
            self.assertEqual(
                release_compatibility(manifest, host, {"one"}, version, official),
                {**host, "python": "3.14", "coreVersion": core},
            )
        identity = SimpleNamespace(__version__="0.1.0")
        with patch("publication_packages.release_identity", identity):
            def label(registry=official):
                return release_compatibility(manifest, host, {"one"}, None, registry)["coreVersion"]

            self.assertEqual(label(), "0.1.0")
            identity.__version__ = "0.1.1"
            with self.assertRaises(ValueError):
                label()
            identity.REGISTRY_CORE_BASELINE = "0.1.0"
            self.assertEqual(label(), "0.1.0")
            self.assertEqual(label("ai.branespace.registry.staging"), "0.1.1")
            identity.REGISTRY_CORE_BASELINE = "0.1.0-hf5"
            with self.assertRaises(ValueError):
                label()
        for selection, version, extra in (
            ({"one"}, "0.4.2", {}), ({"other"}, "0.4.1", {}),
            ({"one"}, None, {"coreVersion": "0.1.0-hf5"}), ({"one"}, "0.4.1", {"python": "3.14"}),
        ):
            with self.subTest(version=version, extra=extra), self.assertRaises(ValueError):
                release_compatibility(manifest, host | extra, selection, version, official)

    def test_onboarding_requires_an_exact_release_and_reserved_provenance(self):
        import json
        from dataclasses import replace
        from pathlib import Path

        import branespace
        from branespace.kernel.services.extensions.plugins import activation, manifest_loader
        from publication_packages import encode, package_source

        catalog = Path(branespace.__file__).resolve().parents[1] / "tests/fixtures/plugin_catalog"
        data = json.loads((catalog / "provider.ollama/plugin.json").read_bytes())
        data["version"] = "1.2.3"
        manifest = manifest_loader.validate_plugin_manifest(data)
        files = dict.fromkeys(manifest.runtime_artifacts, b"")
        files["plugin.json"] = encode(data)
        source = {"subpath": "provider.ollama"}
        self.assertEqual(package_source(source, manifest, files, {}), encode(source))
        self.assertEqual(
            package_source(source, manifest, files, {"onboarding": "1.2.3"}),
            encode(source | {"onboarding": activation.manifest_contract_digest(manifest)}),
        )
        with self.assertRaises(ValueError):
            package_source(source, manifest, files, {"onboarding": "1.2.2"})
        for candidate, contents in (
            (manifest, files | {"source.JSON": b""}),
            (replace(manifest, runtime_artifacts=("Source.json",)), files),
            (replace(manifest, migrations=("sOURce.json",)), files),
        ):
            with self.assertRaisesRegex(ValueError, "reserved"):
                package_source(source, candidate, contents, {})

    def test_only_the_matching_registry_is_admitted(self):
        deployments = {
            "production": ("https://registry.branespace.ai", "ai.branespace.registry.official"),
            "staging": (
                "https://branespace-registry-staging.ivansivak.workers.dev",
                "ai.branespace.registry.staging",
            ),
            "disposable": ("http://127.0.0.1:5179", "ai.branespace.registry.disposable"),
        }
        for environment, (origin, registry_id) in deployments.items():
            self.assertEqual(endpoint(environment, origin, registry_id), origin)
            for other_environment, (other_origin, other_id) in deployments.items():
                if environment == other_environment:
                    continue
                for pair in ((origin, other_id), (other_origin, registry_id), (other_origin, other_id)):
                    with self.subTest(environment=environment, pair=pair), self.assertRaises(ValueError):
                        endpoint(environment, *pair)

    def test_production_requires_exact_https_origin(self):
        identity = "ai.branespace.registry.official"
        for origin in (
            "http://registry.branespace.ai", "https://registry.branespace.ai:444",
            "https://registry.branespace.ai/a", "https://registry.branespace.ai?other",
            "https://registry.branespace.ai.example.org", "https://user@registry.branespace.ai",
        ):
            with self.subTest(origin=origin), self.assertRaises(ValueError):
                endpoint("production", origin, identity)
        with self.assertRaises(ValueError):
            endpoint("typo", "http://127.0.0.1:5179", "ai.branespace.registry.disposable")


if __name__ == "__main__":
    unittest.main()
