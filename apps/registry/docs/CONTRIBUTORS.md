# Contributor publishing (staging R&D)

The portal is `/publish` on the configured Registry origin. Login uses that
Registry's braneID issuer. A personal namespace is allocated to an exact
issuer/subject membership; display names and email never claim a namespace.
Enterprise issuers and subjects have independent memberships. No hosted identity
fallback is provided.

Staging stores published package and TUF objects in private R2 bucket
`branespace-registry-packages-staging`, under `registry-v1/sha256/<digest>`.
Only committed catalog/target membership makes them downloadable. Private
uploads use **separate** bucket `branespace-registry-quarantine-staging`, under
`submissions/<id>/<digest>`. D1 `branespace-registry-staging` holds memberships,
submission state, append-only history, reports, approvals and publication receipts.
Contributors keep their source in their own Git repositories.

## Submit a plugin

1. Create and verify a braneID through the configured issuer, then sign in,
   consent to email contact, open `/publish`, and create a publisher profile.
2. Put `branespace-publisher.json` in the repository root with the exact
   `registryId` and allocated `publisherId` displayed in the portal.
3. Put all plugin files in a dedicated directory, including `plugin.json` and
   full `LICENSE`. Download `/tools/package-plugin.py`. Run
   `python3 package-plugin.py --canonicalize path/to/plugin`, then commit.
4. Package the committed directory with
   `python3 package-plugin.py path/to/plugin plugin.bspkg`.
5. Submit the package, public source repository, full commit, directory, license,
   description and host compatibility. The server checks the hashes itself.
6. Inspect private validation status. A changed package is a new candidate.
   Cancel an uncommitted candidate to release its version reservation; published
   coordinates and package bytes cannot be replaced.

The first source verifier supports public GitHub repositories, regular 100644
files, and an exact directory inventory. It fetches only fixed GitHub endpoints,
rejects redirects and truncated trees, and checks Git blob hashes and a committed
publisher claim. Private/other hosts fail closed for additional validation.
Uploads are limited to canonical stored ZIP, 8 MiB, 128 ASCII file paths, ten
active submissions and twenty new submissions per publisher per day. Registry
sessions expire after 15 minutes. Metadata fields and reads have explicit bounds.

The license allowlist is AGPL-3.0-only, Apache-2.0, BSD-2-Clause, BSD-3-Clause,
ISC, MIT and MPL-2.0. Selection does not establish legal compatibility between
components. Unknown identifiers and expressions are rejected. First-party plugins
retain AGPL-3.0-only. Community releases use `branespace.registry.package.v2`;
Core must implement that profile. Earlier builds can reject V2 despite sharing
the current development version label.

## Current automatic and human paths

The automatic set is **record-title-v1 only**: exactly the existing Core domain
record contract in `/tools/record-profile.json`, exactly two package files
(`plugin.json`, `LICENSE`), no runtime entrypoint, executable artifact, capability,
migration, dependency, reference or semantic/model field, and recognized complete
MIT license text. No arbitrary JSON, skills or empty-permission manifests qualify.
The closed profile is exercised through real signed acquisition, installation,
activation and selected-database recomposition in the contributor test.

The other currently publishable path uses the same closed contract with manual
license/notice review. A separate, freshly signed-in reviewer must approve it.
Reviewers can reject or request changes on other submissions, but **cannot approve
executable/unsupported profiles yet**. Those wait in the private queue with named
blockers: full Core semantic validation, dependency/advisory analysis, isolated
host rehearsal and executable security review. General malware/static analysis
and isolated execution workers are not implemented by this slice. The existing
credential-pattern check is bounded detection, not a guarantee of no secrets.
Missing checks are never described as passed or waived by a review click.

The public intake Worker cannot read the targets key. A separate Worker,
`branespace-registry-signer-staging`, has no workers.dev or public route and polls
approved rows every five minutes. It rechecks current publisher/reviewer revisions,
policy, evidence age, exact content and approval digests, signs with the existing
TUF root's targets authority, reads back all objects, and uses the existing atomic
publication transaction. Root stays operator-held/offline. Snapshot/timestamp
renewal cannot add target membership.

A lost upload response requires **Reconcile upload**, which only reads the object.
A lost publication response retains its generation. An operator reads its receipt;
there is no automatic resend. Failed scans can be retried explicitly after five
minutes, with each attempt retained. Changed/revoked authority prevents commit.

## Reviewer configuration

`registry_reviewer_invitations` stores intended reviewer email and status.
`registry_reviewer_memberships` is the actual authority, keyed by exact issuer and
subject with a revision and active/revoked state. Email, braneID administrator
status and publisher access never grant reviewer authority.

From the web repository:

```sh
python3 apps/registry/scripts/contributors-admin.py invite ivans@branespace.ai
python3 apps/registry/scripts/contributors-admin.py send-invitation ivans@branespace.ai
python3 apps/registry/scripts/contributors-admin.py mail-status
python3 apps/registry/scripts/contributors-admin.py status
# After the person has a braneID and a current Registry session, verify their
# subject against /api/account/session and bind that exact principal:
python3 apps/registry/scripts/contributors-admin.py bind ivans@branespace.ai --subject VERIFIED_SUBJECT
python3 apps/registry/scripts/contributors-admin.py revoke --subject VERIFIED_SUBJECT
python3 apps/registry/scripts/contributors-admin.py receipt --submission SUBMISSION_ID
```

The bind command is an explicit operator identity decision; it does not infer that
an arbitrary subject owns the invitation email. It also requires a current Registry
session and fresh verified contact matching that invitation. Keep the invitation
pending until the operator confirms the exact principal. Staging ID now provides
[registration and recovery](../../id/docs/ENROLLMENT.md); MFA remains unfinished.
A sole reviewer cannot approve their own publisher's submission; assign another
reviewer before such a release, or use the separately controlled official operator
publication process for first-party releases.

## Verification and boundaries

`npm run test:contributors --workspace @branespace/registry` uses local HTTPS
braneID, real Miniflare D1/R2, disposable signing keys and a disposable Core home.
Set `BRANESPACE_CORE_ROOT` if Core is not the sibling `../branespace` checkout.
The tests cover automatic and manual publication, distinct subjects/issuers,
self-review, source mismatch, executable approval denial, modified custody, stale
reports, lost commit acknowledgement, membership revocation at commit and restart.
`test:identity`, `test:catalog` and `typecheck` cover their affected boundaries.
These are focused R&D checks, not production or release qualification.

This remains staging. Production deployment, complete native-plugin scan workers, authenticated enterprise acquisition and a
non-Cloudflare Registry runtime are separate unfinished launch work. Configurable
issuers and a private bucket alone do not establish enterprise readiness.


## Deployed staging revision (2026-10-14 local date)

Registry Worker `f0eda064-1040-4690-8cfe-f17dba593537` serves this contributor
portal. Private signer version `4b04e12c-e1e1-4851-9126-6f80774fd853` has no public
route. Migrations 0007/0008 and the separate quarantine bucket are applied in staging.
The owner reviewer `ivans@branespace.ai` completed registration, verification and
Registry sign-in. Its exact issuer/subject membership is now explicitly bound and
active (revision 1). The owner also confirmed publisher profile creation through
the live portal. Reviewer and publisher authority remain separate.

Live readback found 48 catalog plugins, acquisition available, the same pinned
TUF root, exact deployed asset/helper bytes, and 401 for anonymous contributor
access. The portal redirects to the configured staging braneID sign-in page.
No live community submission was published: the complete publication and Core
installation proof uses disposable local infrastructure, as described above.
Production was not deployed. Automatic Cloudflare cron execution remains blocked
as of the 2026-10-14 09:04 UTC read-only recheck. Both triggers were recreated once
and observed through the documented propagation window and next five-minute cycle;
neither produced
scheduled events, and the invitation outbox remained untouched. The dashboard and
API show correct schedules and handlers. See the
[enrollment runbook](../../id/docs/ENROLLMENT.md#open-staging-scheduler-observation)
for exact evidence and the prepared Cloudflare support draft. Automatic Registry
notifications and publication are not operationally ready until live dispatch is
confirmed.

### Registry UI refresh

The 2026-10-14 staging refresh updates contributor forms, submission lists,
validation evidence, review controls, notices and the signed-in account badge.
It changes presentation only. The source inputs were checked against the built
revision immediately before deployment.

From the web repository root, the following build, dry run and deployment passed:

```sh
VITE_BRANESPACE_SITE_ORIGIN=https://branespace-site-staging.ivansivak.workers.dev \
VITE_BRANESPACE_DOCS_ORIGIN=https://branespace-docs-staging.ivansivak.workers.dev \
VITE_BRANESPACE_REGISTRY_ORIGIN=https://branespace-registry-staging.ivansivak.workers.dev \
CLOUDFLARE_ENV=staging CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false \
WRANGLER_SEND_METRICS=false npm run build:registry

# Run first with --dry-run, then without it. The generated config is already
# flattened to staging: unset CLOUDFLARE_ENV and do not add --env.
env -u CLOUDFLARE_ENV CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false \
WRANGLER_SEND_METRICS=false node node_modules/wrangler/bin/wrangler.js deploy \
  --config apps/registry/dist/branespace_official_registry/wrangler.json
```

All ten focused catalog and identity tests passed from `apps/registry`:

```sh
node --experimental-strip-types --test --test-timeout=60000 \
  tests/identity.test.ts tests/catalog-query.test.ts
```

At 09:09 UTC, live HTML, CSS and JavaScript exactly matched the local build.
Health was `ok`, acquisition was available, the pinned TUF root was unchanged,
all 48 catalog entries were returned, and anonymous contributor access returned
401. Browser inspection passed for the live public portal and, using the same
build with disposable synthetic local data, the signed-in badge, expanded release
form, submission statuses and validation/review details. No real submission or
review decision was made. The broader contributor publication suite and release
qualification were not rerun for this presentation-only deployment.


## Transactional notifications

Apply migration 0008. `REGISTRY_ID_EMAIL_SCOPE=enabled` admits the consented
verified contact from the configured issuer; it is private, retained with a
30-day freshness bound, and refreshed on login without resetting opt-out.
The `/publish` dashboard lets each person disable submission/review emails.
Contact claims never grant a namespace or reviewer role.

`REGISTRY_EMAIL=enabled`, `MAIL_FROM` and an `EMAIL` binding enable delivery.
Staging sends from `noreply@branespace.ai` through Cloudflare Email Sending;
there is no API token in Worker settings. A cron run every five minutes projects
new durable submission events into `registry_email_outbox`. Old history is not
mailed when the migration is installed. Ten queued notices are claimed per run.
Delivery rechecks current state, contact freshness, opt-out and membership;
reviewers who own the publisher are excluded. Superseded notices are cancelled.
Messages contain a status and portal link, never private reports or plugin code.

`send-invitation` queues one notice for the current pending invitation. Repeating
the command does not replay a retained receipt. The email links to ID enrollment;
it is not a role-grant credential. Only the separate `bind` action assigns access.

Outbox states are queued, sending, accepted, rejected, outcome_unknown and
cancelled. Atomic claim prevents two schedulers sending one row. A crash or
uncertain provider response stays unknown and is never automatically retried.
Queued notices older than a day are cancelled; completed receipts remain 30 days.
Acceptance means the provider accepted the request, not proof of inbox delivery.
Use `mail-status` for the bounded operator receipt view and Cloudflare for actual
delivery/bounce diagnostics. No user-triggered arbitrary-recipient mail API exists.

Private issuers and senders remain explicitly configured. Node ID supports a
private TLS SMTP relay, but a non-Cloudflare Registry runtime and its mail adapter
remain unfinished; this hosted implementation does not assert enterprise parity.

## Catalog protocol repair — 2026-10-16

Core's actual read client rejected the staging catalog because the publication
writer retained underscores in 14 plugin slugs. The public grammar permits
lowercase alphanumeric segments separated by single hyphens. Publication now
normalizes those segments and refuses collisions before committing. Migration
`0009_canonical_plugin_slugs.sql` repairs only the old writer's derived slugs,
with the existing unique constraint protecting other identities; triggers reject
future noncanonical writes. Exact legacy spellings still resolve to the same
plugin and its canonical page. Plugin identity and signed release coordinates
are unchanged. The unrelated draft install-intent example and its verifier now
reflect the already implemented `local_installation_required` response.

Source `255fe93` was deployed to the staging targets only:

- Registry: `29f3bc93-5ce4-4d29-91f7-6158b5e5aa34`;
- private signer: `cb049bb4-eb7f-4e08-bf89-d2fc96c554d8`;
- D1: `311df6e2-affa-4a6c-ba1a-848b5710e182`, migration 0009 applied.

The normal staging build/dry-run/deploy procedure above was used for Registry;
the signer uses `apps/registry/workflows/release-signer.staging.jsonc`. Both
configurations retained their staging bindings, signing-root pin and routes.
The migration was applied with:

```sh
node node_modules/wrangler/bin/wrangler.js d1 migrations apply REGISTRY_DB --remote --config apps/registry/wrangler.jsonc --env staging
```

Focused verification passed:

```sh
npm run test:catalog --workspace @branespace/registry
npm run typecheck:registry
npm run verify:core-metadata --workspace @branespace/registry
npm run test:contributors --workspace @branespace/registry
```

These are 12 catalog/publication tests, four contributor/notification tests,
Registry typechecking and the complete existing metadata-contract verifier.
The new tests use disposable signing keys, actual publication handlers and SQLite
migrations; they exercise legacy links, duplicate normalized identities, occupied
slugs and collision rollback. The first test harness lacked Wrangler's migration
bookkeeping table; that fixture was corrected. The broader verifier initially
failed on stale health/install-intent expectations, which were updated to the
existing contract without relaxing parsing or signature checks.

At 04:41–04:42 UTC, the isolated Core checkout at `989a9866` successfully parsed
all 48 advertised catalog entries, refreshed the pinned TUF metadata, and verified
every advertised release descriptor and package archive: 17,387,151 package bytes
in 37.492 seconds. No plugin was installed, imported or activated. This verifies
advertised-byte availability/integrity, not every plugin's runtime compatibility.
The read-only rehearsal command was:

```sh
PYTHONPATH=/Users/ivansivak/.codex/worktrees/windows-desktop-inputs/branespace /Users/ivansivak/dev/projects/branespace/.venv/bin/python -B /private/tmp/branespace-staging-catalog-check-fixed-slugs-20261016.py
```

Private disposable report:
`/private/tmp/branespace-staging-catalog-20261016-uv_yxy3f/report.json`, SHA-256
`e7bb0a0cfd4f369b7ddfa5bc508580daa3c3f821ac43dbb7de3b0ad26dbb98b9`.
The pre-repair failure remains at
`/private/tmp/branespace-staging-catalog-20261016-6p5oitfk/report.json`.

Remote readback confirmed exactly 14 slug-only changes among 54 stored plugin
rows. All 56 release rows and 96 signed target records were identical before and
after repair. All 14 previous API links and HTML pages resolve correctly; HTML
advertises the corrected canonical URL. That check is retained in
`/private/tmp/branespace-registry-alias-check-20261016.json`. Its first harness
correctly failed when the JSON-only Core transport was used for HTML; page checks
then used ordinary bounded HTTPS. No transport restriction was changed.

Changed Worker, test, migration and script directories pass the scoped structure
checks. This is focused R&D evidence; native plugin execution, the rest of the
local plugin catalog, automatic cron delivery and release qualification were not
established by this repair. No production Worker or domain was deployed.
