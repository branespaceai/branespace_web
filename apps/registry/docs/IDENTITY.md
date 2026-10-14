# Optional registry sign-in

The registry consumes one operator-configured braneID issuer through OIDC. The
public catalog still works anonymously. Sign-in establishes a registry session;
it grants no publisher, namespace, release, Core, or device authority. Existing
publisher IDs and plugin ownership records are unchanged. The separately enabled
[contributor portal](CONTRIBUTORS.md) owns publishing permissions; legacy publisher
writes still return 501. There is no registry password database or automatic email linking.

## Configure a private rehearsal

Apply `migrations/0005_registry_identity.sql` to this registry's D1 database through
its existing explicit migration command. ID uses its own schema and credentials.
The registry requires neither ID database credentials nor Core credentials.

Both origins must be HTTPS origins without trailing slashes. Better Auth's web
client policy requires a non-loopback HTTPS callback. The normal HTTP development
registry remains anonymous unless an HTTPS deployment is explicitly configured.

Use ID's operator `create-client` command with a protected `ID_CLIENT_INPUT_FILE`:

```json
{
  "client_name": "Registry",
  "purpose": "identity",
  "contact_email": true,
  "redirect_uris": ["https://registry.example.invalid/api/account/callback"]
}
```

Supply a new `ID_CLIENT_OUTPUT_FILE`; the command creates it with mode 0600 and
writes the generated client ID and secret there. Identity is the default purpose.
It registers a confidential web client, requires PKCE, allows `openid email` with this explicit contact option, and
creates no Core resource link even when ID has a Core resource configured.
`purpose: core` is a separate explicit native-client profile.

Configure these Worker bindings through the deployment's configuration workflow:

- `REGISTRY_ORIGIN`: exact HTTPS registry origin.
- `REGISTRY_ID_ISSUER`: exact trusted HTTPS ID origin.
- `REGISTRY_ID_CLIENT_ID`: the registered client ID.
- `REGISTRY_ID_EMAIL_SCOPE=enabled`: request explicit email consent for notifications.
  Apply migration 0008 first. Omit this flag and `contact_email` for openid-only login.
- `REGISTRY_ID_CLIENT_SECRET`: a **Worker secret**, never a Wrangler `vars` entry,
  checked-in `.dev.vars`, browser value, command-line argument, or evidence file.

Use the existing secret-management mechanism to transfer the protected generated
secret into the Worker secret binding. Do not print it in terminal transcripts.
No client registration, migration, paid provisioning, or deployment happens on
ordinary registry startup. Changing the configured issuer/client invalidates old
registry sessions. Coordinate client-secret rotation with the ID operator.

## Session behavior and trust

Login uses authorization code, S256 PKCE, state and nonce. `oauth4webapi` 3.8.8
validates the protocol and ID-token signature against newly fetched issuer keys.
The qualified profile pins ES256 and exact issuer/client audience; it rejects
cross-origin discovery endpoints, redirects and responses over 128 KiB.

The initiating browser receives a five-minute host-only, Secure, HttpOnly,
SameSite=Lax cookie. D1 atomically consumes its bound pending request before code
exchange. A failed or uncertain exchange consumes the request; start a new login
instead of replaying it. Concurrent callbacks have exactly one winner.

When contact scope is enabled, Registry uses the ephemeral access token once to
fetch UserInfo over pinned-issuer HTTPS. The protocol library requires its subject
to match the signed ID token. Only a verified email claim becomes a private contact;
an absent/unverified claim expires any prior contact. This creates no membership.

The registry then discards OAuth access and ID tokens. Its independent opaque session
lasts **15 minutes**, survives Worker restart, and is stored only as a SHA-256
hash with issuer, subject, client and expiry. Its cookie is also host-only,
Secure, HttpOnly and SameSite=Lax. Each account request checks D1; the default D1
primary query path is used, without opt-in read replicas. Logout deletes the
session before clearing the cookie. A copied old cookie is then rejected.
Signing out here does not end the user's ID session. ID account recovery or
revocation is not promised to immediately revoke a registry session: the maximum
remaining registry lifetime is 15 minutes. No refresh or offline access is used.

Only `(issuer, subject)` identifies the signed-in account. Emails, usernames and
claims never grant publisher authority. No profile is published by signing in.
Private routes have no wildcard CORS and always return no-store responses;
provider errors, codes, credentials and tokens are never logged or reflected.

## Focused R&D evidence

From the complete workspace with dependencies installed:

```sh
npm run test:identity --workspace @branespace/registry
npm run typecheck:registry
npm run typecheck:id
npm run build:registry
```

The test creates disposable Node/SQLite and compiled Worker/D1 ID instances and
a compiled registry Worker with D1. It uses real local HTTPS sockets with
non-loopback DNS identities and certificate/SAN verification, routing those
identities to local test listeners. It covers both issuer runtimes, registered
confidential clients, single-use and concurrent callbacks, browser binding,
issuer/nonce/signature rejection, expired requests/sessions, outages, CSRF,
Worker restart, logout revocation and publisher-write denial. It never deploys
publicly and uses synthetic accounts. The protocol tests deliberately control
HTTP transports; they do not qualify a public DNS/TLS installation or browser UI.

Production release qualification, abuse/rate controls, operational monitoring,
publisher memberships, terms, namespace claims, release admission and account
linking remain outside this identity slice. Do not interpret an authenticated
session as permission to enable publishing.


## Enable contact scope for an existing client

Use ID's operator `enable-client-email` with the existing protected account file
and a protected `ID_CLIENT_INPUT_FILE` containing only `client_id` and the exact
`redirect_uri`. It accepts only that operator-owned active confidential web
identity client with PKCE and explicit consent. It updates only scope through
the authentication library, confirms it by readback, and preserves the client
ID and secret. It refuses a native Core client. Set Registry's email-scope flag
after this succeeds. Users explicitly consent to the added scope on their next
login. No issuer, principal or role is inferred from an email address.

The toolbar reads the existing Registry session and shows an account icon with
`Account / Signed in` while authenticated. It rechecks on route changes, window
focus and session expiry; anonymous users see `Sign in`. The indicator grants no
authority, and all contributor actions still check the server-side session.
