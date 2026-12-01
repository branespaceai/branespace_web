# Security and trust model

## Trust tiers

### `trusted-native`

Code may run in the local backend process or Shell realm. This is full trust. A permission descriptor helps users and policy engines but is not a sandbox.

### `sandbox-only`

Rich frontend code runs in a constrained iframe/process and accesses branespace through a mediated bridge.

### `backend-only`

The plugin contributes backend capabilities without native frontend code.

## Registry trust

A local installation maintains registry trust roots. When adding a source, review its identity and confirm its signing-root fingerprint. Browsing a catalog grants no permission to install or activate its plugins.

## Installation boundary

The Registry serves signed release metadata and packages. After the user selects a release in their local instance, Core verifies the metadata, freshness, compatibility and package contents. Newly installed plugins remain disabled until enabled. A public web page cannot install code on the user's computer. [Registry installation guide](https://registry.branespace.ai/get-started) · [Publication protocol](../apps/registry/docs/PUBLICATION.md)

Desktop installers use a separate publisher and the native operating system's verification. Get Started shows the downloads available for each system. [Install Branespace](https://branespace.ai/get-started)

## Optional identity boundary

ID owns account authentication; Registry owns publishing authority; Core owns
private-resource authority. External identities use exact issuer and subject,
never automatic email or username matching. Identity trust, Registry signing
trust and plugin approval remain separate decisions. Personal SQLite use works
offline without an ID account.

Public account enrollment depends on the issuer's configuration. ID has separate distribution licensing and qualification requirements. [braneID operations](../apps/id/docs/README.md)

## Development fixtures

The local development catalog can contain unsigned examples. Its fixtures and placeholder signatures have no production signing authority. Verifying a production signature establishes package identity and integrity. Review a plugin's permissions and code before enabling it. [Contributor requirements](../apps/registry/docs/CONTRIBUTORS.md)
