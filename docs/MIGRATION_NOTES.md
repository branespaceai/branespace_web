# Migration Notes

## Route split

- `apps/site` now owns the landing and get-started surfaces (`/`, `/get-started`).
- `apps/docs` owns documentation routes (`/`, `/:slug`).
- `apps/registry` owns storefront, publisher, and registry API routes.

## Canonical registry change

The registry canonical base is now `https://registry.branespace.ai`.
Discovery endpoint:

`https://registry.branespace.ai/.well-known/branespace-registry.json`

## File moves

All legacy root-level directories have been removed. Each application now owns its source:

| Old location | New location |
|---|---|
| `src/` | `apps/site/src/` and `apps/registry/src/` |
| `worker/` | `apps/registry/src/worker/` |
| `shared/` | `packages/registry-contracts/src/` |
| `schemas/` | `packages/registry-contracts/schemas/` |
| `migrations/` | `apps/registry/migrations/` |
| `examples/` | `apps/registry/examples/` |
| `public/` | `apps/site/public/` and `apps/registry/public/` |
| `scripts/` | `apps/registry/scripts/` |
| Root `index.html` | `apps/*/index.html` |
| Root `vite.config.ts` | `apps/*/vite.config.ts` |
| Root `wrangler.jsonc` | `apps/*/wrangler.jsonc` |

## Known backend reconciliation items

- The registry protocol remains a prototype and intentionally relies on local confirmation in the Web Shell path.
- Backend authority for registry trust and identity flows is not claimed here.

## Post-checkout commands

```bash
npm install
npm run dev:site       # http://127.0.0.1:5177
npm run dev:docs       # http://127.0.0.1:5178
npm run dev:registry   # http://127.0.0.1:5179 (prepares local D1 automatically)
```
