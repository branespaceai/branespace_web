# branespace public monorepo

Four independently buildable applications in one npm workspace. ID is currently
a private R&D implementation deployed to isolated staging; its production service
has not been launched:

```text
apps/site        →  branespace.ai      (landing + get-started)
apps/docs        →  docs.branespace.ai  (documentation + SDK reference)
apps/registry    →  registry.branespace.ai (plugin storefront + registry API)
apps/id          →  id.branespace.ai   (staging account and authentication service)
```

Shared packages live in `packages/`:

```text
packages/brand                →  brand tokens and configuration
packages/registry-contracts   →  protocol types, schemas, and seed catalog
packages/transactional-email  →  shared mail contract, templates and private SMTP adapter
```

> **Long-shot notice:** this repository was produced without the complete current branespace backend source, ADR set, plugin manifest schema, capability catalog, authentication implementation, installer, release process or package loader. It is a strong architectural starting point—not an authoritative backend integration. Expect Codex to adjust naming, routes, schemas, installation commands and source boundaries once it can inspect the real repository.

The full discussion summary and implementation plan are in [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md). The handoff instructions for Codex are in [docs/CODEX_HANDOFF.md](docs/CODEX_HANDOFF.md).

## Run locally

```bash
npm install
npm run dev:site         # http://127.0.0.1:5177
npm run dev:docs         # http://127.0.0.1:5178
npm run dev:registry     # http://127.0.0.1:5179
```

`npm run dev:registry` automatically prepares the persistent local D1 database
before starting. It selects a distinct `ai.branespace.registry.localdev`
Cloudflare environment at `http://127.0.0.1:5179`; local development never
claims the production Registry identity.

Each development app uses a strict, fixed port. If Registry startup reports
that `5179` is already in use, first verify whether the expected local
Registry is already running:

```bash
lsof -nP -iTCP:5179 -sTCP:LISTEN
curl -fsS http://127.0.0.1:5179/api/registry/v1/health
```

Reuse a healthy expected Registry or stop that exact process from its original
terminal before starting it once. Do not move the Registry to an arbitrary
port; its advertised identity and the Core development recommendation use the
exact `5179` origin. A message that inspector port `9229` is unavailable is
not an application-port conflict; together with an occupied `5179`, it
usually means another Registry development process is already running.

Running only `dev:registry` is supported. Its Docs link and `/get-started` route
stay on the local Registry and explain which optional process to start next;
it never redirects a development session to an undeployed production domain.
The Registry does not host Branespace Core or its Web Shell. A browser workflow
also runs Core at `http://127.0.0.1:8774` and the Shell at
`http://127.0.0.1:5173`; CLI-only use needs neither listener. The exact Core
commands live in the sibling `branespace` repository under
`docs/development/plugin-workspace-and-local-registry.md`.

## Optional ID development

`npm run build:id` builds the shared authentication application for Worker/D1
and Node/PostgreSQL. Running it requires explicit issuer, database, secret-file
and operator provisioning configuration; see [the ID runbook](apps/id/docs/README.md).
`npm run dev:id` starts its frontend on port `5181` only. Personal SQLite Core
use does not require ID. Adding this application does not enable Registry
authentication or publishing. Registry sign-in requires its separate
[identity configuration](apps/registry/docs/IDENTITY.md).

## Build and typecheck

```bash
npm run typecheck        # all apps
npm run build            # all apps
npm run preview:site     # http://127.0.0.1:4177
npm run preview:docs     # http://127.0.0.1:4178
```

Preview ports are deterministic and distinct from the Branespace Web Shell's
production-style local port `4173`.

## Registry browsing

The Registry opens directly into the plugin catalog. Search, category, execution
mode, publisher and featured filters are encoded in the URL, so refresh and
browser Back restore the same view. Search submits with Enter or the arrow
button; switching a filter resets pagination. Plugin pages expose descriptions,
permissions, release history and compatibility, with installation availability
shown inline. The public catalog can be empty; failed requests show a retry
state and never imply that demo releases are available.

Run the focused catalog URL checks with
`npm run test:catalog --workspace @branespace/registry`. Populated design
previews must use isolated local data; never promote quarantined fixtures just
to populate staging. See [Cloudflare deployment](docs/CLOUDFLARE_DEPLOYMENT.md)
for the existing staging build and deployment procedure.

## Registry commands

```bash
npm run registry:db:prepare:local
npm run registry:db:inspect:local
npm run registry:db:import:local -- /absolute/path/to/development-listing.sql
npm run registry:verify:fixtures
```

Migration `0004` quarantines the exact historical demo packages while retaining
those rows as evidence. Fresh and upgraded normal catalogs therefore start
without prototype release advertisements. Independently imported releases are
preserved. The explicit `static` fixture mode remains for prototype tests; it
is not a release catalog. The homepage never substitutes demo versions for an
empty or unavailable API.

### Import real local development plugins

Catalog preparation and import are explicit operations. Starting the Registry
never scans sibling repositories or fetches plugins. Create a reviewed source
selection JSON file; paths are absolute or relative to that file:

```json
{
  "schemaVersion": 1,
  "plugins": [
    { "path": "/absolute/path/to/provider.ollama", "nonPublishable": true },
    { "path": "/absolute/path/to/agentic_engine", "nonPublishable": true }
  ]
}
```

From the monorepo root, use the selected Core checkout's Python 3.14 environment:

```bash
npm run registry:catalog:prepare -- \
  --core-root /absolute/path/to/branespace \
  --sources /absolute/path/to/sources.json \
  --output /absolute/path/to/new-review-bundle

# Inspect catalog.json and its selected IDs, versions, hashes and source coordinates.
npm run registry:catalog:import:local -- \
  --core-root /absolute/path/to/branespace \
  --bundle /absolute/path/to/new-review-bundle
```

Preparation uses Core's manifest validator and declared-file snapshot boundary;
it never imports or executes plugin code. The private bundle records Git commit
and dirty state when available, exact manifest bytes, declared runtime/migration
files, and their digests. Unversioned/dirty checkouts remain explicitly
non-publishable. Keep bundles outside public assets and version control.
`--python` may select another prepared Core Python environment explicitly.

Import always selects Wrangler's `development` environment and `--local` D1/R2.
It uploads exact content-addressed objects before one transactional D1 import.
A failed upload cannot expose partial listings; a failed D1 batch rolls back.
An interruption can leave unreferenced local objects. No command retries itself.
Inspect the error and stored state before choosing an explicit retry.

Existing `(plugin ID, version)` coordinates must retain identical manifest and
package bytes. Changed bytes produce `registry_catalog_conflict`; bump the
source plugin version and prepare a new bundle. A publisher/catalog ownership
conflict also fails closed. Reimporting identical bytes is supported, upgrades
retain older versions, and unrelated entries are preserved. The catalog does
not automatically advance when a checkout is edited.

Before testing a changed plugin workspace, compare its explicit source selection
with the bundle you last imported:

```bash
npm run registry:catalog:check -- \
  --core-root /absolute/path/to/branespace \
  --sources /absolute/path/to/sources.json \
  --bundle /absolute/path/to/last-imported-review-bundle
```

The check is read-only and makes no network requests. Exit status 0 means the
selected sources match that reviewed bundle; status 1 reports drift or invalid
input. It reports newly selected or removed IDs, version changes, changed bytes
at the same version, and changed listing descriptions. This compares your
sources with the selected bundle, not with a running Registry; retain the exact
bundle after its successful import. A same-version byte change needs a source
version bump before import. For other changes, prepare a new bundle, inspect its
inventory, then import it explicitly. Include every plugin you intend this
Registry to advertise; Core source roots do not populate the Registry.

Import rejects an older reviewed snapshot for any selected entry changed by a
later snapshot, so replay cannot roll back its current advertisement. Prepare a
fresh bundle if that conflict occurs. Description-only changes advance the
catalog snapshot revision without changing the executable release identity.
After updating this importer, prepare a fresh bundle for import; the read-only
check can still inspect the source coordinates in an older bundle.

After a successful import, use **Check for updates** in the Web Shell. This
updates Registry advertisements only; local source discovery, installation,
activation, authorization and runtime loading remain Core-owned operations.

For a disposable rehearsal, pass `--persist-to /absolute/disposable/state` to
import and set `BRANESPACE_REGISTRY_PERSIST_TO` to that same directory when
starting Vite. Select an isolated strict port explicitly. A working-tree catalog
is served only with `ai.branespace.registry.localdev` on a loopback origin; an
attempt to serve it with a production identity fails closed.

Focused verification (no model calls):

```bash
/absolute/path/to/branespace/.venv/bin/python -B \
  apps/registry/scripts/verify_development_catalog.py /absolute/path/to/branespace
npm run typecheck:registry
node apps/registry/scripts/verify-core-metadata.mjs --source
/absolute/path/to/branespace/.venv/bin/python -B \
  apps/registry/scripts/verify_development_http.py \
  --core-root /absolute/path/to/branespace \
  --bundle /absolute/path/to/new-review-bundle \
  --origin http://127.0.0.1:5189
```

The last check requires the disposable Worker and only that bundle's catalog.
The public Registry remains browse-only: production signing, authenticated
publication/promotion and Core remote acquisition require their separately
admitted release workflow. A local snapshot is not evidence of public-release
qualification.

## Deploy

The apps have separate existing Cloudflare staging Workers. The manual
**Deploy staging web application** workflow selects one app and one exact commit
with successful regression CI. Its default builds and dry-runs without deploying:

```bash
gh workflow run deploy-site.yml --repo branespaceai/branespace_web --ref codex/linux-application-staging -f app=site -F deploy=false
```

Choose `site`, `docs`, `registry` or `id`; see the
[staging workflow runbook](docs/CLOUDFLARE_DEPLOYMENT.md#manual-staging-workflow)
for deployment credentials, `deploy=true`, outcome inspection and local operation.
This workflow preserves the existing download catalog. It does not migrate
databases, publish application packages, or enable production deployments.

The site defaults to `SITE_MODE=coming-soon`: the current holding page remains
public while `/oauth/client-metadata.json` stays available for MCP OAuth.
Set the Worker variable to `live` when launching the full website. This does
not change the separate Docs or Registry workers. See
[site launch modes](docs/CLOUDFLARE_DEPLOYMENT.md#site-launch-modes) for preview,
deployment, launch, and rollback commands.

Application download delivery is prepared on isolated Site staging, using its own
private R2 bucket and exact versioned URLs. The release map is empty while macOS
signing and notarization are being prepared. Unversioned `/install.sh` requests
return a plain-text 404. See the
[download staging runbook](docs/CLOUDFLARE_DEPLOYMENT.md#application-download-staging)
for storage, publication constraints and focused checks.
The staging operator can now prepare a complete candidate map from an explicit
file plan with `apps/site/scripts/stage-application-release.mjs`; it verifies
stored bytes and preserves existing mappings without deploying or qualifying a
release. Its inputs, interruption handling and separate deployment checks are in
the same runbook. For Core's R&D Linux repository output,
`apps/site/scripts/prepare-linux-release.mjs` generates that file plan locally
after verifying each copied artifact's exact hash and size.

## Architecture

- Four apps in one npm workspace monorepo.
- Apps build independently; ID exposes OIDC to explicitly registered consumers.
- Registry owns catalog D1/R2 storage; ID owns separate accounts, credentials,
  keys and migrations. Core consumes OIDC, never ID credential tables.
- The official registry is a recommendation that requires explicit local source confirmation.
- Anonymous browsing and signed package downloads are supported. Core installs exact releases only after separate signing-root confirmation; activation and permissions remain local. Production rollout remains closed.

See [docs/PUBLIC_WEB_ARCHITECTURE.md](docs/PUBLIC_WEB_ARCHITECTURE.md) for the full architecture, [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md) for local setup, and [docs/MIGRATION_NOTES.md](docs/MIGRATION_NOTES.md) for the monorepo refactor history.
