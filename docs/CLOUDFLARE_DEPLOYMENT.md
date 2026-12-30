# Cloudflare deployment

## Production

The website, docs, braneID and Registry use `branespace.ai`, `docs.branespace.ai`, `id.branespace.ai` and `registry.branespace.ai`. The Registry also has a private scheduled signing Worker. It has no public hostname.

Before the first deployment, create the production D1 databases `branespace-id` and `branespace-registry`. Create the R2 buckets `branespace-app-releases`, `branespace-registry-packages` and `branespace-registry-quarantine`. Use the checked-in migrations for each database. Configure Cloudflare Email Service for the verified sender `noreply@branespace.ai`. Register the production Registry client with braneID using the [identity setup](../apps/registry/docs/IDENTITY.md) and provision the [publication authority](../apps/registry/docs/PUBLICATION.md) in a production key store.

The GitHub `production` environment supplies the public configuration variables `CLOUDFLARE_ACCOUNT_ID`, `ID_D1_ID`, `REGISTRY_D1_ID`, `REGISTRY_ID_CLIENT_ID` and `REGISTRY_TUF_ROOT_SHA256`. Its encrypted `CLOUDFLARE_API_TOKEN` deploys the Workers and custom domains. Provision identity, OAuth client and signing secrets as Worker secrets. The public Registry receives the publication credential and online snapshot/timestamp keys. Only the private signer receives the delegated targets key. Keep the offline bootstrap root private.

Run `npm ci`, `npm run build`, then `node tools/production/rehearse.mjs` to dry-run all five bundles and check two successive migrations against fresh local ID and Registry databases. For cutover, choose **Production Workers** in GitHub Actions and enter the exact Web main commit that passed release qualification. Select **Apply the selected ID or Registry database migrations** on the first deployment of each database-backed service, or for a release that changes its schema. Deploy ID, Registry and the private signer. Publish the signed plugins and check the Registry from a fresh Core instance. Deploy Docs and the site, then verify the four public HTTPS origins. An interrupted deployment requires reading its active Worker version before retrying. The standard staging runbook below uses separate resources.

The site preserves its operator-managed download map. Publish the qualified native files through the production object operator and activate its independently approved selection through the Site workflow. `APPLICATION_DOWNLOADS` can pin the exact R2 map by SHA-256, and `APPLICATION_INSTALL_RELEASE` names its stable version and packaging revision (for example `0.1.0/1`). The approved operator can also bind separate Mac and Windows revisions in that same value. [Production native downloads and receipts](PRODUCTION_APPLICATION_DOWNLOADS.md)

## Isolated staging targets

All four `env.staging` configurations select account
`ac41b93d510977ab50ab06e6d28535ce`, enable `workers_dev`, disable preview URLs,
and have an empty `routes` array. No custom domain or DNS change is needed.

| App | Staging URL | Owned resource |
| --- | --- | --- |
| Site | https://branespace-site-staging.ivansivak.workers.dev | Static assets, presentation/download Worker, R2 `branespace-app-releases-staging` |
| Docs | https://branespace-docs-staging.ivansivak.workers.dev | Static assets |
| Registry | https://branespace-registry-staging.ivansivak.workers.dev | D1 `branespace-registry-staging`, R2 `branespace-registry-packages-staging` |
| ID | https://branespace-id-staging.ivansivak.workers.dev | D1 `branespace-id-staging` |

The staging Registry D1 ID is `311df6e2-affa-4a6c-ba1a-848b5710e182`.
The staging ID D1 ID is `5190f168-1726-4818-b819-b2e1521315ce`.
These databases and the buckets are independent of production and local
Wrangler state. Neither R2 bucket has public bucket access configured.

Top-level configurations remain separate production targets: `branespace-site`,
`branespace-docs`, `branespace-official-registry`, and the planned ID target.
A default deployment command without the staging selection can target those
names. Do not use root `deploy:*` scripts for the staging procedure below.
Deployment to any `*.branespace.ai` domain needs a separate launch decision.

## CI and authority

The legacy `deploy-docs.yml` and `deploy-registry.yml` entries remain disabled.
`deploy-site.yml` now provides the manual **Deploy staging web application**
workflow for any one of the four existing staging apps. It defaults to a build
and dry-run; a deployment must be selected explicitly. Source pushes do not
deploy, migrate databases, or publish packages.
GitHub Actions was enabled for the private repository on 2026-10-20. `ci.yml`
runs read-only typechecks, builds and disposable regression checks on pushes to
`main`/`codex/**`, pull requests and manual dispatch. It uses pinned Actions,
Node 24.16.0, npm 11.13.0 and the exact dependency lock. It receives no signing,
Cloudflare or application-storage credentials. PostgreSQL/Docker checks remain
explicitly excluded from this job; the ID checks use disposable local D1 and
local protocol fixtures. The restore matrix runs after the other ID tests to
avoid competing local Worker processes; every ID test file remains selected
exactly once. This is regression CI, not release qualification.

The independent application-delivery job tests Linux and macOS plan preparation,
immutable upload and catalog assembly, uncertain-outcome handling, and Worker
downloads against loopback S3 and disposable local R2. Run the same bounded checks locally:

```bash
npm run test:delivery --workspace @branespace/site
```

The initial hosted delivery job passed all 31 checks; it did not upload to a real
bucket or create a deployable release. Source typechecking is a separate required
job: transpiled Worker tests alone cannot establish that the full strict build
passes. Regression CI carries no signing or deployment credentials. The separate
manual staging workflow described below is not application release publication.

Keep Registry and ID database, client, migration and signing authority separate.
Site/Docs need no database or identity secrets. Core consumes OIDC metadata and
must not receive ID database credentials. No production secrets are copied to
staging. Staging operator files must stay outside the repository and build
outputs, in an owner-only directory with owner-only files (0700/0600 on POSIX).

## Manual staging workflow

The workflow retains its existing filename, `deploy-site.yml`, but its `app`
choice covers `site`, `docs`, `registry` and `id`. It builds only the selected
app, with staging navigation origins, after the latest ordinary regression run
for that exact commit succeeds. Pull-request or fork runs do not satisfy this
check. A documentation-only commit skipped by CI needs an explicit `ci.yml` run
before deployment; an older green commit is not substituted.

```bash
gh workflow run deploy-site.yml --repo branespaceai/branespace_web --ref codex/linux-application-staging -f app=site -F deploy=false
```

`deploy=false` compiles, checks and retains the portable bundle without cloud
credentials. The later deploy job is selected with `-F deploy=true`. It uses the
same run's immutable artifact on a separate runner, checks its revision, bytes,
fixed account/Worker/bindings and asset exclusions, uploads one version with
`wrangler versions upload`, and activates that returned UUID at 100% with
`wrangler versions deploy`. Both commands stay within the selected Worker.
The deployment job installs its tools without npm lifecycle scripts and receives
its Cloudflare credential only in the final deployment step. It does not rebuild
the app. Neither job receives application-signing or Registry-signer keys.

The `staging` GitHub environment must contain `CLOUDFLARE_STAGING_API_TOKEN`.
Use Cloudflare's **Editor role scoped to individual existing Workers**, selecting
only `branespace-site-staging`, `branespace-docs-staging`,
`branespace-registry-staging` and `branespace-id-staging`. Do not grant the signer
Worker, production Workers, account-wide Worker administration, zone routes,
R2 object access or D1 administration. Cloudflare documents the
[individual Worker scope](https://developers.cloudflare.com/workers/authorization/workers/).
The token can deploy code that uses the selected Workers' existing bindings; it
is deployment authority for those staging applications, not a read-only token.
Store it through GitHub's encrypted environment secret input, never in this
repository, a workflow input, build artifact or chat. For example, the owner can
enter it at the local prompt from:

```bash
gh secret set CLOUDFLARE_STAGING_API_TOKEN --repo branespaceai/branespace_web --env staging
```

Restrict that environment to the reviewed staging implementation branch and
`main`. Environment reviewer support depends on the GitHub plan; this workflow
does not claim that a manual approval rule exists merely because an environment
is named. Repository maintainers and admitted source remain trusted. A green
regression run is not a security review or release qualification.

`APPLICATION_DOWNLOADS` is deliberately absent from the prepared Site config.
`keep_vars` requests retention of existing variables. Before/after checks compare
the catalog of the version selected by the active deployment, and the uploaded
candidate must preserve that same catalog. Script settings can describe a newer
upload that is not serving traffic, so they are not the source for this check.
The operator requires one active version at 100%; a split deployment stops for
inspection. Source configuration cannot publish a release through this workflow.
The existing workers.dev endpoint must already be enabled, version previews disabled, and
schedules must match the checked configuration. This workflow preserves those
triggers rather than recreating them. Both stale
bindings and unsupported new bindings stop deployment for inspection. Database
migrations, account/client provisioning, signer deployment, package uploads and
release-map promotion remain separate operator work.

The private artifacts are retained for seven days; deployment outcome receipts
for fourteen. An interrupted command records `outcome_unknown`; a successful
Wrangler command followed by a failed check records `deployed_checks_pending`.
A known upload records `uploaded` and its version UUID before checking the
candidate bindings, source tag and unchanged live deployment. If those checks
fail, that version is not activated. The receipt also retains the previous
deployment UUID and download-catalog digest. No failure state triggers a repeat
upload, activation or automatic rollback. Inspect the
current Cloudflare version and the retained receipt before making a new attempt.
The same receipt path cannot be reused. Concurrent publishing can legitimately
change the catalog digest: investigate that result without restoring an older
map. Same-Worker workflow runs are serialized, but that does not lock manual
Cloudflare or publication operations.

The first hosted run with a per-Worker token uploaded Site successfully, then
Wrangler 4.125.0's combined `deploy` command failed while reading the account-wide
`workers/subdomain` endpoint. Read-only reconciliation confirmed the new HTML was
live and both old/new version catalog digests matched. The version commands avoid
that account-level trigger operation; do not expand token access or treat a
combined-command failure as proof that no upload occurred. Cloudflare documents
these [per-Worker commands](https://developers.cloudflare.com/workers/authorization/workers/#wrangler)
and [version deployment](https://developers.cloudflare.com/workers/wrangler/commands/workers/#versions).

Focused local checks: `npm run test:staging`. These use inert files and simulated
remote responses. Real app builds and both compilation/portable Wrangler dry-runs
are separate checks; successful dry-runs do not establish live authentication.

## Build and inspect before deployment

Use the lockfile's Node 24.16.0 and Wrangler 4.125.0. Authenticate with
`npx wrangler login` and inspect `npx wrangler whoami`; do not print tokens.
From the monorepo root:

```bash
export VITE_BRANESPACE_SITE_ORIGIN=https://branespace-site-staging.ivansivak.workers.dev
export VITE_BRANESPACE_DOCS_ORIGIN=https://branespace-docs-staging.ivansivak.workers.dev
export VITE_BRANESPACE_REGISTRY_ORIGIN=https://branespace-registry-staging.ivansivak.workers.dev
export CLOUDFLARE_ENV=staging
export CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false
export WRANGLER_SEND_METRICS=false
npm run build
```

The `VITE_*` values are compiled into frontend links. Worker variables alone
cannot rewrite them. `CLOUDFLARE_ENV=staging` selects the Registry's Cloudflare
Vite environment during the build. Vite emits a flattened config at
`apps/registry/dist/branespace_official_registry/wrangler.json`; the directory
name comes from the base config, but its **contents must name
`branespace-registry-staging`**. Pass that explicit generated file without
`--env`. For the other apps pass the explicit source config with `--env staging`.
This also avoids accidental use of Vite's generated deployment redirect.

Before each remote action, inspect the four source `env.staging` blocks and the
generated Registry config. Stop if a name, account, D1 UUID, bucket, issuer,
Registry ID, origin or route differs from the table above. Confirm the Registry
source and generated `.assetsignore` contain `/packages/*` and the Site's
contains `**/.DS_Store`. The Registry client ID is public configuration; its
secret must never appear in either config.

```bash
node node_modules/wrangler/bin/wrangler.js deploy --dry-run --config apps/site/wrangler.jsonc --env staging
node node_modules/wrangler/bin/wrangler.js deploy --dry-run --config apps/docs/wrangler.jsonc --env staging
env -u CLOUDFLARE_ENV node node_modules/wrangler/bin/wrangler.js deploy --dry-run --config apps/registry/dist/branespace_official_registry/wrangler.json
node node_modules/wrangler/bin/wrangler.js deploy --dry-run --config apps/id/infra/cloudflareWorkers/wrangler.jsonc --env staging
```

Dry runs establish the selected bundle and bindings, not live authentication or
service health. Inspect them before proceeding. Cloudflare documents
[environment isolation](https://developers.cloudflare.com/workers/wrangler/environments/)
and [Vite environment selection](https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/).

Registry staging enables `global_fetch_strictly_public` so its ordinary HTTPS
OIDC requests can reach the ID Worker on the same `workers.dev` account. The
first hosted sign-in attempt returned 503 without that flag, even though the
public ID discovery and Registry configuration were valid. Cloudflare
[requires a public-fetch flag or service binding for Worker-to-Worker fetch](https://developers.cloudflare.com/workers/runtime-apis/fetch/).
The flag retains the existing exact issuer, endpoint and signature validation;
it adds no fallback and changes no production configuration.

## Database and identity setup

The named staging resources already exist. Do not recreate them. Their initial
migrations were applied explicitly to the staging bindings:

```bash
node node_modules/wrangler/bin/wrangler.js d1 migrations apply ID_DB --remote --config apps/id/infra/cloudflareWorkers/wrangler.jsonc --env staging
node node_modules/wrangler/bin/wrangler.js d1 migrations apply REGISTRY_DB --remote --config apps/registry/wrangler.jsonc --env staging
```

For future schema changes, review the pending migrations and exact target
before running these commands. The initial ID baseline creates no human users.
The five Registry migrations leave all eight prototype plugin/version rows
quarantined. Anonymous catalog browsing therefore has no installable releases.
`public/.assetsignore` also excludes prototype `.bspkg` fixtures from the hosted
asset manifest; database quarantine alone would not block static downloads.
Do not promote these fixtures or upload packages to R2 as part of deployment.

Follow the [ID operator runbook](../apps/id/docs/README.md) for account, client,
secret and recovery custody. The staging ID Worker needs a freshly generated
`ID_SECRET` encrypted binding. Its issuer is exactly the staging ID URL above.
The established `operator:d1` command can target this D1 through a protected
remote-target JSON file; it does not expose an operator HTTP endpoint.

Staging has a synthetic `.invalid` operator account owning one confidential
Registry client. No human account was provisioned. Its exact HTTPS redirect is
`https://branespace-registry-staging.ivansivak.workers.dev/api/account/callback`,
with identity purpose, `openid email`, authorization code, PKCE and explicit consent.
Keep that owner account: deleting it would also delete its client. Retain the
owner password, ID secret and client credentials in protected operator custody.
The explicit staging enrollment profile enables signup, verification and password
recovery. ID migration 0002 and Registry migration 0008 own quotas, delivery
receipts and verified contacts. See the [email runbook](../apps/id/docs/ENROLLMENT.md).
Both Workers use a sender-restricted native `EMAIL` binding and
`MAIL_FROM=noreply@branespace.ai`. No email API token or SMTP secret is required.

Registry `env.staging.vars` supplies `REGISTRY_ID_ISSUER` and the public
`REGISTRY_ID_CLIENT_ID`. The generated client secret belongs only in the
Registry Worker's `REGISTRY_ID_CLIENT_SECRET` encrypted binding. Read
[Registry identity setup](../apps/registry/docs/IDENTITY.md) before rotating or
replacing it. Use protected file paths, never a secret literal on a command line:

```bash
# Set these environment variables to existing protected files outside the repo.
node node_modules/wrangler/bin/wrangler.js secret put ID_SECRET --config apps/id/infra/cloudflareWorkers/wrangler.jsonc --env staging < "$STAGING_ID_SECRET_FILE"
node node_modules/wrangler/bin/wrangler.js secret put REGISTRY_ID_CLIENT_SECRET --config apps/registry/wrangler.jsonc --env staging < "$STAGING_REGISTRY_CLIENT_SECRET_FILE"
```

For a first deployment, create the Worker with the reviewed deploy command
before uploading its secret. ID fails closed without `ID_SECRET`; Registry
identity remains unavailable without its client secret. Check secret binding
names without retrieving values. Remove any transient copy of the Cloudflare
authorization token after operator work; it is not durable application custody.

## Manual staging deployment and checks

Prefer the workflow above. A local operator can use the same implementation with
an explicitly supplied staging token. Commit the reviewed source first and choose
a fresh output directory outside the checkout (shown here as an example):

```bash
node tools/staging/bundle.mjs prepare site /private/tmp/brane-site-staging-bundle
node tools/staging/deploy.mjs /private/tmp/brane-site-staging-bundle "$(git rev-parse HEAD)" /private/tmp/brane-site-staging-outcome.json
```

Use `docs`, `registry` or `id` in the preparation command for those applications.
A dirty source bundle can be inspected but cannot deploy. The script requires
existing staging resources and unchanged configured identities, preserves the
live Site download map, and records the outcome outside the immutable bundle.
Do not deploy the Site's empty source map with a raw Wrangler command.

Staging Site has `SITE_MODE=live`; the top-level production default remains
`coming-soon`. The Site Worker handles `/api`, `/oauth`, `/.well-known` and the
reserved download paths before its presentation gate. It serves public client
metadata and does not proxy Registry or Core. Site pages recheck presentation
mode; normal assets use Cloudflare asset caching.

Verify each homepage and assets, Docs deep links and runtime canonical URLs,
and cross-app navigation staying on the staging origins. Check ID `/health`
and `/.well-known/openid-configuration` for the exact issuer, Registry discovery
for `ai.branespace.registry.staging`, and the existing committed public catalog. Try a
known source fixture's `/packages/<digest>.bspkg` URL and confirm no package
archive is served; SPA fallback may return HTML. Site `/.DS_Store` must be 404.

Use a dedicated staging account to exercise Registry sign-in, explicit consent,
callback, reload and sign-out. Verify a used callback cannot be replayed and
publisher writes remain 501. Sign out of ID too; Registry sign-out only ends
its own session. Registry authentication identifies an account and grants no
publishing authority or Core membership. Do not log passwords, cookies,
authorization codes or tokens in test evidence.

Staging acquisition uses its separately pinned TUF root and committed R2 packages,
as described in the [publication runbook](../apps/registry/docs/PUBLICATION.md). If an installed Core probes this host, add it only
through the explicit custom-source probe/confirm flow under the distinct
staging Registry ID; never replace the official source identity or key, enable
an automatic fallback, or infer package installation support from browsing.
This host is not the loopback development-catalog override.

Record deployment versions and read-only resource checks privately. Compare the
existing production `branespace-site` deployment metadata with the pre-action
baseline. Staging changes must leave that Worker and all `*.branespace.ai`
routes unchanged. These checks are focused R&D evidence, not a release gate.

## Application download staging

The Site Worker has a separate `APPLICATION_RELEASES` R2 binding for application
delivery. Registry package storage and plugin publication have no binding to it.
The checked-in staging configuration advertises **no application release**;
production has neither the new bucket binding nor a download map. A successful
staging deployment is not evidence that an application release is ready to install.

`APPLICATION_DOWNLOADS` is a bounded JSON deployment variable. Its current value
is `{"schemaVersion":1,"files":[]}`. Each future entry has exactly `path`, `sha256`
(64 lowercase hexadecimal characters), and `size` (positive byte count). Accepted
paths are exact coordinates:

```text
/downloads/<version>/macos-<os-version>/<arm64|x86_64>/<build>/Branespace.dmg
/downloads/<version>/macos-<os-version>/<arm64|x86_64>/<build>/install.sh
```

These coordinates project the existing Core release identity; they do not
establish new compatibility or signing authority. The handler derives the R2 key
`sha256/<sha256>` and only calls `get` or `head`. It serves an object only when its
stored R2 SHA-256 and size match the map. Responses stream the complete object
with a digest ETag, explicit length/type, attachment disposition, `nosniff`, and
immutable caching. There is no range/resume support, latest-version redirect,
arbitrary bucket-key lookup or HTTP upload endpoint. Only GET and HEAD are allowed.

Linux delivery additionally requires an explicit `APPLICATION_RELEASE_CHANNEL`
of `staging` or `production`; the path's channel must match. Only staging is
configured. Its URL space is:

```text
/downloads/linux/<channel>/application-key.asc
/downloads/linux/<channel>/install/<version>/<arm64|x86_64>/install.sh
/downloads/linux/<channel>/apt/<arch>/pool/<sha256>.deb
/downloads/linux/<channel>/apt/<arch>/dists/<channel>/InRelease
/downloads/linux/<channel>/apt/<arch>/dists/<channel>/Release
/downloads/linux/<channel>/apt/<arch>/dists/<channel>/main/binary-<native-arch>/Packages[.gz]
/downloads/linux/<channel>/apt/<arch>/dists/<channel>/main/binary-<native-arch>/by-hash/SHA256/<sha256>
/downloads/linux/<channel>/dnf/<arch>/packages/<sha256>.rpm
/downloads/linux/<channel>/dnf/<arch>/repodata/repomd.xml[.asc]
/downloads/linux/<channel>/dnf/<arch>/repodata/<sha256>-<supported-index>
```

Here `arch` is `arm64` or `x86_64`, and APT's matching native architecture is
`arm64` or `amd64`. DNF index names are `primary`, `filelists` or `other` followed
by `.xml.gz` or `.xml.zst`, or the corresponding `_db.sqlite.bz2` name. A digest
in a path must equal the map's SHA-256 before the handler reads R2. Packages and
digest-named indexes receive immutable caching. The key, signed catalogs and
APT index aliases receive `no-store, no-transform`, so a native refresh can read
new metadata at its stable URL. The handler returns compressed index bytes as
files without an HTTP content encoding. Native APT/DNF clients verify signatures
and index/package hashes; the website does not hold application signing keys.

Windows delivery also requires the path's channel to match
`APPLICATION_RELEASE_CHANNEL`. A direct-installation directory contains five
explicitly mapped files:

```text
/downloads/windows/<channel>/<version>/x86_64/<revision>/install.ps1
/downloads/windows/<channel>/<version>/x86_64/<revision>/payload.json
/downloads/windows/<channel>/<version>/x86_64/<revision>/payload.cat
/downloads/windows/<channel>/<version>/x86_64/<revision>/application.zip
/downloads/windows/<channel>/<version>/x86_64/<revision>/BranespaceInstaller.exe
```

Chocolatey has a separate directory beneath that same release coordinate:

```text
/downloads/windows/<channel>/<version>/x86_64/<revision>/chocolatey/payload.json
/downloads/windows/<channel>/<version>/x86_64/<revision>/chocolatey/payload.cat
/downloads/windows/<channel>/<version>/x86_64/<revision>/chocolatey/application.zip
/downloads/windows/<channel>/<version>/x86_64/<revision>/chocolatey/BranespaceInstaller.exe
/downloads/windows/<channel>/<version>/x86_64/<revision>/chocolatey/branespace.<package-version>.nupkg
```

The package version uses Core's native mapping: `1.2.3`, revision 2 is
`1.2.3.2`; `1.2.3rc2`, revision 3 is `1.2.3-rc0002r0003`. Alpha and beta
use `alpha` and `beta` in the same padded label. Other package names and a
standalone `chocolatey/install.ps1` are rejected. The bootstrap stays inside
the signed recipe so installation establishes the manager's inventory.

The positive revision identifies one immutable publication of the selected
version. Its files cannot be replaced under those URLs. The bootstrap's native
verifier authenticates the catalog and installer against the owner's pinned
certificate identities; the signed manifest binds the archive, installer,
architecture and compatibility selection. Hosting and R2 hashes do not replace
Authenticode verification. Chocolatey additionally requires native NuGet author
and timestamp verification against the installed signer policy. Update-index
preparation is described below; no Windows release is advertised by the
checked-in configuration.

Unmapped download paths, including `/install.sh`, `/script.sh`, `/install.ps1`
and `/downloads/latest/...`, return a plain-text 404 even for browser navigation.
A malformed map or a mapped missing/mismatched object returns a non-cacheable
503. No download failure falls through to the holding page or SPA HTML.

Future publication must finish platform signing (and macOS notarization) and final-byte hashing first,
upload with R2's `sha256` verification and an absent-key condition, verify the
stored object, then add its reviewed mapping. Refuse changed bytes at an existing
release coordinate. Linux publication uploads immutable package/index objects
before changing the map to the signed catalogs that reference them. Reused index
aliases share the same content-addressed object. The handler enforces mapped-byte consistency, not operator
immutability: an R2 administrator can still replace/delete objects, and a Worker
administrator can replace its map or code. Publication automation and release
qualification remain unfinished. Do not use a plain object upload that omits the
stored SHA-256. See [R2 checksums and conditional puts](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/).

Before future deployments, compare the active mapping with the intended one.
Do not overwrite a nonempty active release map with the initial empty default.
Do not share application write credentials with plugin publishers or expose
the bucket through a public R2 domain.

Focused checks from the monorepo root:

```bash
node --test apps/site/tests/launch-mode.test.cjs
./node_modules/.bin/tsc --noEmit --strict --target ES2022 --lib ES2022,DOM --module ESNext --moduleResolution Bundler --skipLibCheck apps/site/src/worker/index.ts apps/site/src/worker/downloads.ts apps/site/src/worker/html.d.ts
node apps/site/scripts/verify-downloads.mjs
```

The last command uses disposable local R2 only. It checks conditional replacement
refusal, rejection of a false checksum, checksum/stream roundtrip, HEAD metadata
and a removed object's failure response. It also checks Linux channel isolation,
immutable package delivery, and catalog replacement without a stale conditional
response. It creates no application or release.

### Delivery rehearsal on 2026-10-14

All 18 focused tests and the strict Worker typecheck passed. The local R2 checks
passed, followed by a remote rehearsal with 95 bytes of explicitly inert text.
Cloudflare refused conditional replacement of that object. GET, HEAD and a full
response to a Range request returned the expected size, digest and headers;
POST returned 405, while unknown/query download paths returned plain-text 404s.

The final staging version is `4042b868-2cef-41c1-84eb-d9f6629d5f44`, with an empty
download map. The fixture mapping and its owned R2 object were removed after
the rehearsal. No application installer was published or executed. Evidence is
retained privately at `/private/tmp/branespace-download-staging-20261014/`.

This Worker-only deployment retained the already deployed site assets using
Cloudflare's [multipart `keep_assets` option](https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/).
Staging homepage and OAuth metadata hashes stayed identical. Production's
deployment and homepage hash also stayed identical. Uncommitted frontend design
work was excluded by working from a separate Git checkout. No full frontend build,
signed application acceptance or release qualification was run for this slice.

Scoped structure checks passed for Worker source (4 entries), Site tests (15)
and scripts (2), with all source files below 1,000 lines. Existing parent layout
violations remain unchanged: `apps/site` has 16 entries and mixes files/directories,
and `apps/site/src` also mixes them. This slice does not establish repository-wide
structural compliance or reorganize unrelated frontend work. Diff checks passed.

### Linux delivery rehearsal on 2026-10-19

All 23 focused tests, the strict Worker typecheck and the disposable local R2
checks passed. A separate isolated checkout preserved the owner's source changes.
The holding-page test's exact hash was updated for the owner's October 18 title
copy edit (`bc65a2e`); the page itself was not changed in this slice.

The staging Worker then served 14 explicit repository paths backed by 12 unique
R2 objects, totaling under 16 KiB. These were newly generated, signed **inert test
packages**, containing a text file and no Branespace application. Their temporary
signing key was deleted after fixture preparation. Each upload used a verified
SHA-256 and an absent-key condition; stored checksums and sizes were read back,
and conditional replacement was refused. The one-use helper initially encountered
duplicate index aliases and was corrected to reuse already verified identical
objects. Wrangler's remote-binding proxy emitted connection-loss diagnostics;
each resulting object was independently verified through the public HTTP path.

APT 3.0.3 on Debian 13 authenticated the HTTPS catalog and downloaded the exact
fixture DEB. DNF5 5.4.6 on Fedora 44 authenticated the HTTPS metadata, downloaded
the exact RPM and verified its package signature using an isolated key database.
Neither client installed a package. All 14 GET/HEAD roundtrips returned exact
hashes and lengths. Cache headers, complete responses to conditional/range
requests, write refusal and plain-text failure paths also passed.

Final staging version: `77f0f54b-8361-447f-8c7a-fb403ea7f24c`, with an empty map
and `APPLICATION_RELEASE_CHANNEL=staging`. All 12 owned fixture objects were
removed and their absence checked. The Worker-only deployment kept the existing
assets. Staging homepage/OAuth metadata hashes and production's homepage hash
and deployment identity stayed unchanged. The temporary Fedora container was
removed; the reused Debian fixture was disconnected and stopped again. Private
R&D records are under `/private/tmp/branespace-linux-delivery-20261019`.

This verifies the read-only delivery integration, not application publication or
release qualification. Full-size upload transport, reusable publication tooling,
real channel-key custody, native update integration and final application
qualification remain separate work. No signing keys, public production route,
new service or registry binding were added. No full frontend build or exhaustive
product suite was run. The same scoped structure checks passed; the existing
parent layout exceptions described above remain unchanged.

### Direct application-object staging transport (R&D, 2026-10-19)

The small remote-binding rehearsal above does not establish support for full-size
application uploads. A direct `getPlatformProxy().put()` stream lost its required
length. A local bridge supplied an explicit length and successfully uploaded a
1 MiB object, verified it through an independent remote binding, and removed it.
However, both RPC and authenticated loopback variants failed on generated 300 MiB
streams after about 50 MiB had been supplied. These are observed development-proxy
failures, not proof of an R2 object-size limit. A subsequent check confirmed all
four remote experiment keys absent. No package or download URL was published.

`apps/site/scripts/stage-application-object.mjs` therefore uses the official AWS
S3 SDK, pinned as a **development-only** dependency, for direct R2 transport. It
requires an exact expected SHA-256 and size, streams the selected file with a
64 KiB read buffer, supplies S3's checksum and `If-None-Match: *`, and verifies
the stored checksum/length before returning success. Existing exact bytes can
be reused; mismatched or missing stored checksums fail closed. Automatic retries
are disabled. The Site Worker and its deployment map are not changed by this tool.

This operator command currently runs on macOS/Linux and only targets
`branespace-app-releases-staging` in the owner's Cloudflare account. It takes no
endpoint, bucket, key or credential override. It reads a private, owner-held
`~/.aws/credentials` file with this one static profile:

```ini
[branespace-releases-staging]
aws_access_key_id=<R2 Access Key ID>
aws_secret_access_key=<R2 Secret Access Key>
```

Use an R2 **Object Read & Write** token scoped only to that bucket, and file mode
`600`. Other profiles, credential processes, role assumption, session credentials
and environment/default-account fallback cannot supply its credentials. Values
are never written to receipts or errors. See Cloudflare's
[R2 credential instructions](https://developers.cloudflare.com/r2/api/tokens/) and
[official SDK example](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/).

From the monorepo root, after preparing and verifying the artifact:

```bash
node apps/site/scripts/stage-application-object.mjs \
  --file /absolute/canonical/artifact \
  --sha256 '<expected-64-character-SHA256>' --size '<expected-bytes>' \
  --receipt /absolute/private/output/new-upload.jsonl

node apps/site/scripts/stage-application-object.mjs \
  --inspect /absolute/private/output/new-upload.jsonl
```

The input must be a current-user-owned regular file, without links or other-user
write permission. The receipt directory must already exist with owner custody;
each receipt is created exclusively with mode `600`. A connection error records
an uncertain write and stops. Inspection performs only a metadata read and
preserves that uncertainty: absence at one observation does not prove an earlier
request cannot still finish. It does not retry, delete objects or rewrite the
receipt. Application-object sizes use the existing delivery profile's 2 GiB bound;
the separate 64 KiB control-file bound applies only to credential/receipt parsing.
Neither bound applies to instance uploads or backups.

Focused verification:

```bash
node --test apps/site/scripts/verify-application-upload.mjs
BRANESPACE_UPLOAD_TEST_MIB=300 node --test --test-name-pattern='SDK streams' \
  apps/site/scripts/verify-application-upload.mjs
```

Eleven tests passed using the actual SDK against a loopback S3 protocol fixture,
including interruption after storage, concurrent conditional refusal, source
mutation, checksum/custody failures and private static credentials. The separate
300 MiB stream passed its exact length/hash check. Review corrected stream cleanup
so the final file-identity check occurs before closing its descriptor. No existing
locked dependency version or integrity changed; the SDK added 25 package records.

**Direct S3 and native Workers checksum interoperability passed on staging on
2026-10-19.** The owner supplied the bucket-scoped access keys locally; they were
placed in the private profile without printing them. Separate synthetic files
of 1 MiB + 17 bytes and 300 MiB + 17 bytes passed acknowledged conditional PUT,
native SHA-256/size readback, complete streamed GET comparison, and rejection of
different bytes at an existing key. The larger upload completed in 112.6 seconds;
the full upload/download/conditional check completed in 130.0 seconds. These are
transport observations for those fixtures, not a throughput guarantee.

The Site's native Workers R2 binding independently returned both exact stored
SHA-256 values and correct 64 KiB ranges. An incorrect checksum received native
`BadDigest` rejection and created no object. Reusing the small object produced
`writeOutcome: not_attempted`; receipt inspection performed only a metadata read.
Both uploaded fixtures were removed and absence was verified. Wrangler reported
connection-loss messages during cleanup, so independent S3 HEAD checks also
confirmed that all three experiment keys were absent. The synthetic local files
were then removed while keeping reports and scripts. The staging map stayed
empty, Site assets and production deployment were unchanged, and no application
package was published.

Every result still declares
`publicationEligible: false`: these receipts prove transport observations only,
not package identity, release admission, signing, publication or qualification.
The operator must still complete the separate repository/application validation
and publication steps. Remote experiment reports/scripts are retained privately under
`/private/tmp/branespace-large-delivery-20261019`. No full suite, application
rebuild, repin or qualification was run for this slice.

### Prepare a complete staging download map

`apps/site/scripts/stage-application-release.mjs` composes the direct uploader for
an explicitly reviewed set of files. It uses the Site handler's exact path/map
validator and the same fixed staging bucket and private credential profile. It
does not sign artifacts, evaluate release qualification, deploy a Worker or
alter the active download map. Run it with the repository's Node 24 runtime.

Prepare two owner-only (mode `600`) JSON files outside the checkout:

- `base.json`: an exact snapshot of the **current staging**
  `APPLICATION_DOWNLOADS` value, including every existing mapped release. Use
  `{"schemaVersion":1,"files":[]}` only if the active staging map is empty.
- `plan.json`: `schemaVersion: 1`, `channel: "staging"`, and a nonempty `files`
  array. Each file has exactly `path`, `file`, `sha256` and `size`: an admitted
  download URL path, a canonical absolute local filename, the final-byte
  SHA-256 and its exact positive length. Use the platform preparation outputs
  after their independent package/signature checks. Local sources must satisfy
  the uploader's ordinary-owner, regular-file and no-alias checks.

For Core's R&D Linux repository output, generate the plan locally instead of
transcribing its paths and hashes:

```bash
node apps/site/scripts/prepare-linux-release.mjs \
  --repository /absolute/private/repository.json \
  --public /absolute/private/copied-public-directory \
  --output /absolute/private/new-plan.json
```

Use the exact `repository.json` produced by Core's Linux repository preparer,
and its complete `public` tree. The tree can be copied from the Linux build host;
`--public` selects its actual canonical location on this publishing host. The
converter accepts R&D staging inventories for the disposable `branespace-rd`
identity or explicit `branespace` releases. Normal releases must carry the exact
`package_coordinates` record derived by Core: the application release version,
positive package revision and matching DEB/RPM labels. Conflicting or incomplete
labels are rejected. The converter validates download paths through the Site
handler's shared rules and streams every selected file through exact size and
SHA-256 checks. It preserves the final
signed RPM hash, which differs from the unsigned input package hash. An existing
output, missing/changed file, indirect path or shared-writable input is refused.
Success creates a new mode-`600` plan. Source verification is repeated by the
uploader before upload; the plan does not freeze local files.

This command reads no cloud credentials and sends no network request. Its
`sourceBytesVerified` result proves local bytes only; `signaturesVerified`,
`uploaded` and `publicationEligible` remain false. Preparation flags are not
cryptographic proof. Metadata references, catalog completeness, signatures,
expiry and release approval remain the platform preparer's/operator's
responsibility. The plan includes the public key recorded in the inventory.
To include a bootstrap, render it with Core's `linux_installer.py` using the
same release version, native package labels, architecture and public-key
fingerprint from this repository record. Its base URL must be
`https://branespace-site-staging.ivansivak.workers.dev/downloads/linux` and its
channel must be `staging`. Create the script under `umask 077`, then add these
options to the converter command (using the selected version and architecture):

```bash
  --installer /absolute/private/install.sh \
  --installer-url https://branespace-site-staging.ivansivak.workers.dev/downloads/linux/staging/install/0.1.0rc1/arm64/install.sh
```

Both options are required together. The converter checks every literal pin,
adds the exact script bytes to the plan and reports `installerPinsVerified`.
It does not execute or generate the script, inspect arbitrary shell behavior,
or treat matching pins as a signature. The script path is immutable: an
existing mapping with different bytes is rejected by the batch planner.
Prepare and verify the APT and DNF repositories for the advertised architecture
before making its shared bootstrap available; converting one repository does
not prove that the other manager's feed is present. Do not upload historical
or expired test repositories as current releases.

For macOS, use the final `result.json` and `Branespace.dmg` from Core's
`macos_notarization.py finish`, then render the installer against that final
image. Run the renderer under `umask 077` so the local installer is also an
owner-only publication input. Choose its exact staging download URL before
rendering; the converter does not rewrite the script:

```bash
node apps/site/scripts/prepare-macos-release.mjs \
  --notarization /absolute/private/finished/result.json \
  --image /absolute/private/finished/Branespace.dmg \
  --installer /absolute/private/install.sh \
  --image-url https://branespace-site-staging.ivansivak.workers.dev/downloads/VERSION/macos-OS/ARCH/BUILD/Branespace.dmg \
  --output /absolute/private/new-plan.json
```

Replace the URL placeholders with the selected explicit release coordinates.
The converter verifies the final image bytes against the finishing result, and
checks the installer's literal image hash/length, URL, version, OS, architecture,
build and team pins. It accepts either Core renderer: the shared-package
installer repeats its pins in the elevated scope, where they must also agree.
The final hash may differ from the originally submitted image after stapling;
only the final hash is selected. The new mode-`600` plan contains that image and
its sibling `install.sh` path. URL admission is shared with the Site handler.

This is local preparation only. It does not verify Apple signatures again,
execute or prove the behavior of a shell script, upload files, or grant release
approval. The finishing record is operator-controlled metadata, not independent
cryptographic proof. Exact signed app/helper provenance and complete release
verification remain required before staging. Pending/rejected or qualified
records, mismatched pins, changed files, unsafe file custody and an existing
output are refused. The uploader rechecks selected file bytes before transfer.

For Windows, finish native signing and run Core's
`tools/web_shell/delivery/verify_windows.ps1` with the exact release and
owner-selected certificate pins on Windows. Save its full payload observation
as UTF-8 JSON without a BOM. Installer-only observations cannot prepare a release.
The observation must include hashes of the held manifest and signed catalog,
along with the archive/installer hashes and observed certificate identities.
Transfer those exact final files to a private directory on the POSIX publishing
host. This preparation step does not run Windows executables there.

Render `install.ps1` with Core's `tools.web_shell.windows.delivery.render`, using
the same pins and a staging base URL of
`https://branespace-site-staging.ivansivak.workers.dev/downloads/windows/staging/VERSION/x86_64/REVISION`.
Keep the local observation, `payload.json` and script owner-only (mode 600),
and the directory owner-controlled. Then prepare a fresh upload plan:

```bash
node apps/site/scripts/prepare-windows-release.mjs \
  --verification /absolute/private/verification.json \
  --payload /absolute/private/payload \
  --installer /absolute/private/install.ps1 \
  --base-url https://branespace-site-staging.ivansivak.workers.dev/downloads/windows/staging/VERSION/x86_64/REVISION \
  --signer-sha256 OWNER_SELECTED_CERTIFICATE_SHA256 \
  --output /absolute/private/new-windows-plan.json
```

Repeat `--signer-sha256` only for additional explicitly allowed certificate
identities. The converter requires the native observation, canonical manifest,
final bytes and literal bootstrap pins to agree. It streams catalog and payload
hashes with bounded memory. The upload plan includes all five files and uses the
same existing staging uploader; no signing credential enters the website.
As with the Mac converter, this checks preparation metadata and bytes, not
cryptographic signatures or script behavior. Its result explicitly reports
`signaturesVerified: false`, `uploaded: false` and `publicationEligible: false`.
Native signing, release admission and publication review remain separate.

For a Chocolatey-owned application, render and sign its recipe with Core's
`tools.web_shell.windows.chocolatey.render`. Use the `/chocolatey` directory
above as its base URL. From the protected Windows release workspace, run
`tools/web_shell/windows/chocolatey/observe.ps1` against the final signed `.nupkg`,
with the independently selected digest, size, Core version, revision,
compatibility digest and signer pins. It uses the fixed native NuGet verifier
and source-free configuration; Core's Chocolatey README lists the parameters.
Save the returned object as UTF-8 JSON without a BOM. Retain the full native
payload observation as well.

Transfer both observations, the signed package, its unchanged embedded
`tools/branespace.ps1`, and the four payload files to the private publishing
workspace. Then prepare the five-file Chocolatey plan:

```bash
node apps/site/scripts/prepare-windows-release.mjs \
  --verification /absolute/private/payload-observation.json \
  --payload /absolute/private/payload \
  --installer /absolute/private/bootstrap.ps1 \
  --package /absolute/private/branespace.PACKAGE_VERSION.nupkg \
  --package-verification /absolute/private/package-observation.json \
  --base-url https://branespace-site-staging.ivansivak.workers.dev/downloads/windows/staging/VERSION/x86_64/REVISION/chocolatey \
  --signer-sha256 OWNER_SELECTED_CERTIFICATE_SHA256 \
  --output /absolute/private/new-chocolatey-plan.json
```

Here `--installer` is the unchanged bootstrap embedded in the signed package;
it is checked but is not mapped as a separate download. The converter matches
the native package observation to the package, embedded bootstrap, manifest,
version/revision and explicit signer list. Both native observations remain
operator-controlled preparation records, not authentication tokens. The website
never executes a recipe or supplies installation trust.

The reusable **Application delivery checks (unqualified)** GitHub workflow runs
the local S3/R2 and preparation checks without cloud or signing credentials, with
a five-minute job limit. The full web CI calls the same job. A manual run of this
focused workflow is not a successful full-web-CI gate for staging deployment.

```bash
node apps/site/scripts/stage-application-release.mjs \
  --plan /absolute/private/plan.json \
  --base /absolute/private/base.json \
  --workspace /absolute/private/new-attempt
```

The workspace is created exclusively under an existing owner-held parent.
Immutable package/index objects are staged first, aliases share exact objects,
and all mappings from the base are preserved. A changed immutable URL or public
key is refused before uploading. Supported mutable staging catalog/index aliases
may advance. Key rotation needs its separate owner-controlled bootstrap change.
Staging accepts at most 256 paths per plan and 768 paths or 192 KiB in the
combined map, whichever limit is reached first. Production permits 1,024 paths
per plan and up to 1,024 paths and 256 KiB in the combined map.

Each upload retains its private receipt. After staging, the command checks remote
checksum and length for **every resulting mapping**, including old entries. Only
then does it prepare `APPLICATION_DOWNLOADS.json`, together with a private
`result.json` containing the exact base/candidate hashes. Results still declare
`publicationEligible: false` and `deployed: false`: object presence is not release
approval or publication. The receipt's directory entry is flushed before a PUT
can be dispatched, alongside the existing per-phase file flushes.

On error, inspect `stopped.json` and `receipts/*.jsonl`. A lost acknowledgement
stops the batch, produces no candidate map and is never retried automatically.
Use the single-object uploader's `--inspect` command for read-only reconciliation.
After reviewing that state, an explicit new attempt must use a **new** workspace;
it can reuse verified stored bytes without another PUT. A missing old object or
changed local source also prevents a candidate map. Never deploy output from a
failed attempt, even if interruption left local output files.

An explicitly authorized staging publication can consume that successful attempt
through the existing Site deployment operator:

```bash
node tools/staging/deploy.mjs /absolute/private/verified-site-bundle EXPECTED_WEB_COMMIT_SHA /absolute/private/new-publication-outcome.json --application-release /absolute/private/successful-upload-attempt
```

Use a clean Site bundle at the reviewed Web commit, with successful regression
CI as for ordinary deployment. This option is available to the local CLI; the
ordinary GitHub web-deployment workflow continues to preserve the download map.
The publisher needs the existing Worker-scoped staging token and the existing
local `[branespace-releases-staging]` R2 profile for readback. It does not copy
those credentials into bundles or upload results.

The operator replays the saved plan/base composition and binds the exact result
and candidate hashes. Incomplete or failed attempts, changed controls and
production inputs are refused before any service request. The live Site map must
still match the saved base. Every mapped R2 object and advisory index is checked
before uploading a Worker version and again before activating its returned UUID.
The uploaded version must contain the selected map and source tag, while the
previous live deployment and map must remain unchanged until activation.
Only the staging Site accepts this option. Normal web deployments preserve the
map, and the immutable prepared Site bundle remains unchanged.

Wrangler receives the selected public map as one literal `--var` argument,
using its supported [version upload option](https://developers.cloudflare.com/workers/wrangler/commands/workers/).
The outcome retains both map hashes, the prior deployment and any known uploaded
version. A lost acknowledgement stops without retry or automatic rollback.
An existing outcome file cannot be reused. Regenerate the upload plan from a
fresh base if the active map changed before publication.

This is checked sequencing, not atomic Cloudflare configuration compare-and-set:
a separate operator can still race the final API operation. Unexpected readback
requires inspection. Signing, reviewed catalog completeness, real release-key
custody and publication approval remain separate; a staging result is not release
qualification. No production destination or credential override is accepted.

Focused checks:

```bash
node --test apps/site/scripts/verify-linux-preparation.mjs \
  apps/site/scripts/verify-application-release.mjs \
  apps/site/scripts/verify-application-upload.mjs apps/site/tests/launch-mode.test.cjs
./node_modules/.bin/tsc --noEmit --strict --target ES2022 --lib ES2022,DOM --module ESNext --moduleResolution Bundler --skipLibCheck apps/site/src/worker/index.ts apps/site/src/worker/downloads.ts apps/site/src/worker/html.d.ts
```

On 2026-10-20 all 53 checks and the strict Worker typecheck passed. The batch
checks use the actual SDK against a loopback S3 fixture, then serve its synthetic
objects through the actual Worker handler. They cover preservation/deduplication,
uncertain upload with read-only inspection and explicit retry, missing prior
objects, changed sources, retained attempt directories, immutable/key conflicts,
invalid/production paths and permitted catalog advancement. These are R&D
transport/composition checks, not release qualification.

The local conversion checks cover both package formats and architectures,
relocated inputs, the CLI without cloud credentials, malformed inventories,
changed/missing files, source and directory custody, and existing-output
preservation. The actual CLI also converted the retained Linux preparer's DNF
inventory and all seven real files (257,083,974 bytes, including its 257,005,050-byte
signed RPM). Its private output is retained under
`/private/tmp/branespace-linux-plan-20261020`. Those are historical R&D artifacts;
the check did not revalidate signatures or freshness, upload them, deploy a
Worker or qualify a release.

The real staging CLI also passed on 2026-10-20:

```bash
node apps/site/scripts/stage-application-release.mjs \
  --plan /private/tmp/branespace-batch-publication-20261020/plan.json \
  --base /private/tmp/branespace-batch-publication-20261020/base.json \
  --workspace /private/tmp/branespace-batch-publication-20261020/attempt
```

Three tiny, uniquely named synthetic payloads (not installable packages or signed
metadata) received acknowledged PUTs and exact remote checksum/length readback.
The local candidate contained four paths, sharing one index object between its
alias and by-hash URL. Its SHA-256 was
`6615e6f43c3f6a53e92367a5d86d84df23071cb5ad3a61088a3a15a665366b7f`.
The rehearsal used an empty **fixture** base, not a fetched deployment snapshot.
All three acknowledged fixture objects were checked again, deleted once and
independently observed absent. Receipts and cleanup outcomes remain in that
private temporary directory. No Worker configuration/deployment, public mapping,
application artifact, dependency lock or release qualification changed.


## Private regression CI checkpoint — 2026-10-20

Source `772df9b55608d39067867cf14d758dce62789c8b` passed hosted run
[39468092431](https://github.com/branespaceai/branespace_web/actions/runs/39468092431):
all four application typechecks/builds, Registry package-fixture verification,
12 catalog checks, four identity checks, and the application-delivery job. ID
ran 39 cases: 30 passed and nine PostgreSQL/Docker cases were explicitly skipped.
There were no failures or cancellations. The separate delivery job exercised
its 31 local R2/loopback S3 checks without remote credentials.

The first hosted build exposed unchecked optional regex captures in Linux
download-path parsing. Explicit capture guards now satisfy the full strict
TypeScript configuration; filename/path checks cover APT and DNF cases. The
initial recovery proof also conflated code retirement with a longer account and
client failure matrix. The dedicated real restore test now reads the persisted
code expiry, proves the code was initially redeemable, restores it, and verifies
rejection before that expiry plus a successful fresh login. It passed in 12.285
seconds on the hosted runner. No token lifetime was changed.

Running the longer restore matrix separately from the other Worker fixtures
completed it in 63.568 seconds, within its unchanged 90-second limit. Its
content-free stage diagnostics show progress through preparation, reconciliation,
client checks and cleanup. The successful log is retained locally at
`/private/tmp/branespace-web-ci-39468092431.log`; earlier failure logs remain
retained for comparison. This checkpoint adds no release, database migration,
signing credential, storage upload or Worker deployment.


### macOS staging preparation checkpoint — 2026-10-20

The macOS converter passed 12 focused checks for both supported architectures
and both installer forms. They cover final versus submitted hashes, UTF-8 byte
length, private output, the real CLI with an empty home and no credentials,
metadata/pin mismatches, URL admission, changed/missing files, aliases,
shared-writable inputs and preservation of existing output. These use unsigned,
inert fixtures; they do not assert Apple acceptance or execute an installer.

A separate local composition used both real Core rendering functions and the
actual Web converter CLI. Each resulting plan was accepted by the batch
planner, and both generated scripts passed `bash -n`. Its synthetic image,
helper and finishing record are deliberately unsigned. Results remain at
`/private/tmp/brane-macos-plan-composition-bdlll0q3/composition-result.json`.
No signing, upload, Worker deployment or release qualification was performed.

The complete affected delivery command, `npm run test:delivery --workspace
@branespace/site`, passed all 43 cases in 1.458 seconds with no skips. The local
log is `/private/tmp/branespace-web-delivery-macos-plan-20261020.log`. This
command now includes the macOS preparation checks in private regression CI.


The same source, `3d1cc2d7310c72d4060950902785e679acd0de27`, passed private
[run 39471391686](https://github.com/branespaceai/branespace_web/actions/runs/39471391686).
The delivery job passed all 43 checks in 4.563 seconds. The full Web job passed
all four application builds/typechecks, Registry package fixtures, 12 catalog
and four identity checks, plus 30 ID cases with nine PostgreSQL/Docker cases
explicitly skipped. Logs are retained at
`/private/tmp/branespace-web-delivery-ci-39471391686.log` and
`/private/tmp/branespace-web-ci-39471391686.log`. No deployment workflow or
credential policy changed.


### Linux package preparation handoff, 2026-10-20 (R&D)

The converter now consumes Core's explicit normal-package labels and can include
an operator-selected Linux bootstrap. All 18 focused converter cases passed,
including conflicting versions, wrong channels/hosts/architectures, changed or
repeated pins, missing files and custody failures. A composition rehearsal used
actual DEB and RPM archives, catalogs signed with disposable test keys, Core's
actual bootstrap renderer and this converter's CLI. Both plans passed local byte
and pin verification. The result is retained at
`/private/tmp/brane-linux-real-plan-composition-w_p2x_jc/composition-result.json`.

Application admission in those archives was an inert fixture. The scripts were
not executed, and neither plan was uploaded. These checks do not qualify a full
application, grant publication authority or exercise production credentials.


Hosted verification: source `02dee1cf9439e8935dc841531bd397ce6e926c4b` passed
[private Web CI run 39477121034](https://github.com/branespaceai/branespace_web/actions/runs/39477121034),
including all four application checks and all 50 delivery cases (4.127 seconds).
The delivery log is retained at
`/private/tmp/brane-linux-delivery-web-ci-39477121034.log`. Core's corresponding
versioned native-package and two-user lifecycle checks passed in
[run 39477864836](https://github.com/branespaceai/branespace/actions/runs/39477864836)
on `f1c1b9d8ada13ad647141004c8427333cca7709e`. These results are regression
evidence; signing/deployment credentials and canonical release qualification
remain outside these jobs. Nothing was uploaded or deployed by this change.


## Staging automation R&D checkpoint — 2026-10-20

The new operator passed 22 focused checks (`npm run test:staging`, 0.133 seconds)
with inert bundle files and simulated Cloudflare responses. They cover changed
bytes/revisions, production targets, unexpected resources, dirty source, links,
asset exclusions, preservation of a nonempty catalog, redacted errors, and
interrupted deployment handling. The workflow YAML parsed and pinned artifact
Action inputs were checked against their official source.

Real local builds plus both compilation and portable-bundle Wrangler dry-runs
passed for Site, Docs, Registry and ID. The first Docs probe correctly refused an
asset binding without a Worker script; preparation now honors its complete
staging assets-only configuration. That failed output remains at
`/private/tmp/brane-staging-docs-prepare-20261020.log`. Successful local logs are
`/private/tmp/brane-staging-site-prepare-20261020.log` and
`/private/tmp/brane-staging-{docs,registry,id}-prepare-r2-20261020.log`.
These are development bundles from a dirty checkout and cannot deploy.

The private GitHub `staging` environment has explicit branch policies for
`codex/linux-application-staging` and `main`; no required-reviewer rule or cloud
credential was installed by this preparation. The owner is provisioning the
separately scoped deployment token. Hosted workflow execution and a live
credentialed deployment remain to be verified. No Worker, application download
map, production route, database or package was changed by these rehearsals.


## Application update index — R&D, 2026-10-21

The Site can now serve a bounded advisory index through its existing application
R2 bucket and `APPLICATION_DOWNLOADS` map. At this checkpoint, the implemented publisher
admitted **direct macOS downloads only**, separately for arm64/x86_64 and
stable/preview tracks. At that checkpoint, Homebrew, APT, DNF and Chocolatey offers were rejected
pending their recipe/feed integration. This is an
implementation checkpoint; no update index has been deployed or advertised.

Later checkpoints add direct Windows, Linux APT/DNF and Chocolatey preparation.
Homebrew still requires its manager integration. These
local checks do not authorize publishing an unfinished installed Update path.

The producer derives the version and compatibility digest from the exact release
lock and Web Shell compatibility record, and copies that record's support
profile. It requires a matching immutable DMG coordinate, revision, length and
hash in the selected download map. It does not authenticate Apple signatures;
the existing signed-image preparation and native installer remain responsible
for release admission and authentication. An advisory index cannot change the
native signing policy or authorize replacement by itself.

For already prepared staging images, use private copies of the release controls
and a new private output directory:

```bash
node apps/site/scripts/prepare-update-index.mjs \
  --compatibility /private/path/shell-compatibility.json \
  --lock /private/path/compatibility-lock.json \
  --map /private/path/APPLICATION_DOWNLOADS.json \
  --image /downloads/0.1.0rc1/macos-26.0/arm64/1/Branespace.dmg \
  --track preview --revision 1 \
  --workspace /private/path/new-update-index
```

The exact image coordinate must match the supplied records. To retain offers
for other supported OS ranges, also pass `--previous` with the prior index. An
existing version/revision cannot acquire changed contents through this producer.
It creates compact JSON plus LF in `index.json` and an ordinary staging
`plan.json`. Pass that plan and the current download map to
`stage-application-release.mjs` using its existing separate upload workspace.
Neither command deploys. The normal Site deployment preserves the live map;
publication remains an explicit application-download operation.

Publication validates new advisory bytes before any upload or credential use.
After uploading, it verifies every mapped object and reads back all new and
retained indexes. An index whose exact image mapping is missing cannot produce
a ready map. At request time the Worker again validates index bytes/schema and
checks each referenced image's R2 checksum and size. GET and HEAD enforce the
same availability requirement. Only the index is buffered, at most 64 KiB;
images remain streamed downloads. Failed checks return 503, absent routes 404,
and index responses are `no-store, no-transform`. No account or instance data
is involved.

Focused evidence: the new producer, validation, publication and local R2 checks
passed, including both architectures/tracks, unknown fields and owners, duplicate
keys, missing/changed image mappings, bounded reads, retention checks and refused
workspace reuse. The actual compiled Site Worker also served the index before
its holding-page gate. Its unsupported Windows index returned a plain 404. The
Node producer's output passed Core's actual `select_candidate` implementation;
that disposable result is retained at
`/private/tmp/brane-update-producer-core-k_ma6xi5/result.json`.
The existing 23 Site routing/download cases and local R2 delivery rehearsal
passed, as did Site typechecking and scoped structure checks without exclusions.
The 64 KiB bound concerns advisory JSON, not application files or user artifacts.

Distribution-record installation and selection-bound native Update remain open.
Nothing was signed, uploaded, deployed, repinned or release-qualified here.

Verification commands for this checkpoint:

- `node --experimental-strip-types --test --test-timeout=30000 apps/site/scripts/verify-application-updates.mjs apps/site/scripts/verify-application-release.mjs`:
  18 passed in the initial run; the subsequently added actual-Worker and
  pre-upload-refusal cases each passed by exact name (20 covered cases total).
- `node --test apps/site/tests/launch-mode.test.cjs`: 23 passed.
- `node --experimental-strip-types --test --test-timeout=30000 apps/site/scripts/verify-downloads.mjs`:
  the existing local R2 rehearsal passed.
- `npm run typecheck --workspace @branespace/site` and `npm run test:staging`:
  typechecking passed; all 32 staging checks passed.

The scoped structure reports for `apps/site/src/worker`, `apps/site/scripts`
and `apps/site/tests` are retained as
`/private/tmp/brane-update-index-{worker,scripts,tests}-structure-20261021.json`.

The native packaging-coordinate follow-up uses the support profile minimum OS
version in the DMG path, matching Core’s `MacOSRelease` projection; the build
host’s observed patch version is evidence, not the path label. The producer and
Worker reject a substituted observed-host label even if it falls within the
support interval. The focused cross-boundary fixture observes 26.0.1 while its
actual release coordinate is `macos-26.0`.

A second composition rehearsal uses Core's actual `release_coordinates`, this
Node producer, and Core's actual selector for both arm64 and x86_64. Both preserve
`macos-27.0` when the observed host is 27.0.1. Its inert inputs and result are at
`/private/tmp/brane-update-native-coordinate-t5mvavfk/result.json`. Nothing was
uploaded or installed. The corrected producer/publication checks passed all 20
cases, and the Site typecheck passed.


## Windows application delivery checkpoint — 2026-10-23

Private R&D source `384669ba21b89a01e77f1fc67f2ea73d73f2cf57` adds the
five-file Windows route and plan converter. Core source
`e933e75869ddf4b4834d893dbc5e2253e93192ff` adds manifest/catalog hashes to
the native verification observation. No release map, Worker, bucket object or
production setting was changed by this implementation.

The focused local run passed 67 preparation/upload/download/route checks, then
the exact reusable CI command, including the existing Linux/macOS/advisory and
Site-route checks, passed all 107 tests:

```bash
npm run test:delivery --workspace @branespace/site
```

These tests used inert files, the real S3 client against loopback, disposable
local R2 and the actual Worker handler. The Windows batch verified all five
objects before producing its map; GET/HEAD and channel isolation also passed.
The real Core renderer's 28,077-byte PowerShell script passed local preparation
against inert payload inputs. Site typechecking, PowerShell parsing and the
staging gate's refusal of a focused-only workflow also passed. Native signatures
were not exercised by these local checks. Logs:
`/private/tmp/brane-windows-site-delivery-20261023.log` and
`/private/tmp/brane-windows-site-ci-command-20261023.log`.

The new focused workflow is prepared on the private branch. Both GitHub CLI and
API dispatch returned 404 because the workflow is absent from the default branch;
its hosted run therefore remains unexecuted until branch integration registers
it. The original full-web CI remains the staging-deployment gate. These results
do not establish release qualification, public signing or Windows update-index
publication. Existing application maps remain unchanged.


The separate private Core [Windows delivery run](https://github.com/branespaceai/branespace/actions/runs/39902705338)
passed on `e933e75869ddf4b4834d893dbc5e2253e93192ff`. It exercised actual
Authenticode/catalog verification, including the observed manifest/catalog
hashes, generated PowerShell acquisition and existing native file/startup checks.
It used disposable signing identities and inert payloads, not a production
certificate or an integrated Core update. After terminal API reads timed out,
the GitHub connector confirmed every executed job step succeeded. Retained log:
`/private/tmp/brane-windows-site-native-pass-20261023.log`.


## Windows advisory-index preparation — R&D, 2026-10-23

The index producer and Worker now also accept direct Windows x86_64 releases.
An offer selects the exact `payload.json` hash and size. The producer checks its
version, architecture and compatibility digest against the release records, then
checks its archive and native installer hashes and lengths against the download
map. The manifest, catalog, archive, native installer and bootstrap must all have
immutable mappings under the same version/revision and channel. An index supplies
no signer pins, executable command or installation authority.

After the existing Windows final-byte preparation, use private copies of its
manifest and the corresponding Core release controls:

```bash
node apps/site/scripts/prepare-update-index.mjs \
  --compatibility /private/path/shell-compatibility.json \
  --lock /private/path/compatibility-lock.json \
  --map /private/path/APPLICATION_DOWNLOADS.json \
  --windows-manifest /private/path/payload.json \
  --track preview --revision 1 \
  --workspace /private/path/new-windows-update-index
```

Use `--windows-manifest` instead of the macOS `--image` argument. Preparation
creates only a fresh private `index.json` and upload plan. The existing uploader
and separate deployment flow remain responsible for object readback and
publication. At request time, GET and HEAD check the mapped checksum and length
of all five payload inputs; a missing or changed input makes the offer unavailable.
Only the index is buffered, and payloads retain streaming delivery. Windows
client/Server distinctions and OS ranges come from the existing support profile.
Chocolatey support was added in the later checkpoint below.

All 18 focused update-index checks passed, including the real compiled Worker,
local R2, both tracks and Windows host kinds, complete-payload availability,
channel separation and refusal of signer fields in advisory data. The full
115-test delivery command and Site typecheck passed. Logs:
`/private/tmp/brane-windows-update-index-tests-20261023.log` and
`/private/tmp/brane-windows-index-delivery-tests-20261023.log`.

The actual Node CLI output also passed Core's Windows selector with protected
distribution inputs produced by its Windows preparation routine. The composition
rejected the other Windows host kind and architecture and preserved the installed
signer policy. Its result is retained at
`/private/tmp/brane-windows-update-composition-g2bno_9u/result.json`.

No index, payload or Worker was uploaded or deployed. The Windows desktop's native
Update acquisition/elevation/handoff is still incomplete; this checkpoint is
preparation and focused conformance evidence, not a usable installed Update action
or release qualification. Keep Windows offers unpublished until that path passes.


Core's corresponding Windows publisher-policy change passed its
[focused native CI](https://github.com/branespaceai/branespace/actions/runs/39905917926)
at `e83ec934602cefa83f0591e03f1e0da601259e1f`: 41 discovery/desktop tests and
four package-resource tests. The protected certificate allowlist is part of the
proposal's configuration digest; changing it requires a fresh proposal, and the
downloaded index cannot supply it. This native result does not exercise the
unfinished desktop Update action or authorize publication.


## Linux advisory-index preparation — R&D, 2026-10-23

The producer now accepts Core's exact Linux repository report through
`--linux-repository`. The report must describe normally named `branespace`
packages, successful archive inspection and release-admission execution, and the
same application compatibility digest, release version, package revision and
architecture as the selected release records. Core's repository preparer now
records that digest from its already-validated application coordinates.
Preparation remains local and staging-only; a report does not authenticate bytes
or grant publication authority by itself.

```bash
node apps/site/scripts/prepare-update-index.mjs \
  --compatibility /private/path/shell-compatibility.json \
  --lock /private/path/compatibility-lock.json \
  --map /private/path/APPLICATION_DOWNLOADS.json \
  --linux-repository /private/path/repository.json \
  --track preview --revision 2 \
  --workspace /private/path/new-linux-update-index
```

Pass exactly one of `--image`, `--windows-manifest` or `--linux-repository`.
Every repository inventory entry must match the selected download map. The
Linux offer identifies the final content-addressed DEB or signed RPM, including
its exact digest and byte count. RPM signing changes package bytes; the input
unsigned-package digest is never substituted for the final inventory digest.
The native version is derived from Core's package coordinates, including the
prerelease `~` spelling and explicit packaging revision. APT and DNF can offer
the same release in one index, but neither can overwrite an existing different
offer for its own version/revision.

Linux support profiles retain their libc family/minimum and systemd minimum.
GET and HEAD validate the mapped package, public-key and catalog availability,
including the selected repository's mapped index files. DNF also requires
primary metadata. Missing or changed referenced objects make the offer
unavailable. This does not replace APT/DNF signature verification, authenticate
catalog contents, add signing trust, or prove that the manager will still select
that package when Update is requested.

The focused index checks passed, including both architectures, both managers,
stable and preview releases, the actual preparation CLI, the compiled Site
Worker, disposable local R2, and refusal of malformed fields or changed/missing
metadata. The final `npm run test:delivery --workspace @branespace/site` completed
all **131 tests** in 4.390 seconds; Site typechecking passed. The log is
`/private/tmp/brane-linux-update-index-delivery-20261023.log`. Changed source files
are below 1,000 physical lines, and their directories remain below 15 entries.

A composition check consumed the real disposable Core DEB/RPM repository
outputs, verified every inventoried file's digest and size, ran this actual
Node CLI, and fed its output to Core's actual selector with the package's
protected distribution record. Both selected the exact expected package and
refused the other manager, unsupported libc/systemd and an already-installed
equal revision. It read 8 DEB repository objects and 7 RPM objects. Result:
`/private/tmp/brane-linux-update-composition-khrqsqrs/result.json`. The native
archive/signature fixtures are real, but their application payload and release
admission are deliberately inert; this is not application release qualification.

No object, index, release map or Worker was uploaded or deployed. The Linux
desktop Update action, native manager selection recheck and complete installed
workflow remain open. Keep these offers unpublished until that integration
passes and publication is separately authorized.


### Explicit staging application-map publication — R&D, 2026-10-23

The Site deployment operator now accepts the successful upload directory
explicitly, replacing the manual map handoff with the checked sequencing above.
It reuses the original upload plan and result; it introduces no release identity,
signing authority, automatic publication, or additional remote writer. The
existing GitHub deployment workflow keeps its unchanged-map behavior. Hosted
sign/build/upload orchestration and actual publication of qualified application
artifacts remain separate work.

The new happy-path check first failed on the previous operator, then passed.
All 51 staging checks passed in 0.273 seconds, including corrupt/incomplete upload
records, private-file custody, stale live maps, disappearing objects, candidate
map drift and lost upload/activation responses. All 133 delivery checks passed
in 4.740 seconds, using the actual SDK, loopback S3, local R2 and Worker handlers.
Readback detects a missing retained object without uploading it again.
The new reader also accepted the retained real staging-upload record from
2026-10-20; its fixture objects were previously removed, so that read does not
claim they are currently available.

Wrangler 4.125.0's real `versions upload --dry-run` accepted the exact map override
with a disposable inert Worker and no cloud credential. Its result and log remain
under `/private/tmp/brane-staging-map-wrangler-6oSnhj`. Test logs are
`/private/tmp/brane-staging-publication-focused-20261023.log` and
`/private/tmp/brane-staging-publication-delivery-20261023.log`. Structure checks
passed for both affected script directories. No Worker version, map, object or
production resource was uploaded, activated or changed for these checks.


## Chocolatey hosting and advisory preparation — R&D, 2026-10-24

The Windows preparer and Worker also admit Chocolatey-owned offers. Prepare the
five-file plan above, then use the existing index command with
`--windows-owner chocolatey` alongside `--windows-manifest`. The default remains
`direct`. The selected delivery is the signed `.nupkg` digest and size, with its
exact native package version; the adjacent manifest still binds the compatibility
record, archive and installer. Direct and Chocolatey releases may coexist in one
index through `--previous`, under their distinct installation owners.

GET and HEAD refuse an advisory if the package or any of the four adjacent
payload files is absent or changed. All five download routes stream their bytes.
The package is limited to the updater's 16 MiB bound. These are recipe bytes;
the application archive has its separate existing bound.

Local checks cover both Windows host kinds and tracks, native version mapping,
owner separation, mismatched and missing inputs, immutable offers, the actual
Node CLI, compiled Worker and local R2. Native publishing observations are
exercised separately in Core's disposable Windows job. This work does not change
the deployed map or upload a release. Full publisher-signed application and
running-instance repair rehearsals, staging review and qualification remain
separate.


The native publishing-observation rehearsal passed at Core
`db31d98dac39d6decba669ecea09365400f2fdeb` in
[private Actions run 40064427758](https://github.com/branespaceai/branespace/actions/runs/40064427758).
The Windows job took 5 minutes 34 seconds, including the existing Chocolatey
installation/update/removal rehearsal. The observation check verified the signed
recipe and embedded inputs and refused changed package digest/size, another
verifier and changed configuration. It used disposable CI identities, with no
publisher signatures requested.

Web source `8b6665b7aeb955e8717ebcb2b6f7826a72d49620` consumed those actual
native observations and signed files through its preparation CLI. Its resulting
five-file plan passed the batch planner and local R2 GET/HEAD delivery, with no
standalone Chocolatey bootstrap route. All 76 focused preparation/advisory tests,
Site typecheck, three native PowerShell parses and Core repository structure
checks passed. A separate Web-producer/Core-selector check preserved owner
selection and signing policy, rejected the wrong Windows host kind, and offered
no update for an equal release.

The first observation fixture incorrectly used Microsoft's NuGet packer for a
Chocolatey nuspec. The native refusal was retained; Chocolatey's own packer
succeeded on the same retained recipe before the corrected integrated run.
This correction affects the fixture only. Evidence is retained under
`/private/tmp/brane-chocolatey-update-20261024`, including
`native-hosting-composition.json`, `native-hosting-r2-result.json` and
`index-composition-result.json`. No Worker was deployed, and no release map or payload was uploaded to
Cloudflare. The full publisher-signed application, running-instance recovery
and release qualification remain separate.


## Active-version inspection correction

On 2026-10-24, staging application-map publication uploaded version
`3fc7419c-fba3-448a-9976-77e619482791`, then stopped before activation. Its candidate
map matched the prepared five-file Windows release. Read-only reconciliation
found the existing deployment still selected `31c71173-9ec8-4b1e-b335-ed60faba7708`
at 100%, with its unchanged empty map. The script settings endpoint had already
advanced to the uploaded version's map. The earlier operator mistook that
metadata change for live publication drift.

The operator now resolves the active deployment's version and validates that
version's resources. It separately validates the uploaded candidate, checks that
the active deployment has not changed, and only then activates. This follows
Cloudflare's distinction between [versions and active deployments](https://developers.cloudflare.com/workers/versions-and-deployments/).
The focused regression reproduced the old refusal; all 55 staging checks pass
after the correction, including split/partial deployment and mismatched version
refusals. These checks neither deploy Workers nor qualify a public release.
The retained upload remains available for a separately inspected activation;
the original failure is not automatically replayed or overwritten.


The owner subsequently activated that exact retained version at 100%, without
another upload. Deployment `00755e7c-19e4-4f97-a145-8f474615f309` passed active
version, download-map and homepage readback. Its separate receipt is at
`/private/tmp/brane-staging-active-version-20261024/activation-outcome.json`;
the original uploaded-only receipt remains unchanged.

The Windows VM then fetched the exact bootstrap from the staging URL and used
it to acquire, authenticate and install the complete payload in a fresh
disposable directory. Installation took 50.777 seconds; authenticated removal
after verifying an empty consumer inventory took 6.611 seconds. The application
and pending hold were absent afterward. No instance or database was created.
Results are retained under `/private/tmp/brane-hosted-download-40096528681`.
This is a focused staging delivery rehearsal, not public release qualification.

### Active Chocolatey downloads — R&D, 2026-10-24

The owner published five additional Chocolatey download paths while preserving
all five working direct Windows paths. The corrected operator uploaded and
activated version `a37f43cb-89a3-454f-8944-19753a9681bb` at 100%, deployment
`70bba9d5-64ca-4a99-929c-c57d9d30033e`. Active-version, homepage and download-map
readback passed. The ten-path map SHA-256 is
`290b6f9ae944661001a67a096575cd7b811672ba2c99236e61d1eaea604d374a`.
The existing Site bundle from source `534f1109fe7c77a64589b90e31ef50eeee14c4ef`
was reused; no Site rebuild or production deployment was performed.

The new staging prefix is
`/downloads/windows/staging/0.1.0rc1/x86_64/2/chocolatey`. It serves
`application.zip`, `BranespaceInstaller.exe`, `payload.json`, `payload.cat`, and
`branespace.0.1.0-rc0001r0002.nupkg`. The package includes its bootstrap; there is
no separate Chocolatey bootstrap route. Native Windows verification accepted
both the publisher-signed payload and exact signed recipe before preparation.
All uploaded object hashes and sizes were read back before activation.

The recipe SHA-256 is
`3cb61cdbc2f368ef11ed3e8ca74603fe55ef7f4e19ae579d5a3bc680ed628203`;
the payload manifest SHA-256 is
`d69c011b45a002b17c227e1bb9eb900c8cd7a21da213de39be0b21ba580c098e`.
The recipe was signed once in Core's private run `40100643507`; the existing
payload catalog and native signatures were reused. Publication evidence is at
`/private/tmp/brane-choco-complete-20261024/publication-outcome.json`.
This records staging availability, not a passed complete package-manager cycle,
public Chocolatey publication, or final release qualification.


The subsequent complete Windows manager rehearsal passed against those active
paths. The installed updater acquired the exact signed revision-2 recipe and
payload, and the native transaction completed in 239.278 seconds. Ordinary-owner
readback confirmed a new running Core/Shell generation with the same scheduled
task, origin, installation and selected storage identity. Normal Chocolatey
uninstall completed in 36.985 seconds, removed the application/package/task and
preserved the private instance and database. This adds focused integrated staging
evidence; it does not publish a public Chocolatey feed or qualify a release.
Receipts are retained under `/private/tmp/brane-choco-complete-20261024`.
