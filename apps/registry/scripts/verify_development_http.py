"""Rehearse a prepared catalog through a disposable Worker and Core's real client."""

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, ProxyHandler, build_opener

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--core-root", type=Path, required=True)
parser.add_argument("--bundle", type=Path, required=True)
parser.add_argument("--origin", required=True)
args = parser.parse_args()
if not re.fullmatch(r"http://127\.0\.0\.1:[0-9]{1,5}", args.origin):
    parser.error("Use an explicitly selected disposable loopback Worker.")
sys.path.insert(0, str(args.core_root.resolve(strict=True)))

from branespace.app.runtime.plugins.registry_http import UrllibRegistryReadTransport  # noqa: E402
from branespace.app.services.extensions.registry import PluginRegistryClient  # noqa: E402


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


opener = build_opener(ProxyHandler({}), NoRedirect())


def read(path):
    assert path.startswith(args.origin + "/"), "No cross-origin fixture reads."
    with opener.open(path, timeout=5) as response:
        data = response.read(67_108_865)
        assert len(data) <= 67_108_864
        return data


client = PluginRegistryClient(UrllibRegistryReadTransport())
discovery = client.discover(args.origin, allow_insecure_http=True)
assert discovery.registry_id == "ai.branespace.registry.localdev"
bundle = json.loads((args.bundle / "catalog.json").read_text())
for plugin in bundle["plugins"]:
    page = client.list_plugins(discovery, q=plugin["id"], page_size=50)
    assert len(page.items) == 1, plugin["id"]
    item = page.items[0]
    assert item.plugin_id == plugin["id"] and item.current_version == plugin["version"]
    base = f"{args.origin}/api/registry/v1/plugins/{plugin['id']}/versions/{plugin['version']}"
    descriptor = json.loads(read(base))
    manifest = read(base + "/manifest")
    assert (
        hashlib.sha256(manifest).hexdigest()
        == descriptor["manifestSha256"]
        == plugin["manifestSha256"]
    )
    artifact = read(descriptor["artifact"]["url"])
    assert hashlib.sha256(artifact).hexdigest() == plugin["artifactSha256"]
    assert len(artifact) == plugin["artifactSizeBytes"]
    print(plugin["id"], plugin["version"], "Core parser + exact manifest + package PASS")

page = client.list_plugins(discovery, page_size=50)
assert page.total == len(bundle["plugins"]), (
    "Unexpected catalog entries in the disposable database."
)
snapshot = json.loads(read(args.origin + "/api/registry/v1/catalog/snapshot"))
content = {key: value for key, value in snapshot.items() if key not in {"revision", "generatedAt"}}
expected_revision = hashlib.sha256(json.dumps(
    content, ensure_ascii=False, sort_keys=True, separators=(",", ":")
).encode()).hexdigest()
assert snapshot["revision"] == expected_revision
repeated = json.loads(read(args.origin + "/api/registry/v1/catalog/snapshot"))
assert repeated["revision"] == snapshot["revision"]
try:
    read(args.origin + f"/api/registry/v1/plugins/{bundle['plugins'][0]['id']}/install-intent")
except HTTPError as error:
    assert error.code == 501
else:
    raise AssertionError("Acquisition must remain unavailable.")
print("Exact identities, revision, digests and unavailable acquisition verified.")
