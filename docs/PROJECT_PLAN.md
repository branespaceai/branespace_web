# branespace.ai official registry — project plan and discussion summary

## Status of this document

This document records the architectural discussion that led to the first registry prototype and explains what has been implemented in this repository.

> ## Explicit long-shot notice
>
> This is a **long-shot implementation** produced without complete visibility into the current branespace backend, ADRs, plugin source catalog, manifest schemas, activation lifecycle, package loader, capability contracts, permission system, event ledger, installer, authentication model or deployment pipeline.
>
> The underlying principles are solid, but specific source code will almost certainly need adjustment when the project is opened in Codex alongside the real branespace repository. Names, API paths, DDL, package fields, compatibility ranges, installation commands, ports, signatures, trust labels and module boundaries are proposals—not authoritative facts.
>
> Codex should treat this project as an architectural seed and reference implementation. It must inspect the real backend before merging contracts or copying schemas. Where existing backend decisions conflict with this prototype, the existing deliberate backend architecture should normally win unless there is a clear reason to revisit it.

---

# 1. Discussion summary

## 1.1 Public website

`branespace.ai` should become the public entry point for the open-source project. It should combine several related but logically separate surfaces:

```text
product introduction
getting-started instructions
documentation and SDK docs
official plugin registry
optional publisher console
optional braneID account surface
machine-readable registry API
```

The site should remain restrained and documentation-like rather than becoming a large marketing SaaS. A simple top-level navigation is sufficient:

```text
brane | Get Started | Docs | Plugins | GitHub
```

Anonymous use must remain first-class. A user should be able to:

- read documentation;
- browse the registry;
- download or install public plugins;
- run branespace locally;
- use custom/LAN registries;
- avoid braneID entirely.

## 1.2 Official registry, not mandatory registry

The official registry should be trusted and preconfigured, but the kernel must support other sources:

```text
https://branespace.ai              official
https://registry.company.lan       organization/LAN
http://server.home.lan             personal
/path/to/package.bspkg             local package
Git/source reference               development or sideloading
```

The registry protocol must therefore be designed before the storefront is treated as authoritative. The website is one implementation of that protocol.

## 1.3 App Store-like discovery

The registry should feel closer to an App Store than to an unstructured package index:

- visual plugin cards;
- broad discovery categories;
- publisher and verification status;
- compatibility and release channel;
- trust/execution mode;
- detail pages with screenshots;
- permissions and contributions shown before installation;
- source, license, changelog and versions;
- one clear Install button.

A detail view may look like a modal or sheet when entered from the plugin grid, but it must have a real URL for deep links, browser history, sharing and indexing.

## 1.4 Install from website to local kernel

The public website must not silently call a privileged localhost API or receive a local administrative token.

The proposed first flow is:

```text
user selects Install on branespace.ai
        ↓
website opens top-level loopback URL in a new tab
        ↓
local branespace system page receives an install intent
        ↓
local kernel independently fetches registry discovery document
        ↓
local kernel verifies release metadata, compatibility and digest
        ↓
local UI shows permissions and trust mode
        ↓
user confirms locally
        ↓
local kernel downloads and atomically installs package
```

Proposed default local address:

```text
http://127.0.0.1:47371
```

The site also provides:

- configurable local address;
- copyable install URL;
- CLI fallback;
- direct immutable package endpoint.

A future packaged desktop application may register a custom protocol, but the custom protocol must remain an enhancement rather than the sole install path.

## 1.5 braneID

braneID is optional identity infrastructure, not a requirement for local use.

Potential uses:

- publisher verification;
- publisher organizations;
- device authorization;
- favourites and collections;
- shared/public branes;
- distributed collaboration;
- networking and federation.

The registry should be a client of an identity service such as `id.branespace.ai`, not the identity provider itself.

Likely flows:

```text
desktop/local server: Authorization Code + PKCE + loopback redirect
headless/CLI: OAuth Device Authorization
```

The first registry release does not need braneID. GitHub OAuth may initially be sufficient for publisher identity, subject to the real backend and legal/security review.

## 1.6 Technology choice

The agreed minimal stack is:

```text
SolidJS
Vite
Cloudflare Vite plugin
one Cloudflare Worker
Workers Static Assets
D1
R2
```

Later publishing phases may add:

```text
Cloudflare Queues
Turnstile
GitHub OAuth
braneID/OIDC
```

The project intentionally avoids:

- multiple services;
- Durable Objects;
- KV;
- Vectorize;
- payment infrastructure;
- ratings and reviews;
- recommendation systems;
- a heavy server framework.

The current Worker uses a small hand-written router rather than Hono or another dependency.

---

# 2. Architectural principles

## 2.1 Protocol first

The official site and local kernel must share stable machine contracts:

```text
registry discovery document
plugin manifest
release descriptor
package artifact
install intent
catalog snapshot
```

The frontend may change appearance without changing those contracts.

## 2.2 Immutable versions

A published plugin version must be immutable within a registry.

The registry may mark it:

```text
yanked
deprecated
quarantined
```

but must never replace its bytes while preserving the same plugin ID and version.

If two registries claim the same plugin ID/version with different hashes, the local kernel must report a conflict rather than silently choosing one.

## 2.3 Content-addressed artifacts

Every package is addressed by SHA-256. The release descriptor binds:

```text
registry identity
plugin identity
version
manifest hash
artifact hash and size
compatibility
dependencies
publication time
release state
signatures
```

R2 keys should be based on content hash:

```text
packages/<sha256>.bspkg
```

## 2.4 Visible trust

Plugin cards and detail pages must expose, before installation:

- official/verified/community publisher status;
- trusted-native, sandbox-only or backend-only execution;
- requested permissions/capabilities;
- source repository and license;
- compatibility;
- signature and verification status.

Same-realm trusted-native code is fully trusted regardless of how narrow a JavaScript context object appears.

## 2.5 Local authority

The remote registry recommends an installation. The local kernel decides whether to install it.

The local kernel is responsible for:

- registry trust roots;
- signature verification;
- compatibility checks;
- dependency resolution;
- permission presentation;
- final confirmation;
- atomic installation;
- activation and rollback.

## 2.6 Anonymous first

No account should be needed for Phase 1 read APIs or public package downloads. Identity should add network features, not remove local sovereignty.

---

# 3. Phase 0 — protocol

Phase 0 is represented in this repository by `packages/registry-contracts/`, API endpoints and design documents.

## 3.1 Discovery document

```text
GET /.well-known/branespace-registry.json
```

It identifies:

- protocol and version;
- registry ID and human name;
- API base URL;
- catalog snapshot URL;
- public signing keys;
- supported capabilities;
- anonymous-access policy;
- terms/privacy links.

The current key is explicitly a prototype placeholder.

## 3.2 Read API

Implemented routes:

```text
GET /api/registry/v1/health
GET /api/registry/v1/plugins
GET /api/registry/v1/plugins/:id-or-slug
GET /api/registry/v1/plugins/:id/versions
GET /api/registry/v1/plugins/:id/versions/:version
GET /api/registry/v1/plugins/:id/versions/:version/manifest
GET /api/registry/v1/plugins/:id/install-intent
GET /api/registry/v1/artifacts/:sha256
GET /api/registry/v1/categories
GET /api/registry/v1/publishers/:id-or-slug
GET /api/registry/v1/catalog/snapshot
```

Public reads support anonymous access and CORS.

## 3.3 Package format

The current `.bspkg` fixture is a deterministic ZIP containing:

```text
branespace.plugin.json
README.md
LICENSE
```

The proposed full format allows:

```text
backend/
frontend/
assets/
migrations/
SBOM.json
```

The real backend package loader must confirm exact paths and restrictions.

## 3.4 Schemas

The repository contains draft JSON Schemas for:

- plugin manifest;
- registry discovery;
- release descriptor;
- install intent.

They are deliberately permissive around plugin contributions because the full backend manifest is not available in this context.

## 3.5 Multi-registry model

Proposed local configuration:

```yaml
registries:
  - id: official
    url: https://branespace.ai/.well-known/branespace-registry.json
    priority: 100
    trust: pinned

  - id: company
    url: https://registry.company.lan/.well-known/branespace-registry.json
    priority: 200
    trust: user-approved
```

Trust and priority are local policy. A higher priority must not silently resolve hash conflicts for an identical immutable version.

---

# 4. Phase 1 — public read-only site

Implemented UI:

```text
/
/get-started
/docs
/docs/:slug
/plugins
/plugins/:slug
/publishers/:slug
/publish       Phase-2 explanatory scaffold
/account       optional identity scaffold
```

## 4.1 Landing page

The landing page includes:

- project thesis;
- local-first/plugin-native/open-source principles;
- platform installation tabs;
- featured registry entries;
- SDK and registry entry points;
- GitHub link.

Installation commands are marked as placeholders.

## 4.2 Registry storefront

Implemented:

- search;
- category filter;
- trust-mode filter;
- sorting;
- pagination;
- featured cards;
- official, verified and community badges.

Search uses a simple normalized D1 `search_text LIKE` query. FTS can be introduced later if catalog size justifies it.

## 4.3 Plugin details

The detail page shows:

- screenshots;
- publisher;
- version and channel;
- license;
- compatibility;
- execution trust;
- contribution counts;
- permissions and risk;
- dependencies;
- version hashes and prototype signature state;
- manifest/release links;
- install flow.

## 4.4 Worker and static assets

One Worker handles:

- registry API;
- D1 reads;
- R2 package reads;
- static fixture fallback;
- plugin/publisher metadata injection for direct navigation;
- SPA static assets.

D1 and R2 are optional in local syntax because Cloudflare currently supports automatic provisioning. Production resource names and IDs must be reviewed.

## 4.5 D1 fallback

If D1 is unbound or migrations are missing, the Worker and frontend fall back to a bundled prototype catalog. This makes the reference project inspectable immediately but must not hide production migration failures. Production should fail health checks loudly when required storage is unavailable.

## 4.6 R2 fallback

The repository ships tiny deterministic fixture packages as static assets. The artifact endpoint checks R2 first and then those fixtures.

Production must remove this fallback or restrict it to explicit development mode.

---

# 5. Later phases

## Phase 2 — publisher workflow

Planned:

```text
GitHub OAuth
publisher namespaces
immutable uploads
manifest validation
package scanning
Cloudflare Queue pipeline
human moderation
release signing
Turnstile on abuse-sensitive entry points
```

Proposed states:

```text
draft
uploaded
validating
needs-changes
pending-review
approved
published
quarantined
yanked
```

The current `/publish` page explains the model but does not accept credentials or writes. Publisher API methods return HTTP 501 by design.

## Phase 3 — braneID

Planned:

- reusable OIDC issuer;
- PKCE loopback authorization for local clients;
- device authorization for headless clients;
- publisher organizations;
- device authorization;
- favourites and collections;
- optional synchronization.

## Phase 4 — federation

Planned:

- third-party registry conformance suite;
- LAN and offline registries;
- mirroring;
- trust-root import;
- registry priorities;
- collision UX;
- signed offline snapshots.

---

# 6. Data model

The D1 migrations model:

```text
publishers
plugins
plugin_versions
categories
plugin_categories
plugin_permissions
plugin_contributions
plugin_dependencies
release_signatures
registry_metadata
```

The schema is intentionally normalized enough for filtering and policy while retaining JSON fields for:

- compatibility;
- tags;
- screenshots;
- full manifest snapshots.

DDL is informative, not authoritative relative to the real backend.

---

# 7. Security invariants

Before any production launch:

1. Generate a real offline Ed25519 registry signing key.
2. Publish only public keys from the Worker.
3. Define canonical serialization for signed release descriptors.
4. Verify package digest at upload and download.
5. Make version mutation impossible through application policy and database permissions.
6. Separate trusted-native and sandbox-only publication paths.
7. Validate archive paths against traversal and symlink attacks.
8. Apply package-size and decompressed-size limits.
9. Require source, license and publisher provenance.
10. Scan executable/native content and declarations.
11. Add CSP, OAuth state/PKCE, Turnstile and request throttling where appropriate.
12. Audit every moderation and release-state transition.
13. Keep local installation confirmation mandatory.
14. Never send a raw local-kernel administrative credential to the public site.

The fixture release descriptors are explicitly unsigned and unsafe for production.

---

# 8. Cloudflare deployment model

```text
SolidJS/Vite client
        +
Cloudflare Worker API
        +
Workers Static Assets
        +
D1 metadata
        +
R2 artifacts
```

Phase 2 may add Queues and a dead-letter queue for validation jobs.

The Cloudflare Vite plugin keeps local Worker execution close to production `workerd` behaviour and deploys Worker plus static assets as one unit.

---

# 9. Codex reconciliation checklist

Before adopting this project, Codex should answer:

## Backend/plugin contracts

- What is the canonical plugin ID syntax?
- What manifest version already exists?
- Which contribution schemas and capability names are authoritative?
- How are active plugin sources and registries currently represented?
- Is there already a package/source descriptor or trust model?
- How are dependencies and compatibility expressed?
- Does the backend already have signing/integrity abstractions?

## Installation

- What is the real local port and system route?
- Is branespace a browser-only local server, desktop wrapper, CLI or several distributions?
- What is the authoritative install command on each platform?
- How should local confirmation and permission grants be represented?
- What is the atomic installation/rollback mechanism?

## Identity

- Is braneID already modeled?
- Which component owns OIDC?
- What publisher namespace model is appropriate?
- Should GitHub OAuth precede braneID?

## Storage/deployment

- Does Cloudflare remain the desired production target?
- Should registry metadata share any backend schema or stay independent?
- What package sizes are expected?
- Which objects belong in R2 versus source repositories?
- Is an external scanner or build runner required?

## Legal and governance

- Which licenses are allowed initially?
- Is the official registry open-source-only?
- Who moderates releases?
- What is the process for takedown, quarantine and security advisories?

---

# 10. Definition of done for the first real milestone

A real Phase 0/1 milestone should not be declared complete until:

- the real kernel can consume the discovery document;
- at least one signed fixture package can be installed locally;
- a wrong hash and wrong signature are rejected;
- permission review occurs locally;
- a plugin can be found through website and machine API;
- direct plugin URLs have correct metadata;
- anonymous browsing and installation work;
- a second test registry passes conformance tests;
- identical-version hash conflicts are surfaced;
- package yanking does not rewrite history;
- backend and website schemas are generated from or validated against one authoritative contract set.

---

# 11. Overall assessment

The project direction is coherent:

```text
minimal public site
+ protocol-first registry
+ anonymous browsing
+ local confirmation
+ immutable packages
+ optional identity
+ self-hostable registries
```

The main risk is not the SolidJS or Cloudflare implementation. It is premature commitment to registry and package contracts before inspecting the full backend.

Accordingly, the best use of this repository is:

```text
architectural reference
UI prototype
protocol discussion artifact
Codex starting branch
contract test seed
```

It should not be treated as drop-in production code until the reconciliation checklist is complete.
