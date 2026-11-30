# Branespace Registry

[![Browse the plugin catalog](https://img.shields.io/badge/catalog-plugins-3856a5)](https://registry.branespace.ai/plugins)
[![Check registry health and package availability](https://img.shields.io/badge/Registry_API-health-475569)](https://registry.branespace.ai/api/registry/v1/health)

Find plugins, inspect versions, permissions and source, and choose a release to install through your local Core. Browsing is public. Contributors sign in with braneID to submit and track a package.

## Try it

1. [Browse the plugin catalog](https://registry.branespace.ai/plugins) and open a plugin to inspect its release.
2. To install it, follow the [Registry installation guide](https://registry.branespace.ai/get-started). Core asks you to confirm the registry identity and package signing root. Installation leaves the plugin disabled until you enable it.
3. To publish a plugin, check the supported package profiles in the [contributor guide](docs/CONTRIBUTORS.md#current-automatic-and-human-paths), then open the [contributor portal](https://registry.branespace.ai/publish).

## Run locally

From the repository root with Node 24.16 or later in the 24.x series, run:

```sh
npm ci
npm run dev:registry
```

Open [the local catalog](http://127.0.0.1:5179/plugins). Startup prepares a local Cloudflare D1 database. Its registry identity and catalog are separate from the hosted catalog. To check the local Worker, open [registry health](http://127.0.0.1:5179/api/registry/v1/health). See the [Registry sign-in](docs/IDENTITY.md) and [signed publication](docs/PUBLICATION.md) guides for operator setup.
