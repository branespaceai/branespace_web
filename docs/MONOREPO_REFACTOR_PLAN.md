# Monorepo Refactor Implementation Plan

This document captures the required implementation passes and explicit risks before structural changes.

## Wave 0 — repository pass and baseline evidence
- [x] Read operating requirements and explicit migration waves from `CODEX_SPARK_BRANESPACE_PUBLIC_MONOREPO_REFACTOR.md`.
- [x] Confirmed non-negotiable split: `site`, `docs`, and `registry` single repository with npm workspaces.
- [x] Inventory routes and app ownership was performed by scanning `src/main.tsx`, `worker/index.ts`, and route-related components.
- [x] Baseline baseline commands run from current tree:
   - `npm run check` ✅
   - `npm run build` ✅ build completed with wrangler log write warning
   - `npm run verify:fixtures` ✅
- [x] Documented baseline constraints:
   - no `.git` repo detected at repo root (git reinitialize needed).
   - combined single-app architecture still present before split.
   - static `.bspkg`, docs, registry API, and SPA all coupled in same package.

## Wave 1 — root workspaces without semantic moves
- [x] Add npm-workspace root package metadata.
- [x] Add `tsconfig.base.json` and preserve shared compiler configuration.
- [x] Introduce root command scripts mapping to workspace commands.
- [x] Ensure build/typecheck scripts can still run in current architecture before any route extraction.
- [x] Add `.gitignore` entries for shared `.wrangler/state` and editor/build artifacts.

## Wave 2 — move registry implementation intact
- [x] Move Worker/API/D1/schema/factories into `apps/registry` preserving behavior.
- [x] Move static worker-aware assets (`public`, `schemas`, `migrations`, fixture packages, scripts, examples) used by registry.
- [x] Preserve registry paths with `build` compatibility for production and local development.
- [x] Ensure `apps/registry` can build independently.

## Wave 3 — local D1 workflow
- [x] Add deterministic persistence path `.wrangler/state/registry`.
- [x] Configure `vite` worker plugin persistence for registry app.
- [x] Add registry-specific migration scripts for local/remote prepare, list, inspect, reset and verify.
- [x] Introduce explicit D1 health and schema-availability behavior in repository code.
- [x] Remove implicit silent static fallback for D1-bound runtime cases (unless explicitly selected).

## Wave 4 — extract site
- [x] Create `apps/site` with landing/get-started surfaces and static featured snapshot mode.
- [x] Remove registry runtime dependencies from site app.
- [x] Replace internal links with explicit origin configuration.

## Wave 5 — extract docs
- [x] Create `apps/docs` with existing doc pages content and navigation.
- [x] Preserve existing doc rendering behaviors and deep-link paths.
- [x] Remove runtime dependency on registry API/Worker from docs app.

## Wave 6 — shared package extraction
- [x] Create `packages/brand` from stable brand/logo/theme resources.
- [x] Create `packages/registry-contracts` from protocol/types/schemas that are truly shared across apps.
- [x] Update imports to package names.

## Wave 7 — canonical URL and protocol update
- [x] Switch official registry identity to `registry.branespace.ai`.
- [x] Ensure discovery/API/artifact/install URLs derive from current request origin with canonical override fallback.
- [x] Replace stale `branespace.ai` registry authority references across code, examples, docs, and schemas.

## Wave 8 — local registry integration documentation
- [x] Add local integration docs and explicit proposed backend config examples only.
- [x] Add cross-app CORS and local dev origin behavior.
- [x] Keep docs explicit about proposed `BRANESPACE_REGISTRY_URL`/YAML shape and reconcile status.

## Wave 9 — deployment and CI/CD
- [x] Add `.github/workflows` for three independent applications/workspaces.
- [x] Ensure site/docs have no D1/R2 bindings and registry has D1/R2 only.
- [x] Add registry production workflow remote migration + deploy checks + endpoint smoke tests.

## Wave 10 — full verification and self-review
- [x] Typecheck passes for all three apps.
- [x] Build passes for all three apps.
- [x] Fixture verification passes.
- [x] Legacy root-level artifacts removed.
- [x] Docs updated with new paths.

### Post-refactor issues fixed
- `workspace:*` protocol → replaced with npm workspace resolution
- Missing `tsconfig.json` files created for all apps
- Broken import paths in site and docs apps fixed
- Registry worker path corrected in wrangler config
- Registry CSS files restored
- `@solidjs/web` removed from registry (unused)
- Manual workspace symlinks created (npm install needs network)
