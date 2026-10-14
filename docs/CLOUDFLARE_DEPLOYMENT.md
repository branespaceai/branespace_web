# Cloudflare deployment

The current hosted setup is an **R&D staging environment** on `workers.dev`.
It is not an official distribution, a package trust root, a release-qualified
service, or a launch of public `id.branespace.ai`.

## Isolated staging targets

All four `env.staging` configurations select account
`ac41b93d510977ab50ab06e6d28535ce`, enable `workers_dev`, disable preview URLs,
and have an empty `routes` array. No custom domain or DNS change is needed.

| App | Staging URL | Owned resource |
| --- | --- | --- |
| Site | https://branespace-site-staging.ivansivak.workers.dev | Static assets and presentation Worker |
| Docs | https://branespace-docs-staging.ivansivak.workers.dev | Static assets |
| Registry | https://branespace-registry-staging.ivansivak.workers.dev | D1 `branespace-registry-staging`, R2 `branespace-registry-packages-staging` |
| ID | https://branespace-id-staging.ivansivak.workers.dev | D1 `branespace-id-staging` |

The staging Registry D1 ID is `311df6e2-affa-4a6c-ba1a-848b5710e182`.
The staging ID D1 ID is `5190f168-1726-4818-b819-b2e1521315ce`.
These databases and the bucket are independent of production and local
Wrangler state. The R2 bucket has no public bucket access configured.

Top-level configurations remain separate production targets: `branespace-site`,
`branespace-docs`, `branespace-official-registry`, and the planned ID target.
A default deployment command without the staging selection can target those
names. Do not use root `deploy:*` scripts for the staging procedure below.
Deployment to any `*.branespace.ai` domain needs a separate launch decision.

## CI and authority

The three legacy deployment workflows are inert manual entries with disabled
jobs. Source pushes do not deploy, migrate databases, or publish packages.
`ci.yml` defines credentialless typecheck, build and disposable regression
checks; GitHub Actions is disabled for the initial private repository upload.
Enabling regression CI later does not authorize deployment or qualification.

Keep Registry and ID database, client, migration and signing authority separate.
Site/Docs need no database or identity secrets. Core consumes OIDC metadata and
must not receive ID database credentials. No production secrets are copied to
staging. Staging operator files must stay outside the repository and build
outputs, in an owner-only directory with owner-only files (0700/0600 on POSIX).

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

Once the inspected build, resources and identity configuration agree:

```bash
node node_modules/wrangler/bin/wrangler.js deploy --config apps/id/infra/cloudflareWorkers/wrangler.jsonc --env staging
node node_modules/wrangler/bin/wrangler.js deploy --config apps/site/wrangler.jsonc --env staging
node node_modules/wrangler/bin/wrangler.js deploy --config apps/docs/wrangler.jsonc --env staging
env -u CLOUDFLARE_ENV node node_modules/wrangler/bin/wrangler.js deploy --config apps/registry/dist/branespace_official_registry/wrangler.json
```

Staging Site has `SITE_MODE=live`; the top-level production default remains
`coming-soon`. The Site Worker handles `/api`, `/oauth`, and `/.well-known`
before its presentation gate. It serves public client metadata and does not
proxy Registry or Core. Site pages recheck presentation mode; normal assets use
Cloudflare asset caching.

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
