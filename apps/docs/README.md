# Branespace documentation

[![Read the documentation](https://img.shields.io/badge/docs-guides-3856a5)](https://docs.branespace.ai/)

The docs help you set up a personal instance, choose a database, run Agents with the permissions you intend, and build plugins for the Shell. Each guide describes which workflows are available in source and which are still planned.

- [Install the desktop app](https://docs.branespace.ai/source-installation), [open it for the first time](https://docs.branespace.ai/source-installation#first-launch), or [check the supported platforms](https://docs.branespace.ai/status-and-support).
- [Explore the plugin SDK](https://docs.branespace.ai/sdk-today) for manifests, contracts and interactive views.

## Run locally

From the [web repository root](../../), use Node.js 24 and npm.

```sh
npm ci
npm run dev:docs
```

Open the [local docs](http://127.0.0.1:5178/). Edit the [guide content](src/content/) to see changes in the preview. Run `npm run build:docs` from the same root to typecheck the app and produce its static site in `apps/docs/dist/`.
