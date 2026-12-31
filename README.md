<p align="center">
  <a href="https://branespace.ai/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/readme/logo-dark.svg">
      <source media="(prefers-color-scheme: light)" srcset=".github/readme/logo-light.svg">
      <img src=".github/readme/logo-any.svg" alt="branespace.ai" width="260">
    </picture>
  </a>
</p>

<h1 align="center">The web side of Branespace</h1>

<p align="center">
  The website, docs, plugin Registry and braneID sign-in for Branespace, the open-source AI&nbsp;workspace.
</p>

<p align="center">
  <a href="https://branespace.ai/get-started"><strong>Get Branespace</strong></a> ·
  <a href="#run-the-sites-locally">Run the sites locally</a> ·
  <a href="https://github.com/branespaceai/branespace#readme">Branespace</a> ·
  <a href="https://github.com/branespaceai/branespace_plugins#readme">Plugins</a>
</p>

<p align="center">
  <a href="https://github.com/branespaceai/branespace_web/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/branespaceai/branespace_web/ci.yml?branch=main&label=CI&labelColor=1c2340&color=4a5578" alt="CI status"></a>
  <a href="https://github.com/branespaceai/branespace_web/actions/workflows/production-workers.yml"><img src="https://img.shields.io/github/actions/workflow/status/branespaceai/branespace_web/production-workers.yml?branch=main&label=production&labelColor=1c2340&color=2f6fc4" alt="Production status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-4a5578?labelColor=1c2340" alt="License: AGPL-3.0-only"></a>
</p>

<p align="center">
  <a href="https://branespace.ai/"><picture><source media="(prefers-reduced-motion: reduce) and (min-width: 1012px)" srcset=".github/readme/web-site-still.webp" width="49%"><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/web-site-still.webp"><source media="(min-width: 1012px)" srcset=".github/readme/web-site.webp" width="49%"><img src=".github/readme/web-site.webp" width="410" alt="The website at branespace.ai: the start page, then a picture of the replaceable layers, such as agents, memory, applications and models, lifting out one after another."></picture></a>
  <a href="https://docs.branespace.ai/"><picture><source media="(prefers-reduced-motion: reduce) and (min-width: 1012px)" srcset=".github/readme/web-docs-still.webp" width="49%"><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/web-docs-still.webp"><source media="(min-width: 1012px)" srcset=".github/readme/web-docs.webp" width="49%"><img src=".github/readme/web-docs.webp" width="410" alt="The documentation at docs.branespace.ai: a search for &quot;profiles&quot; opens the page about agent profiles, memory and tools."></picture></a>
  <a href="https://registry.branespace.ai/plugins"><picture><source media="(prefers-reduced-motion: reduce) and (min-width: 1012px)" srcset=".github/readme/web-registry-still.webp" width="49%"><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/web-registry-still.webp"><source media="(min-width: 1012px)" srcset=".github/readme/web-registry.webp" width="49%"><img src=".github/readme/web-registry.webp" width="410" alt="The plugin Registry at registry.branespace.ai: a search for &quot;memory&quot; finds the memory plugin and the agent engine."></picture></a>
  <a href="https://id.branespace.ai/"><picture><source media="(min-width: 1012px)" srcset=".github/readme/web-id.webp" width="49%"><img src=".github/readme/web-id.webp" width="410" alt="The braneID sign-in page at id.branespace.ai"></picture></a>
</p>

Looking for the app itself? [Install Branespace](https://github.com/branespaceai/branespace#install).

## Run the sites locally

You need Node.js 24, version 24.16 or later.

```sh
npm ci
npm run dev:site
```

Then open `http://127.0.0.1:5177`. The other apps start the same way:

| App | What it's for | Command | Port |
| :-- | :-- | :-- | :-- |
| [Website](apps/site/README.md) | Introduces Branespace and offers the downloads | `npm run dev:site` | 5177 |
| [Docs](apps/docs/README.md) | Guides, administration and the plugin SDK | `npm run dev:docs` | 5178 |
| [Registry](apps/registry/README.md) | Lists plugins and serves their signed packages | `npm run dev:registry` | 5179 |
| [braneID](apps/id/README.md) | Signs people in to the Registry and team deployments | `npm run dev:id` | 5181 |

The Registry sets up its own local database, which starts without any plugins. On Windows, run it in WSL, including `npm ci`. `npm run dev:id` starts only braneID's pages. To sign in, you also need its service, with a PostgreSQL or Cloudflare D1 database. [braneID setup](apps/id/docs/README.md)

## Contribute

Found a mistake in the docs or a rough edge on the site? Small fixes are welcome. Please open an issue before you write a larger change, because it can't be merged until the contributor agreement is ready. Before you open a pull request, check all four apps:

```sh
npm run typecheck
npm run build
```

[Local development](docs/LOCAL_DEVELOPMENT.md) · [Registry integration](docs/LOCAL_REGISTRY_INTEGRATION.md) · [Deployment](docs/CLOUDFLARE_DEPLOYMENT.md) · [Report an issue](https://github.com/branespaceai/branespace_web/issues) · [Report a security problem](https://github.com/branespaceai/branespace/blob/main/.github/SECURITY.md#reporting-a-vulnerability)

## License

[AGPL-3.0-only](LICENSE), except where a component carries its own notice. The Branespace name and logos are [trademarks](https://github.com/branespaceai/branespace/blob/main/LICENSING.md#trademarks-and-branding).
