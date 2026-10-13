# Codex handoff

## Read this first

This repository is a **long-shot Phase 0/1 prototype** created outside the full branespace backend context. Preserve the principles, but verify every integration contract against the real repository before merging.

Start with:

1. `docs/PROJECT_PLAN.md`
2. `docs/REGISTRY_PROTOCOL.md`
3. `schemas/*.json`
4. `packages/registry-contracts/src/types.ts`
5. `apps/registry/src/worker/index.ts`
6. `migrations/*.sql`

## Recommended Codex workflow

### Pass 1 — inspect, do not modify

Locate and summarize existing backend decisions for:

```text
plugin manifests
plugin source catalog
activation lifecycle
capability catalog and bindings
permissions and secrets
package installation
settings/profile state
HTTP surfaces
event ledger
signatures and integrity
braneID or authentication
```

Produce a mismatch table:

| Prototype concept | Existing backend concept | Compatible? | Required change |
|---|---|---:|---|

### Pass 2 — choose authorities

For each contract, designate one source of truth. Prefer generated/shared schemas over manually duplicated TypeScript and SQL representations.

The prototype currently duplicates some seed metadata across:

```text
packages/registry-contracts/src/seed.ts
migrations/0002_seed.sql
example package manifests
```

That is acceptable for a standalone artifact, not for long-term maintenance. Replace it with one catalog fixture source plus generators.

### Pass 3 — align Phase 0

Reconcile:

- registry discovery;
- package format;
- release descriptor;
- trust mode;
- compatibility ranges;
- dependency semantics;
- install intent;
- multi-registry conflict policy.

Add contract tests before implementing authenticated publishing.

### Pass 4 — connect Phase 1

Replace the bundled seed/fallback with real D1 migrations and a deliberate development-fixture flag.

Confirm:

- canonical GitHub link;
- installation commands;
- local loopback port;
- system install route;
- docs terminology;
- official plugin IDs and versions.

### Pass 5 — production hardening

Do not expose publishing until:

- signing canonicalization exists;
- upload validation is isolated;
- package immutability is enforced;
- OAuth/PKCE and publisher namespaces are reviewed;
- moderation states and audit records exist;
- R2 package delivery is tested;
- legal documents are reviewed.

## Files that are proposals, not authorities

```text
schemas/plugin-manifest.schema.json
schemas/release-descriptor.schema.json
migrations/*.sql
packages/registry-contracts/src/types.ts
packages/registry-contracts/src/protocol.ts
wrangler.jsonc
installation commands in UI/docs
```

## Files that demonstrate stable product intent

```text
docs/PROJECT_PLAN.md
src/pages/HomePage.tsx
src/pages/PluginsPage.tsx
src/pages/PluginDetailPage.tsx
src/components/InstallDialog.tsx
```

These communicate the agreed user experience and decentralization principles even if field names change.

## Important non-regression principles

- Anonymous use remains possible.
- The official registry is not mandatory.
- Website installation requires local confirmation.
- Published versions are immutable.
- Trust and permissions appear before installation.
- The remote site receives no privileged local token.
- Same-realm native code is visibly distinguished from sandboxed code.
- The local kernel remains the final authority.
