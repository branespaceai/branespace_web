"""Verify the identity checked before the publisher can use its owner credential."""

import unittest
from types import SimpleNamespace

from publication import endpoint, prepare_candidate


class PublicationEnvironmentTests(unittest.TestCase):
    def test_selecting_a_channel_requires_explicit_plugins_before_opening_authority(self):
        for channel in ("stable", "beta", "alpha"):
            with self.subTest(channel=channel), self.assertRaisesRegex(ValueError, "--plugin"):
                prepare_candidate(SimpleNamespace(release_channel=channel, plugin=None))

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
