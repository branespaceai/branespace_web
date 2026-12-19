import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch


def load_tool(name):
    path = Path(__file__).with_name(name + ".py")
    spec = importlib.util.spec_from_file_location(name, path)
    tool = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)
    return tool


restore = load_tool("restore-native-inputs")
publish = load_tool("protected-native-store")


class NativePublicationTests(unittest.TestCase):
    def transport(self, root, extra=None, retained=False, payload=()):
        data = b"public payload"
        checksum = hashlib.sha256(data).hexdigest()
        previous = [{"path": "/downloads/fixture", "sha256": checksum, "size": len(data)}] if retained else []
        base = json.dumps({"schemaVersion": 1, "files": previous}).encode()
        base_digest = hashlib.sha256(base).hexdigest()
        selection = json.dumps({"baseSha256": base_digest}).encode()
        layout = {
            "sources": {
                "platforms": [{"image": {"blob": checksum}, "public": {"tree": 0}}]
            },
            "trees": [{"production/pkg.deb": checksum}],
            "sizes": {checksum: len(data)},
        }
        if payload:
            layout["trees"].append(dict.fromkeys(payload, checksum))
            layout["sources"]["platforms"].append({"platform": "windows", "payload": {"tree": 1}})
        values = {
            "layout.json": json.dumps(layout).encode(),
            "base.json": base,
            "selection.json": selection,
        }
        if not retained:
            values[checksum] = data
        with tarfile.open(root / "input.tar", "x") as archive:
            for name, value in values.items():
                member = tarfile.TarInfo(name)
                member.size = len(value)
                archive.addfile(member, io.BytesIO(value))
            if extra:
                member = tarfile.TarInfo(extra)
                member.type = tarfile.SYMTYPE
                member.linkname = "/etc/passwd"
                archive.addfile(member)
        return (
            restore.sha(root / "input.tar"),
            hashlib.sha256(selection).hexdigest(),
            base_digest,
        )

    def test_exact_inputs_become_owned_regular_files(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            pins = self.transport(root)
            output = root / "release"
            restore.restore(root / "input.tar", output, *pins)
            item = json.loads((output / "SOURCES.json").read_bytes())["platforms"][0]
            self.assertEqual(Path(item["image"]).read_bytes(), b"public payload")
            installed = Path(item["public"]) / "production/pkg.deb"
            self.assertEqual(installed.read_bytes(), b"public payload")
            self.assertEqual(installed.stat().st_nlink, 1)

    def test_only_complete_windows_payloads_allow_flat_paths(self):
        names = ("BranespaceInstaller.exe", "application.zip", "payload.cat", "payload.json")
        for files in (names, names[:-1], (*names, "production/other"), (*names, "extra")):
            with self.subTest(files=files), tempfile.TemporaryDirectory() as work:
                root = Path(work)
                pins = self.transport(root, payload=files)
                output = root / "release"
                if files != names:
                    with self.assertRaisesRegex(ValueError, "invalid native feed input"):
                        restore.restore(root / "input.tar", output, *pins)
                    continue
                restore.restore(root / "input.tar", output, *pins)
                item = json.loads((output / "SOURCES.json").read_bytes())["platforms"][1]
                for name in names:
                    self.assertEqual((Path(item["payload"]) / name).read_bytes(), b"public payload")

    def test_retained_bytes_use_the_public_release_client_and_match_the_pin(self):
        with tempfile.TemporaryDirectory() as work, patch.object(restore.urllib.request, "build_opener") as client:
            root = Path(work)
            pins = self.transport(root, retained=True)
            origin = client.return_value
            origin.open.return_value = io.BytesIO(b"public payload")
            restore.restore(root / "input.tar", root / "release", *pins)
            origin.open.assert_called_once_with("https://branespace.ai/downloads/fixture", timeout=120)
            self.assertEqual(dict(origin.addheaders), {"User-Agent": "Branespace release verification", "Accept-Encoding": "identity"})
            self.assertEqual((root / "release/repository-0/production/pkg.deb").read_bytes(), b"public payload")

    def test_rejects_archive_links_and_foreign_paths(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            pins = self.transport(root, extra="../unexpected")
            with self.assertRaisesRegex(
                ValueError, "unexpected release transport member"
            ):
                restore.restore(root / "input.tar", root / "release", *pins)
            for relative in (
                "/etc/passwd",
                "production/../../elsewhere",
                "production//path",
            ):
                with self.subTest(relative=relative), self.assertRaises(ValueError):
                    restore.safe_path(root, relative)

    def test_input_must_match_both_protected_values(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            archive, selection, base = self.transport(root)
            with self.assertRaisesRegex(ValueError, "transport digest"):
                restore.restore(
                    root / "input.tar",
                    root / "wrong-archive",
                    "0" * 64,
                    selection,
                    base,
                )
            with self.assertRaisesRegex(ValueError, "protected selection"):
                restore.restore(
                    root / "input.tar",
                    root / "wrong-selection",
                    archive,
                    selection,
                    "0" * 64,
                )
            with self.assertRaisesRegex(ValueError, "release object differs"):
                restore.verified_copy(
                    io.BytesIO(b"wrong"), root / "payload", "0" * 64, 5
                )

    def test_read_check_keeps_the_token_out_of_the_child_and_removes_the_profile(self):
        token = "local-test-value"
        profiles = []

        def verify(command, *, check):
            self.assertTrue(check)
            self.assertNotIn("CLOUDFLARE_API_TOKEN", os.environ)
            profile = Path(command[-2])
            profiles.append(profile)
            self.assertEqual(profile.stat().st_mode & 0o777, 0o600)
            self.assertNotIn(token, profile.read_text())
            self.assertIn(
                hashlib.sha256(token.encode()).hexdigest(), profile.read_text()
            )

        with (
            tempfile.TemporaryDirectory() as work,
            patch.dict(os.environ, CLOUDFLARE_API_TOKEN=token, RUNNER_TEMP=work),
            patch.object(publish, "token_id", return_value="1" * 32),
            patch.object(publish, "check_rest") as rest_check,
            patch.object(publish.subprocess, "run", side_effect=verify),
        ):
            publish.issue(Path(work) / "native", "2" * 64, "check")
            rest_check.assert_called_once_with(token, "2" * 64)
            self.assertEqual(len(profiles), 1)
            self.assertFalse(profiles[0].exists())

    def test_rest_read_requires_the_pinned_object_bytes(self):
        blob = b"active test map"
        with patch.object(publish.urllib.request, "build_opener") as client:
            client.return_value.open.return_value = io.BytesIO(blob)
            publish.check_rest("unit-test", hashlib.sha256(blob).hexdigest())
            request = client.return_value.open.call_args.args[0]
            self.assertTrue(request.full_url.startswith("https://api.cloudflare.com/client/v4/accounts/"))
            self.assertNotIn("unit-test", request.full_url)
            client.return_value.open.return_value = io.BytesIO(b"wrong map")
            with self.assertRaisesRegex(ValueError, "did not match"):
                publish.check_rest("unit-test", hashlib.sha256(blob).hexdigest())

    def test_release_permission_is_bound_to_the_predecessor_and_archive(self):
        approved = dict(
            archive="1" * 64,
            selection="2" * 64,
            base="3" * 64,
            map="4" * 64,
            paths=3,
            bytes=100,
        )
        with patch.dict(os.environ, APPROVED_NATIVE_STORE=json.dumps(approved)):
            self.assertEqual(publish.authorization("3" * 64), approved)
            with self.assertRaises(ValueError):
                publish.authorization("0" * 64)
        with patch.dict(
            os.environ, APPROVED_NATIVE_STORE=json.dumps({**approved, "archive": "bad"})
        ):
            with self.assertRaises(ValueError):
                publish.authorization("3" * 64)


if __name__ == "__main__":
    unittest.main()
