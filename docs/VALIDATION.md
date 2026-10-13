# Validation report

Validation date: 2026-08-05

This report records what was actually verified in the artifact environment. It deliberately distinguishes static validation from checks that require a normal npm installation and Cloudflare account.

## Passed checks

### Worker TypeScript

The Worker, shared protocol, repository and HTTP routing code passed strict TypeScript checking through:

```bash
tsc -p tsconfig.worker.json --pretty false
```

### SolidJS application source

The application source passed strict TypeScript checking against temporary local declaration shims for SolidJS and the router. Those shims were used only because the artifact environment could not reach npm; they are not included in the deliverable.

This verifies the project's own application types and syntax, but is not a substitute for checking against the packages' real declaration files.

### TypeScript syntax/transpilation

Every `.ts` and `.tsx` source module was independently transpiled with TypeScript and produced zero syntactic diagnostics.

### Worker route smoke test

The Worker was compiled temporarily and exercised with a mocked Static Assets binding and no D1/R2 bindings. The following routes returned the expected successful responses:

```text
GET /api/health
GET /api/registry/v1/plugins
GET /api/registry/v1/plugins/:id
GET /.well-known/branespace-registry.json
GET /api/registry/v1/plugins/:id/versions/:version
GET /api/registry/v1/artifacts/:sha256
GET /plugins/:slug
```

The plugin page also received route-specific SEO metadata from the Worker.

### D1 migrations

Both migrations were applied to an in-memory SQLite database. The seed produced:

```text
publishers: 4
plugins: 8
plugin_versions: 8
categories: 12
```

### Deterministic package fixtures

All eight `.bspkg` fixture archives were hashed and matched `scripts/artifact-map.json`:

```bash
node scripts/verify-fixtures.mjs
```

The fixture archives are deterministic ZIP packages intended to exercise Phase 0 metadata and download flows. They are not signed production plugin packages.

## Checks not completed in this environment

The artifact environment could not reliably resolve or download npm packages. Therefore the following commands could not be executed against actual installed dependencies here:

```bash
npm install
npm run check
npm run build
npm run dev
wrangler dev
```

The authoritative local verification after download is:

```bash
npm install
npm run check
npm run verify:fixtures
npm run build
npm run dev
```

For Cloudflare-specific validation, also run:

```bash
npm run db:migrate:local
wrangler dev
```

## Long-shot qualification

Passing the checks above does not establish compatibility with the real branespace backend. This project was produced without the complete current backend source and intentionally contains proposed protocol fields, routes, package conventions and installation behavior. Codex must reconcile those contracts with the real repository before production use.
