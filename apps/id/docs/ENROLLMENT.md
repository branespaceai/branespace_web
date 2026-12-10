# Self-service enrollment and transactional mail

This is the owner-approved 2026-10-14 R&D implementation under Core ADR-004.
The staging issuer is https://branespace-id-staging.ivansivak.workers.dev.
Production enrollment is not enabled by this change.

## Create an account

Open `/sign-up`, enter a name, email and a password of at least 14 characters,
then check the dedicated `/check-email` confirmation page and follow the emailed
verification link. The page explains the next step, mentions spam/junk folders and
offers sign-in and resend links; it does not retain form fields or credentials.
Verification is required before password
sign-in; neither signup nor verification silently signs you in. `/verify-email`
requests a fresh link. `/forgot-password` requests recovery; `/reset-password`
accepts the emailed token and a confirmed new password. Better Auth owns all
credential hashing, token verification and reset consumption. Verification
expires after one hour; reset expires after 15 minutes and revokes ID sessions.
A Registry session remains independently bounded to 15 minutes.

The UI uses generic inbox messages. Unknown addresses and duplicate signup do
not disclose account existence. Mail failure does not change that response.
Tokens occur only in the intended email and the library's authentication flow,
not in application delivery receipts, logs or operator output. Reset UI removes
the query token from browser history after loading it.

## Hosted Worker configuration

Apply `migrations/d1/0002_email_enrollment.sql` explicitly. Configure
`ID_ENROLLMENT=enabled`, `MAIL_FROM=noreply@branespace.ai`, and the native `EMAIL`
Worker send-email binding. Staging restricts this binding's sender to
`noreply@branespace.ai`. The domain must be onboarded in Cloudflare Email Sending.
This uses the structured Workers API; no SMTP/REST API token is stored or needed.
Local development does not enable a remote mail binding automatically.

Leave `ID_ENROLLMENT` unset for operator-only enrollment. Invalid or incomplete
configuration fails closed. Configure `VITE_BRANESPACE_REGISTRY_ORIGIN` at build
time to offer the matching Registry link after sign-in; private builds should
use their own Registry origin. There is no identity/email provider fallback.

## Private Node configuration

Apply PostgreSQL `0002_email_enrollment.sql` with the migration owner after the
baseline. Grant the runtime DML on its two new tables; do not grant DDL. Enable
`ID_ENROLLMENT=enabled` and set the deployment's `MAIL_FROM`. Set
`ID_SMTP_CONFIG_FILE` to an owner-only regular JSON file outside source control.
Required fields are `host` and numeric `port`; optional `username` and `password`
are supplied together. `certificateAuthority` optionally carries a private PEM
CA. No secret content belongs in environment values, CLI arguments or examples.
The adapter uses implicit TLS on port 465 and mandatory STARTTLS otherwise,
with certificate and hostname validation. There is no plaintext fallback.
An internal relay can omit authentication only when its own policy permits it.
The protected configuration file is limited to 16 KiB and rejects symlinks.

The Node/Docker package includes the same mail interface and its SMTP adapter.
A real local STARTTLS test confirms acceptance and rejects an untrusted CA.
An enterprise SMTP provider and an end-to-end enterprise deployment are not
qualified by that local result.

## Limits and delivery outcomes

D1/PostgreSQL enforce atomic fixed-window mail admission: 10 requests per source
address per ten minutes, one per recipient per minute, ten per recipient per day,
and 500 per deployment per day. Source and recipient quota keys are SHA-256
fingerprints, not raw addresses. These bounds survive Worker/process recreation;
they supplement the authentication library's own endpoint throttling.
Node uses its actual socket peer; an unconfigured reverse proxy shares one quota.

`id_email_deliveries` records purpose, user ID, timestamps, state and provider
receipt. It stores no recipient, token or message body. State starts `sending`,
then becomes `accepted`, `rejected`, or `outcome_unknown`. Interrupted sends are
marked unknown during later request cleanup. No uncertain send is retried.
The user may deliberately request a new link after the quota window. Receipts
expire after 30 days. Provider acceptance is not inbox delivery; bounce/webhook
reconciliation is not implemented. Operators inspect Cloudflare Email Sending
for delivery diagnostics without exposing message content or credentials.

Registry invitations and submission notifications use their own D1 outbox and
current issuer/subject membership checks. See
[contributor notifications](../../registry/docs/CONTRIBUTORS.md).

## Focused verification

After `npm run build:id`, run from `apps/id`:

```sh
node --experimental-strip-types --test --test-timeout=60000 tests/protocol.test.ts tests/consent.test.ts tests/operator.test.ts tests/runtime-schema.test.ts tests/database-tls.test.ts
```

The enrollment scenarios use actual HTTP and compiled Worker/native D1, a
captured external mail boundary, restart-persistent quotas and receipt state,
unverified login denial, password-reset replay denial and session revocation.
SMTP uses actual STARTTLS sockets and certificate validation. The optional
PostgreSQL/Docker scenarios require their documented fixtures; skipped cases
are not evidence of native private deployment conformance. Staging mail receipts
are recorded separately from these disposable tests. No release qualification
or production rollout is implied.

## Staging R&D observations — 2026-10-14

ID version `e34f1bd4-6a07-4f13-825d-2e0280a6ed7e` and Registry version
`dc1a480e-9b93-45aa-99cb-062555003fa8` are deployed to their staging Workers.
D1 migrations ID 0002 and Registry 0008 are applied. The existing confidential
Registry client was updated explicitly to `openid email`, preserving its client
ID and secret. Both native email bindings restrict the sender to
`noreply@branespace.ai`; the shared API token supplied in chat was not used.

The owner confirmed real signup, verification email receipt, email verification,
Registry sign-in and publisher profile creation. The owner reviewer invitation
was bound to the verified issuer/subject after a current Registry login. The
updated confirmation page was inspected in the staging browser, including its
sign-in and resend links. A disposable localhost fixture serving the actual built
assets also confirmed that clicking Create account replaces the form with this
page after a successful response. That fixture stores no account or credential
and sends no email; no additional live registration was created for the UI test.
The Registry toolbar now displays `Account / Signed in`, an account icon and a
status indicator. A disposable fixture confirmed that both toolbar and account
page switch to sign-in when the session expires, without a page reload.

Focused checks in this implementation pass:

- The ID command above: 18 passed, 3 optional PostgreSQL fixture cases skipped.
- Registry identity, catalog, contributors and notification files: 14 distinct
  tests passed; notifications include concurrent scheduled-handler dispatch.
- ID and Registry typechecks/builds and staging deployment dry runs passed.
- A disposable ID Docker image built successfully; its production dependency
  import smoke test passed with networking disabled.
- The two affected identity ADR authority/spine tests passed.
- `git diff --check` passed in Core and Web; changed source stayed within the
  existing file/directory limits and contained no pasted email API token.

The refreshed ID design was deployed on 2026-10-14 at approximately 00:00 UTC
with the existing staging issuer, D1 database and native email binding. The new
header, brand artwork and light/dark/system theme controls are live. Staging
HTML, CSS, main JavaScript and theme initializer matched the exact local build;
health, enrollment, anonymous session and OIDC discovery reads returned 200.
The browser showed the new signup, sign-in and registration confirmation pages;
light/system theme switching worked without console errors. No new live account or email was
created by this design check.

Commands for this deployment check:

```sh
VITE_BRANESPACE_SITE_ORIGIN=https://branespace-site-staging.ivansivak.workers.dev \
VITE_BRANESPACE_REGISTRY_ORIGIN=https://branespace-registry-staging.ivansivak.workers.dev \
npm run build:id
# Run from apps/id; migration fixtures are relative to that directory.
node --experimental-strip-types --test --test-timeout=60000 \
  tests/protocol.test.ts tests/consent.test.ts
# Run from the repository root, first with --dry-run and then without it.
env -u CLOUDFLARE_ENV CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false \
WRANGLER_SEND_METRICS=false node node_modules/wrangler/bin/wrangler.js deploy \
  --config apps/id/infra/cloudflareWorkers/wrangler.jsonc --env staging
```

The build/typecheck, dry run, deployment and all eight selected tests passed.
An initial test invocation from the repository root could not resolve a migration
fixture; rerunning from the documented app directory passed without source edits.

The broader Core project-metadata selection exposed four failures and one error
in unchanged baseline files: ADR-133/175 section contracts and qualified
server/developer dependency bounds. These are not fixed or qualified by this
mail work. Native PostgreSQL enrollment and enterprise deployment remain unrun.
These observations are focused R&D evidence, not release qualification.

### Open staging scheduler observation

As of 2026-10-13 23:46 UTC, the Registry invitation outbox row is still `queued`.
The invitation is already bound, so a functioning dispatcher should cancel this
obsolete notice without sending it. Cloudflare reports the expected five-minute
cron, staging D1/email bindings and `scheduled` handler, but its
`workersInvocationsScheduled` history contains no Registry runs; a bounded live
tail also saw no scheduled events. Other Workers in this account have scheduled
run records. No Registry message acceptance or inbox delivery is claimed.

The configured signer likewise needs live scheduled-run confirmation. Its
disposable publication proof does not establish that Cloudflare is polling it.
Inspect Cloudflare Trigger Events/platform scheduling before relying on automatic
Registry notification or publication. Do not replay uncertain sends or publish
through an alternate signing path to work around this observation. The owner
confirmed both dashboard cron entries with no warning or disabled state. The
empty queue-consumer and inbound-email sections are unrelated to scheduled
execution and outbound mail.

At 2026-10-13 23:57 UTC, only the two staging cron registrations were removed and
recreated once, with each deletion and restoration read back successfully:

- `branespace-registry-staging`: `*/5 * * * *`, recreated
  `2026-10-13T23:57:15.915272Z`.
- `branespace-registry-signer-staging`:
  `2,7,12,17,22,27,32,37,42,47,52,57 * * * *`, recreated
  `2026-10-13T23:57:21.583338Z`.

Worker versions, signing custody, application databases and buckets were not
changed by this operation. Cloudflare documents
[up to 15 minutes of trigger propagation](https://developers.cloudflare.com/workers/configuration/cron-triggers/).
Configuration remained stable through that window and the next five-minute
cycle. At 2026-10-14 00:18:10 UTC, neither Worker had a scheduled-run record and
the obsolete invitation remained `queued`, with no receipt or timestamp change.
The nine-minute and final five-minute live tails saw four HTTP invocations and
zero scheduled events in total. The final tail covered the 00:15 Registry tick
and 00:17 signer tick. Three other Workers in the same account recorded
successful 00:15 invocations. Readback confirmed both schedules and Worker code
versions were unchanged throughout the observation.

The one-time trigger recreation did not restore execution. The available APIs
show no application invocation failure to fix; they do not expose the scheduler
assignment itself. Automatic notification and publication remain unverified and
not operationally ready. Retain the original schedules and escalate the dispatch
problem to Cloudflare instead of adding an alternate publication path.


### Cloudflare support draft (not sent)

Subject: Two saved Worker cron schedules never dispatch; other account cron jobs run

Account: `ac41b93d510977ab50ab06e6d28535ce`.

Affected Workers:

- `branespace-registry-staging`, deployed version
  `dc1a480e-9b93-45aa-99cb-062555003fa8`, cron `*/5 * * * *`.
- `branespace-registry-signer-staging`, deployed version
  `4b04e12c-e1e1-4851-9126-6f80774fd853`, cron
  `2,7,12,17,22,27,32,37,42,47,52,57 * * * *`.

Both scripts expose `fetch` and `scheduled` handlers, use the account's standard
usage model, have no custom runtime limits, and appear correctly in dashboard
Trigger Events with no warning. Their Cloudflare default environment is named
`production`; these are dedicated staging services with staging resources.

The original schedules existed from 2026-10-13 22:15/22:18 UTC. The schedules API
continually returned them, but `workersInvocationsScheduled` returned no records
for either script from 22:00 UTC onward. One controlled delete/readback/recreate
at 23:57 UTC, followed by more than 20 minutes of stable configuration, made no
difference. Latest verification: 2026-10-14 00:18:10 UTC. Other Workers in the same
account recorded successful 00:15 cron runs. Live tails also received no cron
events; the public Registry Worker served successful HTTP requests during the
observation. A pending D1 outbox row was untouched throughout.

Please investigate effective scheduler registration and dispatch for these two
Workers. The application exposes no public manual signing or mail-dispatch route.
No credential, message body or recipient details are included in this report.
