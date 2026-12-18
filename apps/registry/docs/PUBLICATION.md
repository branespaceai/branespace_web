# Publish signed first-party plugins

Core ADR-006 governs this signed publication and package-acquisition path. Only a
committed release with its immutable package in R2 enters the public catalog.
Catalog browsing, package trust, local installation and activation are separate.
Application installers use their own signing authority.

The official plugin source is the `branespaceai/branespace_plugins`
monorepo. Once a release is published, anyone can download its packaged source. First-party code uses AGPL-3.0-only; packages retain
component notices, tests and source provenance. The 13 Core catalog manifests
are declarations/contracts, not additional downloadable feature releases.

## Operator custody

Keep keys outside Git in an owned mode-0700 directory, with mode-0600 files.
`publication.py keys` creates distinct root, targets, snapshot and timestamp
Ed25519 keys plus an owner credential. Never print them or place them in ordinary
Worker vars. Keep root and targets keys local; install only the owner credential
and snapshot/timestamp keys as encrypted secrets for the selected Worker. The helper
`publication_signing.worker_secrets()` returns values for private stdin transfer.

Use separate signing keys, owner credentials, D1 databases and R2 buckets for production and staging. The production Registry identity is `ai.branespace.registry.official` at `https://registry.branespace.ai`.
`REGISTRY_TUF_ROOT_SHA256` is a public bootstrap fingerprint. Confirm it against
the private operator's `root.json` before enabling package trust in Core.

The scheduled Worker checks every six hours, renews timestamp metadata before
12 hours remain, and renews snapshot metadata before 3.5 days remain. It never
changes target identities. Operator-signed targets expire after 89 days and
must be renewed before half their lifetime; the bootstrap root expires after
365 days. Record these dates in operator custody. A sufficiently long outage
requires operator recovery rather than accepting expired metadata. The initial
publisher admits root version 1 only; changing root authority requires an
explicit reviewed rotation rollout, never replacing `1.root.json`.

## Prepare and publish

Use Core's Python 3.14 environment with the `registry` extra. The plugin checkout
must be clean and committed, with the approved official origin. Supply both
explicit discovery roots: the monorepo and its nested computer-provider catalog.
Each plugin ID in the compatibility JSON requires `platforms` and `architectures`
arrays. The publisher supplies `python` and `coreVersion` and rejects overrides.

To approve an eligible provider for onboarding, select its ID with `--plugin`
and add `"onboarding": "0.1.36"` alongside its arrays, using the exact reviewed
final version. Omit this field for ordinary publication. The publisher records
the manifest contract digest in the package’s reserved `SOURCE.json`. This
choice changes the immutable package bytes and must precede first publication.
Core retains control of eligibility, activation and permissions.

```sh
CORE_PYTHON=/absolute/path/to/branespace/.venv/bin/python
CORE_ROOT=/absolute/path/to/branespace
PLUGIN_REPOSITORY=/absolute/path/to/branespace_plugins
SIGNING_DIRECTORY=/absolute/private/operator/registry-publication
CANDIDATE_DIRECTORY=/absolute/private/disposable/candidate

"$CORE_PYTHON" apps/registry/scripts/publication.py --core-root "$CORE_ROOT" prepare \
  --environment production \
  --origin https://registry.branespace.ai \
  --registry-id ai.branespace.registry.official \
  --keys "$SIGNING_DIRECTORY" \
  --plugin-repository "$PLUGIN_REPOSITORY" \
  --source-root "$PLUGIN_REPOSITORY" \
  --source-root "$PLUGIN_REPOSITORY/agentic_computer_resource_local/plugins" \
  --plugin ai.branespace.core.agentic_engine --release-channel stable \
  --compatibility /absolute/path/to/compatibility.json \
  --output "$CANDIDATE_DIRECTORY"

"$CORE_PYTHON" apps/registry/scripts/publication.py --core-root "$CORE_ROOT" publish \
  --keys "$SIGNING_DIRECTORY" --candidate "$CANDIDATE_DIRECTORY"
```

Repeat `--plugin ID` for every approved coordinate in the batch. The official
publisher can choose `--release-channel stable` for final numeric versions
such as `0.3.47`, or select `beta` or `alpha` for an intended preview. The
channel is part of the reviewed candidate and its receipt digest. Omitting it
keeps an existing version's channel and lists a new version as alpha. The
Registry rejects an attempt to relabel an existing version. New community
publications keep their alpha channel.

To publish a new version while keeping the current catalog listing, pass
`--plugin ID --preserve-current-version VERSION` to `prepare`. Select one
official plugin and name its existing current version. Clients can request
the new version explicitly on a compatible host. An ordinary retained
release can later become the default by publishing the same immutable release.

For a plugin that requires the H5 host, use the H5 Core checkout and pass
`--plugin ID --release-channel stable --preserve-current-version 0.4.0 --requires-hf5 0.4.1`
to `prepare`, replacing the example versions with the current stable version
and the exact newer version in the committed manifest. The publisher sets the signed
`compatibility.coreVersion` to `0.1.0-hf5`. H5 clients can discover
`0.4.1` while the default listing stays at `0.4.0`. The Registry refuses to
promote an H5-only release to the default. Without the flag, the publisher
uses the ordinary Core version `0.1.0`.

Use small publication batches on Cloudflare Free to stay within its D1 query limit.
Prepared candidates include exact Git coordinates, full source archives, file
inventories, manifests, four signed metadata roles and listing metadata.
Preparation validates each archive with the same verifier Core uses. The owner
endpoint authenticates before body reads, checks signatures and immutable
coordinates, and reads every referenced R2 object back before an atomic D1
compare-and-swap makes the release visible.

An attempt file is written before the publication request. Repeating `publish`
for that candidate only reads its durable receipt; it never resends an uncertain
write. A 404 receipt plus an unchanged authoritative head can establish that a
failed local transaction did not publish. Preserve that evidence, fix the
cause, then prepare a fresh candidate. Never delete the attempt marker to force
an automatic retry. Existing release coordinates cannot be replaced.

## Focused verification

Use a disposable Worker configuration, database, bucket and keys. For local testing, select the disposable environment and its loopback origin and identity. The publisher checks the environment, origin and Registry identity together before opening any authenticated connection. For staging, select the staging environment, the staging Worker origin and `ai.branespace.registry.staging`.

```sh
PYTHONPATH="$CORE_ROOT" "$CORE_PYTHON" -B apps/registry/scripts/verify_publication_environment.py
node apps/registry/scripts/verify-publication.mjs FIRST_DISPOSABLE_CANDIDATE DISPOSABLE_KEYS
npm run typecheck:registry
```

The publication check uses in-memory SQLite and objects: unauthorized requests,
missing packages, concurrent CAS rollback, uncertain commit reconciliation,
immutable public visibility, stale replay and scheduled metadata renewal.
Core's focused acquisition tests exercise real signed HTTP downloads, hostile
archives, root trust, rollback, selected-storage facts, lifecycle admission,
restart recovery and host rejection. Focused macOS installation evidence does
not qualify all runtime providers, CPU architectures or database adapters.
