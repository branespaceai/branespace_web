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

1. Sign in, open `/publish`, and create a publisher profile.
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
python3 apps/registry/scripts/contributors-admin.py status
# After the person has a braneID and a current Registry session, verify their
# subject against /api/account/session and bind that exact principal:
python3 apps/registry/scripts/contributors-admin.py bind ivans@branespace.ai --subject VERIFIED_SUBJECT
python3 apps/registry/scripts/contributors-admin.py revoke --subject VERIFIED_SUBJECT
python3 apps/registry/scripts/contributors-admin.py receipt --submission SUBMISSION_ID
```

The bind command is an explicit operator identity decision; it does not infer that
an arbitrary subject owns the invitation email. Keep pending invitations pending
until that check is done. Accounts, verified-email registration, recovery and MFA
belong to ID. Public registration is not available yet. The owner therefore has
pending reviewer configuration, not an invented account or automatic email grant.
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

This remains staging. Production deployment, self-service braneID registration,
complete native-plugin scan workers, authenticated enterprise acquisition and a
non-Cloudflare Registry runtime are separate unfinished launch work. Configurable
issuers and a private bucket alone do not establish enterprise readiness.


## Deployed staging revision (2026-10-14 local date)

Registry Worker `7d42c79f-6047-495d-a7ae-ce5985826a1b` serves this contributor
portal. Private signer version `4b04e12c-e1e1-4851-9126-6f80774fd853` has no public
route. Migration 0007 and the separate quarantine bucket are applied in staging.
The intended owner reviewer `ivans@branespace.ai` has a pending invitation;
there are no active reviewer memberships until an actual braneID is verified
and bound explicitly.

Live readback found 48 catalog plugins, acquisition available, the same pinned
TUF root, exact deployed asset/helper bytes, and 401 for anonymous contributor
access. The portal redirects to the configured staging braneID sign-in page.
No live community submission was published: the complete publication and Core
installation proof uses disposable local infrastructure, as described above.
Production was not deployed.
