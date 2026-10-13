# Security and trust model

## Trust tiers

### `trusted-native`

Code may run in the local backend process or Shell realm. This is full trust. A permission descriptor helps users and policy engines but is not a sandbox.

### `sandbox-only`

Rich frontend code runs in a constrained iframe/process and accesses branespace through a mediated bridge.

### `backend-only`

The plugin contributes backend capabilities without native frontend code.

## Registry trust

A local installation maintains registry trust roots. The official registry key may be pinned by the standard distribution. Private registry keys require explicit local approval.

## Installation boundary

Remote plugin acquisition is not admitted in the current milestone. The public
registry is browse-only, and its install-intent endpoint fails closed with
`501 plugin_acquisition_unavailable`.

A future local-kernel acquisition flow is expected to:

1. downloads discovery metadata;
2. verifies the registry key;
3. verifies the release descriptor;
4. verifies package digest;
5. checks compatibility/dependencies;
6. displays permissions and trust;
7. requires local confirmation;
8. install atomically.

## Optional identity boundary

ID owns account authentication; Registry owns publishing authority; Core owns
private-resource authority. External identities use exact issuer and subject,
never automatic email or username matching. Identity trust, Registry signing
trust and plugin approval remain separate decisions. Personal SQLite use works
offline without an ID account.

The first ID profile uses operator-provisioned accounts. Its
[runbook](../apps/id/docs/README.md) records the tested profile and remaining
qualification work. ID's own project license is undecided; this implementation
does not authorize publication or customer delivery.

## Registry prototype limitations

- keys and signatures are placeholders;
- fixture packages are not malware-scanned;
- package schema is incomplete;
- publishing authentication is disabled;
- no transparency log exists;
- no security advisory workflow exists.

These limitations are deliberately visible rather than hidden behind a false “verified” claim.
