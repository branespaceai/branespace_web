import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import tarfile
import tempfile
from threading import Barrier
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
    def transport(self, *, extra=None, retained=(), payload=()):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        data = b"public payload"
        checksum = hashlib.sha256(data).hexdigest()
        previous = []
        tree = {"production/pkg.deb": checksum}
        sizes = {checksum: len(data)}
        for name, body in retained:
            digest = hashlib.sha256(body).hexdigest()
            previous.append(dict(path="/downloads/" + name, size=len(body), sha256=digest))
            tree["production/" + name] = digest
            sizes[digest] = len(body)
        if previous:
            tree["production/duplicate"] = previous[-1]["sha256"]
        base = json.dumps({"schemaVersion": 1, "files": previous}).encode()
        base_digest = hashlib.sha256(base).hexdigest()
        selection = json.dumps({"baseSha256": base_digest}).encode()
        layout = {
            "sources": {"platforms": [{"image": {"blob": checksum}, "public": {"tree": 0}}]},
            "trees": [tree],
            "sizes": sizes,
        }
        if payload:
            layout["trees"].append(dict.fromkeys(payload, checksum))
            layout["sources"]["platforms"].append({"platform": "windows", "payload": {"tree": 1}})
        values = {
            "layout.json": json.dumps(layout).encode(),
            "base.json": base,
            "selection.json": selection,
        }
        if checksum not in {row["sha256"] for row in previous}:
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
        archive = root / "input.tar"
        return archive, root / "release", restore.sha(archive), hashlib.sha256(selection).hexdigest(), base_digest

    def test_exact_inputs_become_owned_regular_files(self):
        args = self.transport()
        restore.restore(*args)
        item = json.loads((args[1] / "SOURCES.json").read_bytes())["platforms"][0]
        installed = Path(item["public"]) / "production/pkg.deb"
        self.assertFalse(installed.samefile(item["image"]))
        for p in (Path(item["image"]), installed):
            self.assertEqual(p.read_bytes(), b"public payload")
            self.assertEqual(p.stat().st_nlink, 1)

    def test_only_complete_windows_payloads_allow_flat_paths(self):
        names = ("BranespaceInstaller.exe", "application.zip", "payload.cat", "payload.json")
        for files in (names[:-1], (*names, "production/other"), (*names, "extra")):
            with self.subTest(files=files), self.assertRaisesRegex(ValueError, "invalid native feed input"):
                restore.restore(*self.transport(payload=files))
        args = self.transport(payload=names)
        restore.restore(*args)
        item = json.loads((args[1] / "SOURCES.json").read_bytes())["platforms"][1]
        for name in names:
            self.assertEqual((Path(item["payload"]) / name).read_bytes(), b"public payload")

    @patch.object(restore.urllib.request, "build_opener")
    def test_retained_reads_are_bounded_and_verified(self, client):
        files = {"fixture": b"public payload", "last": b"9", "first": b"123", "second": b"456", "third": b"78"}
        group = Barrier(4, timeout=5)
        origin = client.return_value

        def fetch(url, timeout):
            name = url.removeprefix("https://branespace.ai/downloads/")
            self.assertEqual(timeout, 120)
            if name != "last":
                group.wait()
            return io.BytesIO(b"bad" if corrupt and name == "first" else files[name])

        origin.open.side_effect = fetch
        corrupt = True
        args = self.transport(retained=files.items())
        with self.assertRaisesRegex(ValueError, "release object differs"):
            restore.restore(*args)
        self.assertFalse((args[1] / "SOURCES.json").exists())
        self.assertEqual(origin.open.call_count, 4)
        origin.open.reset_mock()
        corrupt = False
        args = self.transport(retained=files.items())
        restore.restore(*args)
        self.assertEqual(origin.open.call_count, len(files))
        self.assertEqual(dict(origin.addheaders), {"User-Agent": "Branespace release verification", "Accept-Encoding": "identity"})
        self.assertEqual(len(list((args[1] / "objects").iterdir())), 1)
        for name, body in {**files, "duplicate": files["third"], "pkg.deb": files["fixture"]}.items():
            path = args[1] / "repository-0/production" / name
            self.assertEqual(path.read_bytes(), body)
            self.assertEqual(path.stat().st_nlink, 1)

    def test_failed_manifest_write_leaves_no_source_list(self):
        write = restore.private_write

        def interrupted(path, data):
            if path.name.startswith("SOURCES."):
                write(path, data[:1])
                raise OSError("disk full")
            write(path, data)

        args = self.transport()
        with patch.object(restore, "private_write", interrupted), self.assertRaises(OSError):
            restore.restore(*args)
        self.assertFalse((args[1] / "SOURCES.json").exists())

    def test_rejects_archive_links_and_foreign_paths(self):
        with self.assertRaisesRegex(ValueError, "unexpected release transport member"):
            restore.restore(*self.transport(extra="../unexpected"))
        for path in ("/etc/passwd", "production/../../elsewhere", "production//path"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                restore.safe_path(Path("."), path)

    def test_input_must_match_both_protected_values(self):
        src, dest, archive, selection, base = self.transport()
        with self.assertRaisesRegex(ValueError, "transport digest"):
            restore.restore(src, dest, "0" * 64, selection, base)
        with self.assertRaisesRegex(ValueError, "protected selection"):
            restore.restore(src, dest, archive, selection, "0" * 64)
        with self.assertRaisesRegex(ValueError, "release object differs"):
            restore.verified_copy(io.BytesIO(b"wrong"), dest / "payload", "0" * 64, 5)

    def test_publisher_requires_dedicated_r2_keys_before_network_access(self):
        for identifier, secret in (("", ""), ("1" * 32, "2" * 63), ("1" * 32 + "\n", "2" * 64)):
            with (
                patch.dict(os.environ, NATIVE_R2_ACCESS_KEY_ID=identifier,
                           NATIVE_R2_SECRET_ACCESS_KEY=secret, CLOUDFLARE_API_TOKEN="unrelated"),
                patch.object(publish.subprocess, "run") as child,
            ):
                with self.assertRaisesRegex(ValueError, "R2 credentials"):
                    publish.issue(Path("."), "3" * 64, "check")
                child.assert_not_called()

    def test_read_exposes_only_the_private_profile_and_always_removes_it(self):
        def verify(command, *, check):
            self.assertTrue(check)
            self.assertEqual(command[-1], "3" * 64)
            self.assertFalse(credentials.keys() & os.environ.keys())
            profile = Path(command[-2])
            self.assertEqual(profile.stat().st_mode & 0o777, 0o600)
            self.assertEqual(profile.read_text(), "[branespace-releases-production]\n"
                             f"aws_access_key_id={'1' * 32}\naws_secret_access_key={'2' * 64}\n")
            if fail:
                raise OSError("read failed")

        credentials = dict(NATIVE_R2_ACCESS_KEY_ID="1" * 32,
                           NATIVE_R2_SECRET_ACCESS_KEY="2" * 64, CLOUDFLARE_API_TOKEN="unrelated")
        for fail in (False, True):
            with (
                self.subTest(fail=fail), tempfile.TemporaryDirectory() as work,
                patch.dict(os.environ, credentials, RUNNER_TEMP=work),
                patch.object(publish.subprocess, "run", side_effect=verify) as child,
            ):
                root = Path(work) / "native"
                if fail:
                    with self.assertRaisesRegex(OSError, "read failed"):
                        publish.issue(root, "3" * 64, "check")
                else:
                    publish.issue(root, "3" * 64, "check")
                child.assert_called_once()
                self.assertEqual(list(Path(work).iterdir()), [])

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
