# Registry protocol proposal

## Purpose

Define the minimum protocol that allows a branespace kernel to discover and consume an official, private, LAN or personal plugin registry.

## Discovery

```http
GET /.well-known/branespace-registry.json
```

The document identifies the registry, protocol version, API base, keys and supported capabilities.

## Resource identity

```text
registry ID     stable namespaced identifier
plugin ID       stable namespaced identifier
version         immutable release coordinate
artifact hash   immutable content identity
```

The complete package coordinate is:

```text
registry + plugin ID + version + artifact SHA-256
```

## Read API

See `apps/registry/src/worker/index.ts` for the prototype implementation.

## Caching

- discovery and plugin metadata: short public cache;
- catalog snapshot: medium public cache;
- release descriptor: immutable cache after publication;
- artifact: one-year immutable cache.

## Conflicts

If two registries return the same plugin ID/version with different hashes, the client must surface a conflict. Registry priority is not permission to hide an integrity disagreement.

## Yanking

Yanking affects selection and warnings, not the historical release descriptor or artifact digest. Existing installations should remain auditable.

## Signatures

Production should sign canonical release descriptors with Ed25519. This repository does not define canonical JSON serialization yet; that must be resolved before signing is implemented.

## Conformance

A future conformance suite should verify:

- well-known discovery;
- schema compliance;
- immutable artifact delivery;
- digest correctness;
- signature verification;
- yanked-version semantics;
- collision reporting;
- anonymous read behaviour;
- offline snapshot support.

## Current development catalog boundary

Core's Accepted ADR-129 and ADR-130 govern this integration; this proposal does
not authorize production publication or package acquisition. The local prepare
and import commands described in [the README](../README.md#import-real-local-development-plugins)
implement only the explicitly selected, non-publishable development projection.

Canonical plugin IDs and versions come from Core-validated `plugin.json` bytes,
not a Registry-maintained plugin/model list. The prepared bundle retains exact
manifest and deterministic declared-file package digests. Existing release
coordinates cannot be silently rebound to other bytes. D1 owns catalog read
projections; importing a new bundle records its digest in `catalog_revision`.
The public snapshot revision hashes the complete assembled public catalog, with
object keys sorted and the per-read `generatedAt` excluded. This includes
previously imported entries retained by additive imports. Owner listing
descriptions participate without changing executable release digests. Replaying a snapshot prepared before a selected
entry's current advertisement fails closed; the operator prepares and reviews a
fresh candidate. Explicit source drift checks are read-only and do not import or
contact Registry state.
The existing wire `published` status means visible in this browse-only protocol;
it does not turn an unsigned development snapshot into a qualified release.
The UI calls that state **Listed** and shows its non-publishable description.

Known historical prototype releases are quarantined by exact package fingerprint.
The migration does not rewrite independent packages that share an old fixture ID.
A development catalog is unavailable under a production identity or non-loopback
origin. Local D1/R2 state never becomes production publication authority.

Manifest reads preserve the exact stored bytes and accept Core's 262144-byte
manifest envelope. Catalog summaries remain within ADR-129's existing closed
schema; no source paths, credentials or runtime objects enter those responses.
The storefront requests current metadata without a browser fallback cache and
presents explicit empty/error/retry states. Core still makes registry contact only
through its separate authorized, bounded protocol client.
