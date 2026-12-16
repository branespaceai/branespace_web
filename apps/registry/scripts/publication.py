#!/usr/bin/env python3
"""Prepare, inspect and publish signed first-party Registry releases.

No operation retries an uncertain publication. Inspect its durable receipt first.
"""

import argparse
import json
import re
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from uuid import uuid4

from publication_signing import (
    initialize_keys,
    private_read,
    private_write,
    signed_metadata,
)

FINAL_VERSION = re.compile(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def endpoint(environment, origin, registry_id):
    deployments = {
        "production": ("https://registry.branespace.ai", "ai.branespace.registry.official"),
        "staging": (
            "https://branespace-registry-staging.ivansivak.workers.dev",
            "ai.branespace.registry.staging",
        ),
    }
    if environment in deployments:
        if (origin, registry_id) != deployments[environment]:
            raise ValueError("Publication requires the deployment's exact origin and identity.")
    elif environment == "disposable":
        url = urlsplit(origin)
        if (
            url.scheme != "http"
            or url.hostname != "127.0.0.1"
            or url.path
            or url.query
            or url.fragment
            or url.username
            or registry_id != "ai.branespace.registry.disposable"
        ):
            raise ValueError(
                "Disposable publication requires an explicit loopback test origin and identity."
            )
    else:
        raise ValueError("Unknown Registry publication environment.")
    return origin


class OwnerClient:
    def __init__(self, origin, keys):
        self.origin = origin
        self.authorization = "Bearer " + private_read(keys / "owner-token").decode()
        self.opener = build_opener(ProxyHandler({}), NoRedirect())

    def request(self, method, path, data=None):
        from branespace.app.runtime.registry_acquisition.profile import decode

        request = Request(
            self.origin + "/api/publisher/v1/" + path,
            data=data,
            method=method,
            headers={
                "Authorization": self.authorization,
                "Content-Type": "application/octet-stream",
                "Accept-Encoding": "identity",
                "User-Agent": "branespace-registry-publisher/1.0",
            },
        )
        try:
            with self.opener.open(request, timeout=60) as response:
                if response.url != request.full_url or response.status != 200:
                    raise ValueError("Unexpected owner endpoint response.")
                return decode(response.read(1048577))
        except HTTPError as error:
            status = error.code
            error.close()
            raise ValueError(
                f"Owner operation returned HTTP {status}; inspect its receipt before retrying publication."
            ) from None
        except OSError:
            raise ValueError(
                "Owner operation outcome is unknown; inspect its receipt before retrying publication."
            ) from None


def prepare_candidate(args):
    if args.release_channel is not None and not args.plugin:
        raise ValueError(
            "Select each plugin explicitly with --plugin before choosing a release channel."
        )
    if args.preserve_current_version is not None and len(args.plugin or ()) != 1:
        raise ValueError("Preserving the current release requires exactly one --plugin.")
    if args.requires_hf5 is not None:
        previous = args.preserve_current_version
        if (
            args.release_channel != "stable"
            or not FINAL_VERSION.fullmatch(previous or "")
            or not FINAL_VERSION.fullmatch(args.requires_hf5)
            or tuple(map(int, args.requires_hf5.split("."))) <= tuple(map(int, previous.split(".")))
        ):
            raise ValueError("--requires-hf5 needs a newer stable release and --preserve-current-version.")
    from branespace.app.runtime.registry_acquisition.profile import decode, digest, encode, token
    from branespace.app.runtime.registry_acquisition.transport import RegistryFetcher
    from branespace.app.runtime.registry_acquisition.verification import (
        VerifiedRepository,
        verify_bootstrap,
    )
    from publication_packages import prepare

    retained = None
    if args.preserve_current_version is not None:
        retained = {"pluginId": token(args.plugin[0]), "version": token(args.preserve_current_version)}
    origin = endpoint(args.environment, args.origin, args.registry_id)
    client = OwnerClient(origin, args.keys)
    current = client.request("GET", "state")
    bootstrap = private_read(args.keys / "root.json")
    verify_bootstrap(bootstrap, digest(bootstrap))
    previous = {}
    if current["generation"]:
        if current["root_sha256"] != digest(bootstrap):
            raise ValueError(
                "Operator signing authority differs from the deployed root."
            )
        with VerifiedRepository(
            bootstrap=bootstrap,
            retained={},
            high_water={},
            fetcher=RegistryFetcher(
                origin, allow_test_loopback=args.environment == "disposable"
            ),
        ) as repository:
            repository.refresh()
            previous = repository.blobs
        # The network verifier and CAS must describe the same publication head.
        if any(
            digest(raw) != current[role + "_sha256"] for role, raw in previous.items()
        ):
            raise ValueError(
                "Registry metadata advanced during preparation; inspect the current state and prepare again."
            )
    compatibility = decode(args.compatibility.read_bytes())
    if retained:
        path = f"releases/{retained['pluginId']}/{retained['version']}.json"
        if not previous or path not in json.loads(previous["targets"])["signed"]["targets"]:
            raise ValueError("The expected current release is absent from the trusted Registry head.")
    releases, objects, targets = prepare(
        root=args.plugin_repository,
        source_roots=args.source_root,
        registry_id=args.registry_id,
        compatibility=compatibility,
        selected=set(args.plugin or ()),
        requires_hf5=args.requires_hf5,
    )
    if args.release_channel == "stable":
        for release in releases:
            manifest = json.loads(release["manifest"])
            if not FINAL_VERSION.fullmatch(manifest["version"]):
                raise ValueError(
                    f"{manifest['id']} needs a final numeric version for the stable channel."
                )
    metadata = signed_metadata(args.keys, targets, previous)
    objects.update({digest(raw): raw for raw in metadata.values()})
    candidate = {
        "schemaVersion": 1,
        "generation": uuid4().hex,
        "previousGeneration": current["generation"],
        "registryId": args.registry_id,
        "metadata": {role: digest(raw) for role, raw in metadata.items()},
        "releases": releases,
    }
    if args.release_channel is not None:
        candidate["releaseChannel"] = args.release_channel
    if retained:
        manifest = json.loads(releases[0]["manifest"])
        if manifest["id"] != retained["pluginId"] or manifest["version"] == retained["version"]:
            raise ValueError("Select a different version of the expected current plugin.")
        candidate["preserveCurrent"] = retained
    args.output.mkdir(mode=0o700, parents=True, exist_ok=False)
    (args.output / "objects").mkdir(mode=0o700)
    for name, raw in objects.items():
        private_write(args.output / "objects" / name, raw)
    raw = encode(candidate)
    private_write(args.output / "candidate.json", raw)
    private_write(
        args.output / "preparation.json",
        encode(
            {
                "environment": args.environment,
                "origin": origin,
                "registryId": args.registry_id,
                "candidateSha256": digest(raw),
                "generation": candidate["generation"],
                "packageCount": len(releases),
                "objectCount": len(objects),
            }
        ),
    )
    print(
        json.dumps(
            {
                "prepared": len(releases),
                "candidateSha256": digest(raw),
                "generation": candidate["generation"],
                "output": str(args.output),
            },
            sort_keys=True,
        )
    )


def publish_candidate(args):
    from branespace.app.runtime.registry_acquisition.profile import (
        decode,
        digest,
        encode,
    )

    preparation = decode((args.candidate / "preparation.json").read_bytes())
    origin = endpoint(
        preparation["environment"], preparation["origin"], preparation["registryId"]
    )
    raw = (args.candidate / "candidate.json").read_bytes()
    if digest(raw) != preparation["candidateSha256"]:
        raise ValueError("Reviewed publication candidate changed.")
    candidate = json.loads(raw)
    client = OwnerClient(origin, args.keys)
    attempt = args.candidate / "publication-attempt.json"
    if attempt.exists():
        # A repeated command only inspects the previous attempt. It never resends it.
        receipt = client.request("GET", "publications/" + candidate["generation"])
        if receipt["candidate_sha256"] != preparation["candidateSha256"]:
            raise ValueError(
                "Publication receipt disagrees with the reviewed candidate."
            )
        print(
            json.dumps(
                {"reconciled": True, "generation": receipt["generation"]},
                sort_keys=True,
            )
        )
        return
    if client.request("GET", "state")["generation"] != candidate["previousGeneration"]:
        raise ValueError(
            "Registry generation changed; prepare a fresh candidate after inspection."
        )
    objects = sorted((args.candidate / "objects").iterdir())
    for index, path in enumerate(objects, 1):
        data = path.read_bytes()
        if digest(data) != path.name:
            raise ValueError("Prepared object changed before upload.")
        result = client.request("PUT", "objects/" + path.name, data)
        if result != {"sha256": path.name, "sizeBytes": len(data)}:
            raise ValueError("Immutable object upload readback disagrees.")
        if index % 20 == 0 or index == len(objects):
            print(
                json.dumps({"uploadedObjects": index, "totalObjects": len(objects)}),
                flush=True,
            )
    private_write(
        attempt,
        encode(
            {
                "generation": candidate["generation"],
                "candidateSha256": digest(raw),
                "state": "outcome_unknown_until_receipt",
            }
        ),
    )
    result = client.request("POST", "releases", raw)
    receipt = client.request("GET", "publications/" + candidate["generation"])
    if (
        receipt["candidate_sha256"] != digest(raw)
        or result["generation"] != candidate["generation"]
    ):
        raise ValueError(
            "Publication readback is inconsistent; do not retry automatically."
        )
    private_write(args.candidate / "publication-receipt.json", encode(receipt))
    print(
        json.dumps(
            {
                "published": len(candidate["releases"]),
                "generation": receipt["generation"],
            },
            sort_keys=True,
        )
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--core-root", type=Path, required=True)
    subparsers = parser.add_subparsers(dest="command", required=True)
    keys = subparsers.add_parser("keys")
    keys.add_argument("--keys", type=Path, required=True)
    preparation = subparsers.add_parser("prepare")
    preparation.add_argument(
        "--environment", choices=("production", "staging", "disposable"), required=True
    )
    preparation.add_argument("--origin", required=True)
    preparation.add_argument("--registry-id", required=True)
    preparation.add_argument("--keys", type=Path, required=True)
    preparation.add_argument("--plugin-repository", type=Path, required=True)
    preparation.add_argument("--source-root", action="append", type=Path, required=True)
    preparation.add_argument("--plugin", action="append")
    preparation.add_argument(
        "--preserve-current-version", metavar="VERSION",
        help="Add one new version while retaining this exact current version and its listing.",
    )
    preparation.add_argument(
        "--requires-hf5", metavar="NEW_VERSION",
        help="Require Core 0.1.0-hf5 for this exact new stable version, retaining the current listing.",
    )
    preparation.add_argument(
        "--release-channel", choices=("stable", "beta", "alpha"),
        help="Public catalog channel for the explicitly selected official plugin versions.",
    )
    preparation.add_argument("--compatibility", type=Path, required=True)
    preparation.add_argument("--output", type=Path, required=True)
    publication = subparsers.add_parser("publish")
    publication.add_argument("--keys", type=Path, required=True)
    publication.add_argument("--candidate", type=Path, required=True)
    args = parser.parse_args()
    root = args.core_root.resolve(strict=True)
    if not (root / "branespace/app/runtime/registry_acquisition/profile.py").is_file():
        parser.error("--core-root must provide the admitted Core package verifier.")
    sys.path.insert(0, str(root))
    try:
        if args.command == "keys":
            initialize_keys(args.keys)
            from branespace.app.runtime.registry_acquisition.profile import digest

            print(
                json.dumps(
                    {"rootSha256": digest(private_read(args.keys / "root.json"))}
                )
            )
        elif args.command == "prepare":
            prepare_candidate(args)
        else:
            publish_candidate(args)
    except (ValueError, OSError, KeyError):
        print(
            "Publication did not complete. Inspect the candidate and its durable receipt before retrying.",
            file=sys.stderr,
        )
        raise


if __name__ == "__main__":
    main()
