# Signed first-party publication (staging R&D)

ADR-176 and Core's exact registry-package companion govern this path. Only a
committed release with its immutable package in R2 enters the public catalog.
Catalog browsing, package trust, local installation and activation are separate.
Production domains and a qualified macOS distribution are outside this rollout.

The official plugin source is the private `branespaceai/branespace_plugins`
monorepo. Publication deliberately makes the packaged source anonymously
available through staging. First-party code uses AGPL-3.0-only; packages retain
component notices, tests and source provenance. The 13 Core catalog manifests
are declarations/contracts, not additional downloadable feature releases.

## Operator custody

Keep keys outside Git in an owned mode-0700 directory, with mode-0600 files.
`publication.py keys` creates distinct root, targets, snapshot and timestamp
Ed25519 keys plus an owner credential. Never print them or place them in ordinary
Worker vars. Keep root and targets keys local; install only the owner credential
and snapshot/timestamp keys as encrypted staging Worker secrets. The helper
`publication_signing.worker_secrets()` returns values for private stdin transfer.

Staging bindings are fixed in `wrangler.jsonc`: its D1 database, R2 bucket,
registry identity and workers.dev origin are distinct from production.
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
The compatibility JSON maps each plugin ID to explicit `platforms` and
`architectures` arrays; it is an install profile, not runtime qualification.

```sh
CORE_PYTHON=/absolute/path/to/branespace/.venv/bin/python
CORE_ROOT=/absolute/path/to/branespace
PLUGIN_REPOSITORY=/absolute/path/to/branespace_plugins
SIGNING_DIRECTORY=/absolute/private/operator/registry-publication
CANDIDATE_DIRECTORY=/absolute/private/disposable/candidate

"$CORE_PYTHON" apps/registry/scripts/publication.py --core-root "$CORE_ROOT" prepare \
  --environment staging \
  --origin https://branespace-registry-staging.ivansivak.workers.dev \
  --registry-id ai.branespace.registry.staging \
  --keys "$SIGNING_DIRECTORY" \
  --plugin-repository "$PLUGIN_REPOSITORY" \
  --source-root "$PLUGIN_REPOSITORY" \
  --source-root "$PLUGIN_REPOSITORY/agentic_computer_resource_local/plugins" \
  --compatibility /absolute/path/to/compatibility.json \
  --output "$CANDIDATE_DIRECTORY"

"$CORE_PYTHON" apps/registry/scripts/publication.py --core-root "$CORE_ROOT" publish \
  --keys "$SIGNING_DIRECTORY" --candidate "$CANDIDATE_DIRECTORY"
```

Add repeated `--plugin ID` arguments to prepare a bounded subset. Cloudflare
Free limits D1 queries per invocation; use small publication batches there.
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

Use a disposable Worker configuration, database, bucket and keys. The script
also admits only an explicit 127.0.0.1 disposable origin/registry identity.
Production origins are rejected by the operator command.

```sh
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
