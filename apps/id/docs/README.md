# braneID operator guide

The public staging service and local development steps are listed in the
[braneID README](../README.md). This guide covers operating an issuer and the
R&D evidence for its Worker/D1 and Node/PostgreSQL runtimes.

ID is independently built with `npm run build:id` from the monorepo root. It
shares its Better Auth configuration, HTTP behavior and Solid UI between Workers
with native D1 and Node with PostgreSQL. Cloudflare and PostgreSQL composition
remain in their respective runtime entrypoints. Core does not read ID tables.
Normal personal Core/SQLite use requires neither this app nor an online account.

## Current behavior

Staging enables self-service email/password signup, email verification, resend
and password reset through the deployment's email transport. Other deployments
remain operator-enrolled unless explicitly enabled. See the [enrollment and
email runbook](ENROLLMENT.md) for configuration, privacy, delivery receipts and
limits. Email never links principals or grants application authority. Automatic
account linking, GitHub login, passkeys and MFA remain disabled/unimplemented.

Better Auth 1.7.7 handles password hashing, sessions, reset-token consumption,
OIDC, signing keys and protocol checks. No project authentication cryptography is
implemented. The browser UI offers sign-in, explicit scope consent, session
listing/revocation and sign-out. Operator recovery uses the library reset flow,
consumes its reset token in memory and revokes existing browser sessions. It does
not establish email ownership or revoke already issued JWT access tokens.

OIDC uses an explicitly configured HTTPS issuer origin; HTTP is accepted only for
loopback development. Discovery is at `/.well-known/openid-configuration`.
Clients are registered explicitly by an operator. Public native clients use code
plus S256 PKCE without a shared client secret. Dynamic registration and ordinary
users' client-management authority are disabled. The initial grant is
`authorization_code`; `offline_access`, refresh and machine grants are disabled.
ES256 keys are stored encrypted by Better Auth under the independently managed
ID secret. On fresh instances, Better Auth assigns each new signing key a 30-day
lifetime and rotates on the next signing request after expiry. Its JWKS endpoint
keeps the old public key available for a further 30 days, exceeding the current
10-hour ID-token and five-minute access-token lifetimes. This uses the pinned
library's [rotation options](https://better-auth.com/docs/plugins/jwt#key-rotation),
not a separate scheduler or application cryptography. Expired key rows are not
automatically deleted; JWKS publication filters them after the overlap. Signing-key
rotation neither changes the issuer/subject nor revokes account sessions or Core
permissions. Removing a key from JWKS cannot recall public keys already cached by
other applications; Core's current verifier fetches keys for every verification.

This configuration does not retroactively expire keys created by earlier R&D
versions without an expiry. The supported onboarding target is a fresh instance;
no legacy-key migration is claimed. Rotating the ID encryption secret is a
separate [closed-maintenance operation](#planned-id-encryption-secret-rotation);
changing this signing-key policy does not perform it.

ID tokens target the relying client. An optional operator-configured Core
resource issues separate RFC 9068 `at+jwt` access tokens with a 300-second TTL,
exact resource audience and `branespace:connect` scope. The client must be linked
to that resource explicitly. This scope is permission to request a Core
connection, not a Core membership, administrator role or resource grant. Core
validates issuer, audience, token type, client, scope and freshness and applies
its own authority. JWT revocation freshness is bounded by accepted expiry;
revoking an ID browser session does not make already issued JWTs disappear.

## Node/private setup

The supported first private database proof is PostgreSQL. This does not narrow
Core's replaceable adapter contract. Other ID database engines, including Oracle,
are not qualified here merely because Core may support them.

Use a dedicated ID namespace, migration credential and ordinary runtime role.
The runtime needs table DML and relevant sequence permissions, not schema CREATE
or ownership. It must never hold Core's database credential. Runtime startup
awaits the library schema check before listening and never applies migrations. Missing tables/columns or incompatible required columns refuse startup; repair requires an explicit operator migration and restart. `/health` is liveness,
not a dependency-readiness guarantee.

Apply `migrations/postgres/0001_identity.sql` once to a blank, independently owned
ID namespace with the migration credential. The baseline is transactional and
records `0001_identity` in `id_schema_migrations`. Configure the connection's
search path to that namespace. Do not apply it to a populated namespace. Future
upgrades require reviewed migrations and maintenance exclusion, not running a
schema generator against production automatically.

Supply `ID_ISSUER`, `ID_SECRET_FILE`, and `ID_DATABASE_URL_FILE`. The latter two
point to protected files; never put their contents in ordinary settings, shell
arguments, logs or committed examples. Use a durable random ID secret of at least
32 characters. Keep it separate from Core's vault. PostgreSQL uses certificate and hostname verification by default.
`ID_DATABASE_CA_FILE` may reference a nonempty PEM CA bundle for a private CA;
otherwise the runtime uses its normal trusted roots. TLS cannot be weakened by
URL options or ambient `PGSSLMODE`: the URL may specify only `sslmode=verify-full`,
which is removed before pg parses the URL so it cannot replace explicit TLS
policy. Other TLS switches, certificate paths, host overrides and duplicate
query parameters are rejected. The supported URL query options are `sslmode`,
`options` (for the namespace search path), and `application_name`.

For deliberate local development only, set
`ID_DATABASE_TRANSPORT=loopback-development` and use literal `127.0.0.1` or
`[::1]` in the protected database URL. DNS names, LAN addresses, TLS options and
custom CAs are rejected in that plaintext profile. There is no remote insecure
mode or test bypass in production configuration. `ID_CORE_RESOURCE` optionally identifies one Core resource to register
for the client provisioning command. Set this consistently on operator/runtime.

From the workspace root:

```sh
npm run build:id
npm run operator --workspace @branespace/id -- create-account
npm run operator --workspace @branespace/id -- create-client
npm run start --workspace @branespace/id
```

Operator input files must be absolute, regular files owned by the invoking user,
with no group/other permission bits; symlinks and inputs over 16 KiB are rejected.
`create-account` reads `ID_ACCOUNT_INPUT_FILE`, a protected JSON object with
`name`, `email`, `password`. `create-client` reads `ID_CLIENT_INPUT_FILE` with
`client_name`, exact `redirect_uris`, and optional `purpose` (`identity` or
`core`). Identity is the default: a confidential web client with only `openid`,
no Core scope and no resource link. Explicit `core` registers a native public
PKCE client with the configured Core resource. It authenticates the existing
account supplied through `ID_ACCOUNT_INPUT_FILE` and requires a new
`ID_CLIENT_OUTPUT_FILE`; generated client credentials are written there with
mode 0600 and never printed. The empty file and its parent directory are synced
before creating a client. Generated credentials are retained immediately with
`provisioning: "creation_confirmed"` before resource linking or sign-out. This
immutable record confirms creation only; a successful CLI receipt and zero exit
status confirm the remaining provisioning steps. A failed or absent receipt
leaves those later steps uncertain. Inspect that client instead of creating
another one; the credential file is never rewritten to report completion. Native callbacks require exact loopback IP syntax;
web callbacks require non-loopback HTTPS. No registration endpoint is opened.
Protect and transfer the output through the deployment secret workflow. If
creation fails after starting, inspect the output and operator state before any
retry; a remote outcome is not inferred from a missing local success message.

For authorized account recovery, `recover-account` reads `email` and
`newPassword` from `ID_ACCOUNT_INPUT_FILE`, invokes Better Auth's reset path and
revokes browser sessions. The process has no HTTP listener. Its authority is
possession of the separately provisioned operator database credential, not a
role inferred from an untrusted token. Remove temporary account-input files
through the deployment's secret-management workflow after use.

`operator schema` prints the library's proposed schema SQL for inspection; it
does not execute it. The checked baseline can be reproduced with
`scripts/generate-schema.ts postgres` against an empty ID namespace selected by
`ID_DATABASE_URL_FILE`. D1 generation uses `scripts/generate-schema.ts d1` and a
throwaway Node SQLite database. No current database is migrated by generation.

For frontend development, run the configured Node process on port 5182 and
`npm run dev:id` on 5181. Configure `ID_ISSUER` as the browser-facing 5181 origin;
Vite proxies auth/discovery to the Node process. Production serves built assets
locally without a CDN, challenge service or telemetry dependency.

## Planned ID encryption-secret rotation

The single `ID_SECRET_FILE` (Node and D1 operator) or encrypted `ID_SECRET` Worker
binding accepts either a random 32–512-character secret or this protected JSON
format. The entire value is secret material, not ordinary configuration. A plain
secret uses key version 0. Versioned input has one to eight distinct keys, with
non-negative integer versions; the first key encrypts new values and subsequent
keys permit decryption only. Never reuse a version for a different key.

```json
{
  "format": "braneid-keys-v1",
  "keys": [
    { "version": 1, "value": "<new independently generated secret>" },
    { "version": 0, "value": "<previous deployment secret>" }
  ],
  "legacy": "<previous secret for bare-hex library ciphertext, when present>"
}
```

Those values are placeholders. Supply real values through the deployment's
protected secret workflow. `legacy` is only a decryption fallback for older
unenveloped library ciphertext; omit it after successful rewrapping and old-key
retirement. Explicit ID configuration overrides ambient `BETTER_AUTH_*` key
selection. It does not read a second implicit host key set.

Finish any active restoration procedure before rotating keys; do not combine
rotation with its client-repair window. Then:

1. Set service maintenance to `closed`, restart every Node process or activate
   the Worker binding, drain old requests and exclude all other writers/operators.
   As for restoration, an operator environment flag alone does not prove this.
2. Durably provision the overlap key set, including the new current key and every
   key needed to decrypt existing signing records, to all service and operator
   configurations. Keep admission closed throughout the operation.
3. Run the relevant command below with `ID_MAINTENANCE=closed`. It uses the existing
   independently supplied operator database authority, without an account input.
   The command checks the supported credential/public-subject profile, decrypts
   all existing signing keys before any mutation, and re-encrypts through the
   pinned library. It changes only encrypted private-key bytes, retaining key IDs,
   public keys, expiry, issuer, accounts and clients. It verifies the actual stored
   result using only the new current key before confirming completion.
4. If any step fails, retain the overlap keys and keep maintenance closed. Inspect
   and resolve the failure, then explicitly rerun the same command/configuration.
   A partial native write may have left keys encrypted under both versions. Reads
   remain possible with overlap, and already rewrapped keys are not changed again.
5. After `encryptionKeysRewrapped: true`, remove the previous keys and `legacy`
   from the live secret input. Keep the current key's version/value unchanged.
   Restart/redeploy every service with the same current-only configuration,
   deliberately reopen maintenance, and verify a fresh OIDC login at a relying app.
   A health response alone does not prove signing-key decryptability.

```sh
ID_MAINTENANCE=closed npm run operator --workspace @branespace/id -- rewrap-keys
ID_MAINTENANCE=closed npm run operator:d1 --workspace @branespace/id -- rewrap-keys
```

This profile covers operator-provisioned password accounts, public subjects, and
`none`/`client_secret_post` clients. The pinned configuration stores confidential
client secrets and opaque OAuth tokens as hashes, not under the encryption key.
External-provider account tokens, pairwise subjects and other client methods
are refused: their identity/credential semantics need a separate policy. The
operator bounds the profile to 10,000 accounts/clients and 1,000 signing keys.
It introduces no database-independent transaction emulation or global exclusion
service. Native interruption/resume is tested separately on PostgreSQL and D1.

Changing the current key invalidates ID browser-cookie signatures and signed
login continuations, requiring fresh sign-in. It does not delete account/session
records or rotate client secrets, and a previously issued one-time authorization
code can still succeed within its normal 60-second lifetime. Existing JWTs retain
the same signing keys and expiry, and relying applications own their sessions.
This is planned encryption-key rotation, not an emergency revocation procedure.
It neither renews Core membership/permissions nor resumes queued work. Restoring
old database state still requires the separate reconciliation procedure; changing
any resolved key configuration invalidates an existing restoration journal.

## Recognized ID restoration

This first recovery profile restores the same issuer/deployment and selected ID
namespace. It does not clone an issuer, restore Core, migrate an old schema,
rotate the encryption secret, or recover a lost current database without retained
current-state evidence. PostgreSQL and native local D1 have disposable recovery
evidence; remote Cloudflare backup/replacement has not been rehearsed.

**Operator/platform exclusion is a prerequisite.** Set `ID_MAINTENANCE=closed`
in the service configuration outside ID's database and restart every Node
process, or activate that Worker binding through the platform. All requests then
return 503, including discovery and sign-in. Any present value closes service
admission; remove the setting only for deliberate reopening. Drain old requests
and exclude other operators/writers before capturing evidence. The CLI setting
alone does not close a separately running service, prove global writer exclusion,
or establish that a captured database is the latest state.

Use independently owned protected files outside every backup/restore set. The
recovery journal contains private IDs and salted credential/registration
fingerprints, not passwords, password hashes, client secrets, or reusable tokens.
Treat it as sensitive operational authority; never log it or put it in test or
release evidence. Keep one authoritative journal for the recovery, not competing
copies or a restored earlier journal. Its timestamp is descriptive, not proof of
freshness. The invoking OS user must own its 0600 file and protect the parent
directory. The operator needs exclusive access to that location.

1. While the current database is still available under closed maintenance, set
   `ID_MAINTENANCE=closed` on the operator and provide `ID_RECOVERY_INPUT_FILE`,
   containing `{ "recoveryId": "<new UUID v4>" }`, and an unused absolute
   `ID_RECOVERY_EVIDENCE_FILE` path. Run `operator recovery-capture` (PostgreSQL)
   or `operator:d1 recovery-capture` (D1). Use the workspace commands shown below.
   Capture reads current state and writes a new protected journal; it never
   overwrites one. Do not capture from the restored database.
2. Keep admission and other writers closed. Use the deployment's native restore
   tooling to replace only ID's selected namespace with the intended consistent
   backup. Keep the exact issuer, ID encryption secret, database target and Core
   resource configuration. PostgreSQL namespace restoration must exclude Core
   and other schemas. D1 replacement concerns ID's separate database. A schema
   mismatch needs an explicit reviewed repair before reconciliation.
3. Replace the protected input with
   `{ "recoveryId": "<same UUID>", "reapproveClientIds": ["<approved client ID>"] }`.
   Review the exact clients and purposes; an empty list keeps all clients closed.
   Run `recovery-reconcile`. A selected client whose current registration,
   credential, linked resource policy or revocation state does not match is
   refused before reconciliation starts. Omitted clients stay disabled.
4. Inspect the protected journal. `reconciled` includes counts of preserved/closed
   passwords and initially approved/closed clients. Only unchanged passwords whose
   stable account binding matches independent current evidence survive. Changed,
   deleted or rebound accounts lose their restored password. The normal
   `recover-account` command can set a fresh password after explicit operator
   approval, retaining the same account ID. A new pre-restore password is not
   reconstructed from its fingerprint.
5. While maintenance remains continuously closed, explicitly repair any supported
   conflicting clients that should reopen. Supply the protected owner credentials
   in `ID_ACCOUNT_INPUT_FILE` (`email`, `password`), a protected
   `ID_CLIENT_INPUT_FILE` containing `client_id`, `client_name`, `redirect_uris`
   and `purpose` (`identity` or `core`), and a new `ID_CLIENT_OUTPUT_FILE` path.
   Set the recovery input to `{ "recoveryId": "<same UUID>" }` and run
   `recovery-repair-client`. This preserves the client ID and requires the same
   owner, authentication method and application type in restored and independent
   current evidence. A currently revoked, missing or unsupported client cannot
   reopen. Owner sign-in proves the existing owner; the command cannot reassign it.
   The explicit new registration uses the supported narrow client profile.
   Confidential clients receive a new secret; public native clients retain PKCE
   without a secret. Core client repair also requires an already approved active
   Core resource and cannot change or reopen shared resource policy.
6. Transfer the new confidential secret from its protected output to the relying
   application's secret store. The output's `repair_prepared` marker proves
   credential custody, not activation. Review the client and recovery journal.
   Run `recovery-finish` with the same recovery ID. It verifies every approved or
   repaired registration against actual active state, refuses any unapproved
   active client, retires temporary operator sessions/one-time attempts, and marks
   the journal `complete`. This consumes the repair window. Run this step even
   when no client repair was needed.
7. After inspecting the completed journal and intended account/client dispositions,
   remove the service maintenance setting and restart/redeploy explicitly. Confirm
   OIDC sign-in and the relying application's independent authorization. No recovery
   command reopens ingress or renews a Core membership, permission or queue Resume arm.

From the workspace root, each command is a separate deliberate action:

```sh
npm run operator --workspace @branespace/id -- recovery-capture
npm run operator --workspace @branespace/id -- recovery-reconcile
# Optional, once for each explicitly repaired client:
npm run operator --workspace @branespace/id -- recovery-repair-client
npm run operator --workspace @branespace/id -- recovery-finish
# D1 uses the same policy with its explicit protected ID_D1_TARGET_FILE:
npm run operator:d1 --workspace @branespace/id -- recovery-capture
npm run operator:d1 --workspace @branespace/id -- recovery-reconcile
npm run operator:d1 --workspace @branespace/id -- recovery-repair-client
npm run operator:d1 --workspace @branespace/id -- recovery-finish
```

Recovery retires restored sessions, one-time codes/reset credentials, OAuth token
rows, consent and signing keys. Better Auth creates fresh encrypted signing keys
on renewed issuance. Cached public keys and self-contained tokens in relying
applications cannot be recalled this way; their declared expiry/freshness rules
still apply. Other applications' sessions and private data are independently
owned. Restored account/client identifiers remain stable, including closed ones.

A journal is marked `reconciling` durably before database mutation. If an action
fails, leave maintenance closed and inspect its journal and actual database state.
Once the underlying failure is resolved, explicitly rerun `recovery-reconcile`
with the same journal, target and client approval. It idempotently retires the
remaining restored state; it does not repeat database replacement. Reconciliation
leaves the journal `reconciled`; only final verification marks it `complete`.
Client repair durably retains a fresh secret and its journal fingerprint before
activation. If activation fails, the client stays disabled and completion refuses
it; resolve the cause and deliberately retry with a new output path. If activation
succeeds but its final acknowledgement is unavailable, inspect the prepared output
and journal, resolve the cause and run `recovery-finish`: its fresh state check
settles activation without another rotation. The library may report successful
sign-out while database session deletion failed; final completion requires actual
session retirement and refuses if it fails. Already active clients refuse repair.
One-time attempts are cleared during this continuously closed restore window,
not during ordinary live client management. A completed journal rejects reuse. An uncertain completion requires inspection, not a new
capture or a new recovery identity. A crash may leave `<journal>.lock`; after
proving that exact operator and any D1 helper processes have stopped, inspect the
journal before removing only its lock. Missing, unreadable or damaged evidence
keeps recovery closed; reconstructing it from the restored database is forbidden.

This bounded profile admits only the current credential login method and the
registered `none`/`client_secret_post` client methods. Other client methods stay
closed: their separate replay state needs its own recovery policy. It permits at most
10,000 rows in each reconciled model and 100 explicitly reapproved clients per
recovery. Exceeding a bound refuses the operation. The protected journal is
limited to 8 MiB; account/approval inputs retain the existing 16 KiB bound. No
parallel writer or automatic failover/rollback detector is introduced.

## Docker

Build from the monorepo root:

```sh
docker build -f apps/id/infra/docker/Dockerfile -t branespace-id:development .
```

The Docker ignore file permits only needed workspace source/metadata. The final
image installs the production dependency closure and runs as the unprivileged
`node` user. It includes compiled server/operator programs and baseline SQL.
Mount the secret files read-only with permissions readable by that user. Supply
`ID_ISSUER`, `ID_SECRET_FILE`, `ID_DATABASE_URL_FILE`, and optionally
`ID_CORE_RESOURCE`. For a private database CA, mount its PEM bundle and supply
`ID_DATABASE_CA_FILE` as well. The image listens on container port 5182; terminate TLS at an
explicitly managed ingress. Operator invocation is
`node apps/id/dist/node/operator.mjs <command>` with the operator credential.

The tested base is `node:24.16.0-bookworm-slim`, image digest
`sha256:2c87ef9bd3c6a3bd4b472b4bec2ce9d16354b0c574f736c476489d09f560a203`.
The Dockerfile tag is not a frozen release coordinate. OS inventory, image
qualification and distribution licensing remain release work.

## Workers/D1

The deployment file is `infra/cloudflareWorkers/wrangler.jsonc`; configure the
actual D1 database identifier and issuer through the deployment's managed
configuration. Supply `ID_SECRET` using a Worker secret binding. Do not commit a
secret or reuse the private installation's signing secret. Apply the checked D1
baseline through Wrangler's explicit D1 migration command and its own migration
ledger before serving requests. Example local-only application from `apps/id`:

```sh
npx wrangler d1 migrations apply ID_DB --local --config infra/cloudflareWorkers/wrangler.jsonc --persist-to /absolute/id-local-state
```

The deployment and operator use compatibility date `2026-08-05`, matching the
pinned workerd proof. The previously configured future date was not supported by
that binary. No package versions were changed to align this setting.

The D1 operator is a separate Node-hosted maintenance command. It reuses the same
Better Auth account, client-purpose and recovery actions as the PostgreSQL
operator. It has no public administration endpoint. Account creation/recovery uses
the library API; deployment restoration uses the same library database adapter
for the separately authorized reconciliation described below. Install this workspace's pinned development dependencies to use
the tool; Wrangler and Miniflare are tooling, not the private Node server's
production dependencies. The D1 process owner currently supports POSIX hosts.

Set `ID_D1_TARGET_FILE` to a protected JSON file. For local D1:

```json
{
  "mode": "local",
  "issuer": "http://127.0.0.1:5181",
  "database_id": "11111111-1111-1111-1111-111111111111",
  "persistence_path": "/absolute/id-local-state/v3",
  "secret_file": "/absolute/private/id-secret"
}
```

Use the exact database ID configured for the Worker. Wrangler's `--persist-to`
adds `v3`; the operator's `persistence_path` names that resulting directory
directly. Apply migrations explicitly before account operations. No operator
command initializes or migrates storage. The local profile never starts a remote
proxy; it disables Cloudflare metadata fetching and ignores ambient platform
credentials, dotenv files and unrelated bindings.

Supply the same protected account/client input and client-output files described
above, then run from the workspace root:

```sh
npm run operator:d1 --workspace @branespace/id -- create-account
npm run operator:d1 --workspace @branespace/id -- create-client
npm run operator:d1 --workspace @branespace/id -- recover-account
```

Each command is a separate deliberate action. Account recovery requires an input
with `email` and `newPassword`. It leaves email unverified and revokes browser
sessions; issued JWTs retain their bounded expiry. Client output is reserved
exclusively with mode 0600 before client creation; never reuse its path to retry
an uncertain operation.

For a remotely hosted D1 target, replace `mode` with `remote`, remove
`persistence_path`, and supply `account_id` plus `api_token_file` (an absolute
protected file). Remote issuers require HTTPS. The independently managed
`secret_file` must contain the deployment's ID secret; optional `core_resource`
must agree with the Worker. The explicit Cloudflare account credential is passed
in memory to Wrangler's documented
[`startRemoteProxySession`](https://developers.cloudflare.com/workers/local-development/#startremoteproxysession)
API. D1 is a supported
[remote binding](https://developers.cloudflare.com/workers/local-development/bindings-per-env/).
The operator selects exactly one D1 binding and never falls back to local storage.
Remote proxy setup uses platform authority and may incur Cloudflare costs. The
exact account permissions, remote proxy behavior and public DNS/TLS deployment
have **not** been exercised by this R&D proof; no remote invocation or deployment
was performed. This is an implemented remote composition, not remote qualification.

An owned child bounds startup, mutation and disposal to 60 seconds, followed by
up to three seconds of local termination grace. Its inherited environment has
only paths and fixed tooling settings, and its output crosses a closed private
IPC channel. No password, API token, ID secret or generated client secret is
printed. A failed, cancelled or expired command may already have changed remote
state. Local process settlement does not prove remote mutation rollback or
remote proxy cleanup, especially if startup failed before returning a handle.
Inspect the target and output custody before another deliberate action; there is
no automatic retry.

The operator-provisioned account lifecycle is now exercised through separate
CLI processes against compiled Worker/native local D1, including the checked
Wrangler migration path. Self-service enrollment and email now have a separate explicit profile in
[ENROLLMENT.md](ENROLLMENT.md). MFA and production operator qualification remain
outside this bounded operator profile. ID's license decision is still required before publication/delivery,
not before local R&D.

## Verification and limits

`npm run test:id` rebuilds the source and runs focused tests. Set
`ID_TEST_DATABASE_URL_FILE` to a protected disposable numeric-loopback
PostgreSQL URL file to include that explicit plaintext development profile; otherwise it is explicitly skipped. Tests create unique
namespaces, apply the checked baseline, verify HTTP sign-in, state/nonce/PKCE,
code replay, issuer/audience separation, disabled registration/refresh, durable
session/key restart, individual session revocation, concurrent single-use
operator reset and old-credential rejection. D1 uses the compiled Worker and
native D1 API in local workerd. Node SQLite is a fast protocol fixture, not a
qualified private SQLite deployment.

The actual TLS check is `ID_TEST_DOCKER_TLS=1 npm run test:id`. It owns a fresh
disposable PostgreSQL container and one-day test CA/server certificate (using
OpenSSL), verifies encrypted connections and rejects an unrelated CA and a
hostname mismatch. It never reconfigures an existing PostgreSQL service.

The Docker proof is `npm run test:docker --workspace @branespace/id` with an image
built as `branespace-id-rd:local` (or `ID_TEST_IMAGE`). It creates its own disposable
TLS-enabled PostgreSQL container and temporary CA, attaches ID to an internal
Docker network, and mounts the public CA bundle into the real production ID
runtime. The certificate identifies the `database` network alias. Outbound
internet is blocked; the same verified-TLS policy remains enabled. The proof
checks real HTTP through a separate Node client process on container loopback,
local assets, restart, operator recovery and a runtime role denied schema CREATE.
It removes its container, network, schema, role and test certificates afterward.
Production sign-in throttling stays enabled; recovery testing waits out its
window where needed. An ordinary published-port HTTP proof also passed earlier;
it did not establish database TLS and is superseded by this stronger proof.

For the real Core Python relying-client integration, run
`npm run test:fixture --workspace @branespace/id` with `ID_FIXTURE_INFO_FILE`
pointing to a disposable protected file. It serves a local synthetic issuer and
writes mode-0600 fixture information; it never prints credentials or tokens.
The companion Core test consumes `BRANESPACE_ID_FIXTURE`. Stop the fixture with
SIGTERM; its protected file is removed. The fixture is test-only.

The 2026-10-05 R&D run passed all 11 focused tests with both optional database
profiles enabled. The Docker proof also passed with verified database TLS and
internet blocked. Bad-CA and hostname-mismatch cases failed closed on actual
PostgreSQL connections; these were not mocked TLS results.

The D1 operator addition passed eight focused cases across its final targeted
runs: the real CLI and compiled-Worker account/client/recovery workflow; exact
target and protected-file checks (including FIFO rejection); startup and live
child/descendant deadline settlement; generated-credential custody after
resource/link/sign-out failure; closed disposal errors; and a separate Node
operator regression against verified-TLS PostgreSQL. The existing seven OIDC
and consent cases also passed. These are local R&D results, not remote platform
qualification. The latter uses protected
`ID_TEST_OPERATOR_DATABASE_URL_FILE` and `ID_TEST_OPERATOR_DATABASE_CA_FILE`
fixture inputs and is explicitly skipped when they are absent. It creates and
removes its own namespace; it never reconfigures the supplied database service.

Signing-key rotation was exercised on 2026-10-12 using the compiled Worker/native
D1 path and Node with TLS PostgreSQL, plus a fast Node/SQLite protocol fixture.
`ID_TEST_DOCKER_TLS=1 node --experimental-strip-types --test --test-timeout=30000
tests/signing-keys.test.ts` from `apps/id` runs the three cases after building ID.
Each provisions its account/client through the operator implementation, issues
OIDC/API tokens, expires a key in disposable fixture storage, and checks normal
and concurrent exchanges, verification overlap, stable subject, encrypted stored
keys, restart persistence and post-grace JWKS removal. The timestamp changes
exercise the real library paths without claiming that thirty days elapsed.
All three cases passed. The protocol, consent and operator regressions supplied
15 additional distinct passes, including the separately enabled PostgreSQL
operator case. Core supplied 25 passing OIDC, deadline and actual-ID HTTPS checks;
its retired-key test uses a protocol fixture, while its three-user integration
uses the actual ID source. These are distinct evidence boundaries.

The recognized-restore procedure has four focused native recovery cases across
compiled Node/TLS PostgreSQL and compiled Worker/local D1. Both runtimes exercise
password reconciliation, rejected current-owner/method changes, explicit client
repair, actual activation/session-deletion faults and final-state verification.
Confidential repair rejects old secrets; public native repair completes PKCE and
Core-resource issuance without a shared secret. Fifteen existing protocol,
consent and operator checks also pass, including the separately enabled Node
operator fixture. From `apps/id`, after building, run
`ID_TEST_DOCKER_TLS=1 node --experimental-strip-types --test --test-timeout=90000
tests/recovery.test.ts`. This uses disposable local services; it does not contact
or qualify the remote Cloudflare deployment. Completed recovery never restores
Core membership or automatically resumes queued work.

The encryption-secret rotation addition has six focused key checks and 19 existing
restore/protocol/consent/operator checks passing. Both native runtimes exercise
real partial key-write failure, explicit resume, current-only retirement, stable
signing/account/client identity, and public/confidential OIDC sign-in. An initial
PostgreSQL test treated JWKS array order as identity; the final check compares the
actual public-key set. Run `ID_TEST_DOCKER_TLS=1 node --experimental-strip-types
--test --test-timeout=90000 tests/signing-keys.test.ts` after building ID.

The historical local checks below do not qualify remote Cloudflare, real email,
the production issuer, Oracle/MySQL/SQL Server,
MFA, remote backup replacement, production upgrade,
complete SBOM, or
release-qualification claim follows from these checks. The refresh-token family
race in the selected provider remains outside the supported no-refresh profile.

## Structure and ownership

The app root intentionally follows the repository's npm/Vite convention of
package/config files alongside cohesive source, scripts, tests, migrations,
infra and docs directories. Source leaves contain files only; source files stay
below 1,000 lines. No unrelated application source was reorganized. ID remains a
private workspace pending an explicit project-license decision before delivery.
`dependency-inventory.json` and `THIRD_PARTY_NOTICES.md` record the installed
production npm closure and missing notice evidence; they are not legal clearance.
`operator-tooling-inventory.json` separately records the installed D1 tooling
closure, including optional native components. Tool redistribution, bundled
vendor notices and platform-specific binaries require their own review.
