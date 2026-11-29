"""Disposable R&D check: Worker-signed bytes -> Core trust -> install -> activate.

Run from the Core checkout with its Python 3.14 environment. Only accepts the
closed, non-executable record fixture produced by contributors.test.ts.
"""

import base64
import json
import subprocess
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
from branespace.app.runtime.registry_acquisition.transport import RegistryFetcher
from branespace.app.runtime.storage.selection import (
    initialize_selected_core,
    select_core_storage,
)
from branespace.app.services.extensions.registry_acquisition.commands import (
    acquire_plugin,
    trust_acquisition,
)
from branespace.app.services.extensions.registry_acquisition.sources import (
    acquired_source_roots,
)
from branespace.app.services.extensions.registry_sources import (
    create_plugin_registry_source,
    probe_plugin_registry_source,
)
from branespace.app.services.extensions.management.lifecycle.commands import (
    enable_plugin,
)
from branespace.app.services.extensions.domain_records.catalog import (
    list_activated_domain_record_types,
)
from branespace.bootstrap.home.paths import ensure_home
from tests.integration.extensions.registry_sources.test_plugin_registry_source_services import (
    _discovery,
    _FakeTransport,
    _json_response,
)

proof = json.loads(Path(sys.argv[1]).read_text())
objects = {path: base64.b64decode(value) for path, value in proof["paths"].items()}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = objects.get(self.path)
        self.send_response(404 if body is None else 200)
        if body is not None:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body is not None:
            self.wfile.write(body)

    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
try:
    origin = f"http://127.0.0.1:{server.server_port}"
    with tempfile.TemporaryDirectory(prefix="registry-contributor-core-") as temporary:
        home = ensure_home(Path(temporary).resolve() / "home")
        initialize_selected_core(home)
        storage = select_core_storage(home).conversation_storage()
        discovery = _discovery(origin=origin, registry_id=proof["registryId"])

        def transport():
            return _FakeTransport([_json_response(discovery)])

        probe = probe_plugin_registry_source(
            base_url=origin,
            allow_insecure_http=True,
            command_origin="local.cli",
            transport=transport(),
        )
        source = create_plugin_registry_source(
            home=home,
            kind="custom",
            base_url=origin,
            display_name="Disposable contributor proof",
            enabled=True,
            priority=0,
            allow_insecure_http=True,
            expected_registry_id=proof["registryId"],
            expected_identity_digest=probe.identity_digest,
            command_origin="local.cli",
            transport=transport(),
        ).source

        def fetcher(origin):
            return RegistryFetcher(origin, allow_test_loopback=True)

        def args():
            with storage.session(readonly=True) as session, session.read_snapshot():
                revision = session.registry_sources.get(source.source_id).revision
            return dict(
                home=home,
                source_id=source.source_id,
                expected_revision=revision,
                command_origin="local.cli",
                storage_provider=storage,
            )

        trust_acquisition(
            **args(), expected_root_sha256=proof["rootSha256"], fetcher_factory=fetcher
        )
        result = acquire_plugin(
            **args(),
            plugin_id=proof["pluginId"],
            version=proof["version"],
            fetcher_factory=fetcher,
        )
        assert result["state"] == "installed", result
        roots = acquired_source_roots(home, (), storage_provider=storage)
        with storage.session(readonly=True) as session:
            lifecycle = session.lifecycle.get(proof["pluginId"])
        manifest = json.loads(Path(lifecycle.manifest_path).read_text())
        assert manifest["entrypoints"] == {} and manifest["migrations"] == []
        values = dict(
            home=home,
            plugin_id=proof["pluginId"],
            plugin_source_roots=roots,
            command_origin="local.cli",
            storage_provider=storage,
        )
        assert enable_plugin(**values).enabled
        # The public command coordinates schema preparation before activation.
        subprocess.run(
            [
                sys.executable,
                "-B",
                "-m",
                "branespace",
                "plugins",
                "activate",
                proof["pluginId"],
                "--home",
                str(home),
                *(arg for root in roots for arg in ("--plugin-source-root", str(root))),
            ],
            check=True,
        )
        # A fresh selected-database composition sees the admitted record contract.
        storage = select_core_storage(home).conversation_storage()
        with storage.session(readonly=True) as session, session.read_snapshot():
            declarations = list_activated_domain_record_types(
                app_home=home, plugin_source_roots=roots, storage_session=session
            )
            assert len(declarations) == 1
            assert (
                declarations[0].declaration.record_type_id
                == proof["pluginId"] + ".record.v1"
            )
        print(
            "Worker-signed community package installed and activated; record contract survives recomposition."
        )
finally:
    server.shutdown()
    server.server_close()
    thread.join()
