# Branespace Web

[![Web regression](https://github.com/branespaceai/branespace_web/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/branespaceai/branespace_web/actions/workflows/ci.yml)

Branespace is fully modular intelligence and an agentic AI system for personal and enterprise use: a local-first operating space where conversations can use models, tools and interactive apps. You choose which plugins to activate and which permissions to grant. This repository hosts the website, documentation, plugin registry and optional identity service. [Branespace website](https://branespace.ai/)

[![Production Workers](https://github.com/branespaceai/branespace_web/actions/workflows/production-workers.yml/badge.svg?branch=main)](https://github.com/branespaceai/branespace_web/actions/workflows/production-workers.yml)

## Try Branespace

Choose your operating system on Get Started, install Branespace and open the app. Select **Set up Branespace** to create a personal workspace in your browser. Personal setup works without a hosted account. [Get Started](https://branespace.ai/get-started)

The installation guide covers package managers and building from source with Python 3.14. [Read the installation guide](https://docs.branespace.ai/source-installation)

## Build a plugin

A plugin starts with a manifest declaring its capabilities. The SDK guide covers provider entry points, runtime contracts and interactive workspace views. To read it locally, start the Docs app below and open [Plugin SDK today](http://127.0.0.1:5178/sdk-today). [Read the SDK guide](https://docs.branespace.ai/sdk-today) · [Workspace bridge TypeScript declarations](apps/docs/public/sdk/workspace-v6/plugin-app-api.d.ts)

## Run the web apps

Use Node.js 24 and npm. From this repository’s root, install workspace dependencies once with `npm ci`, then start the app you want.

| App | Purpose | Local command | Port |
| --- | --- | --- | --- |
| [Website](apps/site/README.md) | Product introduction, installation and enterprise services | `npm run dev:site` | 5177 |
| [Docs](apps/docs/README.md) | User guides, administration and the plugin SDK | `npm run dev:docs` | 5178 |
| [Registry](apps/registry/README.md) | Search plugin releases and inspect permissions | `npm run dev:registry` | 5179 |
| [braneID](apps/id/README.md) | Identity for participating services | `npm run dev:id` | 5181 |

Each app serves on `127.0.0.1`. Registry startup prepares its local database. Configure braneID’s PostgreSQL database and issuer before starting that app. [Local development](docs/LOCAL_DEVELOPMENT.md) · [braneID setup](apps/id/docs/README.md)

Run `npm run typecheck` and `npm run build` to check all four apps. For catalog imports and staging deployments, see the [Registry integration guide](docs/LOCAL_REGISTRY_INTEGRATION.md) and [Cloudflare deployment guide](docs/CLOUDFLARE_DEPLOYMENT.md).

## License

The original first-party code in this repository is licensed under the GNU Affero General Public License, version 3 only (`AGPL-3.0-only`). Components and third-party materials with separate notices retain their own licenses. The Branespace name and logos are subject to separate trademark rights. [License](LICENSE) · [Project licensing policy](https://github.com/branespaceai/branespace/blob/main/LICENSING.md#trademarks-and-branding)
