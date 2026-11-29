# Branespace Registry

[![Browse the staging catalog](https://img.shields.io/badge/catalog-staging-3856a5)](https://branespace-registry-staging.ivansivak.workers.dev/plugins)
[![Check registry health and package availability](https://img.shields.io/badge/Registry_API-health-475569)](https://branespace-registry-staging.ivansivak.workers.dev/api/registry/v1/health)

Find plugins, inspect versions, permissions and source, and choose a release to install through your local Core. Browsing is public. Contributors sign in with braneID to submit and track a package.

## Try it

1. [Browse the staging catalog](https://branespace-registry-staging.ivansivak.workers.dev/plugins) and open a plugin to inspect its release.
2. To install it, follow the [Registry installation guide](https://branespace-registry-staging.ivansivak.workers.dev/get-started). Core asks you to confirm the registry identity and package signing root. Installation leaves the plugin disabled until you enable it.
3. To publish a plugin, check the supported package profiles in the [contributor guide](docs/CONTRIBUTORS.md#current-automatic-and-human-paths), then open the [staging contributor portal](https://branespace-registry-staging.ivansivak.workers.dev/publish).

## Run locally

From the repository root with Node 24.16 or later in the 24.x series, run:

```sh
npm ci
npm run dev:registry
```

Open [the local catalog](http://127.0.0.1:5179/plugins). Startup prepares a local Cloudflare D1 database. Its registry identity and catalog are separate from staging. To check the local Worker, open [registry health](http://127.0.0.1:5179/api/registry/v1/health). See the [Registry sign-in](docs/IDENTITY.md) and [signed publication](docs/PUBLICATION.md) guides for operator setup.
