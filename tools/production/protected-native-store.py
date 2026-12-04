"""Use the protected production credential in this runner for the pinned R2 bucket."""

import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

ACCOUNT = "ac41b93d510977ab50ab06e6d28535ce"
SCRIPT = Path(__file__).resolve().parent
HEX = re.compile(r"[0-9a-f]{64}")
STOCK = ["node", str(SCRIPT / "application-files.mjs")]


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def token_id(token):
    client = urllib.request.build_opener(NoRedirect())
    for route in ("user/tokens/verify", f"accounts/{ACCOUNT}/tokens/verify"):
        request = urllib.request.Request(
            "https://api.cloudflare.com/client/v4/" + route,
            headers={"Authorization": "Bearer " + token},
        )
        try:
            with client.open(request, timeout=15) as result:
                data = json.loads(result.read(32768))
        except urllib.error.HTTPError as error:
            if error.code in (400, 401, 403, 404):
                continue
            raise RuntimeError(
                f"Cloudflare verification returned HTTP {error.code}"
            ) from None
        identity = data.get("result") or {}
        if (
            data.get("success")
            and identity.get("status") == "active"
            and re.fullmatch(r"[a-f0-9]{32}", identity.get("id", ""))
        ):
            return identity["id"]
    raise RuntimeError("Cloudflare did not verify an active API token for this account")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def check_rest(token, active):
    """Report only the outcome for the same immutable object through Cloudflare's REST API."""
    url = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/r2/buckets/branespace-app-releases/objects/sha256/{active}"
    request = urllib.request.Request(url, headers={"Authorization": "Bearer " + token})
    try:
        with urllib.request.build_opener(NoRedirect()).open(request, timeout=20) as result:
            data = result.read(131073)
    except urllib.error.HTTPError as error:
        print(f"Cloudflare REST object read returned HTTP {error.code}.", flush=True)
        return
    require(len(data) <= 131072 and hashlib.sha256(data).hexdigest() == active,
            "Cloudflare REST object did not match the active map")
    print("Cloudflare REST verified the active release map.", flush=True)


def authorization(active):
    items = json.loads(os.environ["APPROVED_NATIVE_STORE"])
    require(
        set(items) == {"archive", "selection", "base", "map", "paths", "bytes"}
        and all(
            HEX.fullmatch(items[k]) for k in ("archive", "selection", "base", "map")
        )
        and items["base"] == active
        and type(items["paths"]) is int
        and items["paths"] > 0
        and type(items["bytes"]) is int
        and 0 < items["bytes"] < 2 * 1024**3,
        "missing or invalid production approval",
    )
    return items


def prepare(root, active, approved, profile):
    data = root / ("native-" + approved["archive"] + ".tar")
    root.mkdir(mode=0o700)
    subprocess.run(
        [
            "node",
            SCRIPT / "read-native-release-input.mjs",
            profile,
            approved["archive"],
            str(approved["bytes"]),
            data,
        ],
        check=True,
    )
    subprocess.run(
        [
            sys.executable,
            "-I",
            "-B",
            SCRIPT / "restore-native-inputs.py",
            data,
            root / "inputs",
            approved["archive"],
            approved["selection"],
            active,
        ],
        check=True,
    )
    folder = root / "inputs"
    chosen = json.loads((folder / "selection.json").read_bytes())
    subprocess.run(
        [
            *STOCK,
            "--sources",
            folder / "SOURCES.json",
            "--base",
            folder / "base.json",
            "--install-release",
            chosen["installRelease"],
            "--preview",
            "--workspace",
            root / "preview",
        ],
        check=True,
    )
    require(
        digest(root / "preview/selection.json") == approved["selection"]
        and digest(root / "preview/APPLICATION_DOWNLOADS.json") == approved["map"],
        "portable release preview differs",
    )


def issue(root, active, operation):
    # The stock publisher only needs its R2 profile. Write it outside every artifact directory.
    token = os.environ.pop("CLOUDFLARE_API_TOKEN")
    identifier = token_id(token)
    if operation == "check":
        check_rest(token, active)
    secret = hashlib.sha256(token.encode("ascii")).hexdigest()
    del token
    with tempfile.TemporaryDirectory(
        prefix="native-r2-", dir=os.environ["RUNNER_TEMP"]
    ) as folder:
        profile = Path(folder) / "credentials"
        with os.fdopen(
            os.open(profile, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w"
        ) as stream:
            stream.write(
                "[branespace-releases-production]\naws_access_key_id="
                + identifier
                + "\naws_secret_access_key="
                + secret
                + "\n"
            )
        del secret
        subprocess.run(
            ["node", SCRIPT / "read-native-release-input.mjs", profile, active],
            check=True,
        )
        if operation == "store":
            approved = authorization(active)
            prepare(root, active, approved, profile)
            records = root / "inputs"
            require(
                digest(root / "preview/selection.json") == approved["selection"]
                and digest(root / "preview/APPLICATION_DOWNLOADS.json")
                == approved["map"],
                "approved input changed",
            )
            subprocess.run(
                [
                    *STOCK,
                    "--sources",
                    records / "SOURCES.json",
                    "--base",
                    records / "base.json",
                    "--selection",
                    records / "selection.json",
                    "--selection-sha256",
                    approved["selection"],
                    "--credentials",
                    profile,
                    "--workspace",
                    root / "store",
                ],
                check=True,
            )
            result = json.loads((root / "store/result.json").read_bytes())
            require(
                result["mapSha256"] == approved["map"]
                and result["verifiedPaths"] == approved["paths"]
                and not result["deployed"],
                "stock receipt differs",
            )


def main():
    os.umask(0o077)
    active = json.loads(
        base64.b64decode(os.environ["ACTIVE_SELECTION"], validate=True)
    )["mapSha256"]
    require(HEX.fullmatch(active), "invalid active release map")
    operation = os.environ["OPERATION"]
    require(operation in ("check", "store"), "unknown operation")
    root = Path(os.environ["RUNNER_TEMP"]) / "native-publication"
    issue(root, active, operation)


if __name__ == "__main__":
    main()
