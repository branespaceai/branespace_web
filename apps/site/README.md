# Branespace website

[![Web regression](https://github.com/branespaceai/branespace_web/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/branespaceai/branespace_web/actions/workflows/ci.yml)

The landing site introduces Branespace, shows how to try a personal instance and explains enterprise deployment options. The site is a SolidJS app served by a Cloudflare Worker. [Branespace website](https://branespace.ai/) · [Installation guide (preview)](https://branespace-docs-staging.ivansivak.workers.dev/source-installation) · [Plugin SDK (preview)](https://branespace-docs-staging.ivansivak.workers.dev/sdk-today)

## Run locally

From the web repository root, run the following with Node.js 24 and npm.

```sh
npm ci
npm run dev:site
```

Open [the local website](http://127.0.0.1:5177/). The [Get Started page](http://127.0.0.1:5177/get-started) explains the source install and the package formats prepared for each operating system. For plugin development, run `npm run dev:docs` in another terminal and open [Plugin SDK today](http://127.0.0.1:5178/sdk-today).

## Check a change

```sh
npm test --workspace @branespace/site
npm run build:site
```

Vite previews the full site locally. The deployed Worker serves the holding page by default and publishes the full site only when explicitly configured for launch. Package downloads have separate publication controls. [Staging deployment checks](../../docs/CLOUDFLARE_DEPLOYMENT.md#manual-staging-deployment-and-checks) · [Download staging](../../docs/CLOUDFLARE_DEPLOYMENT.md#application-download-staging)
