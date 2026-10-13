# Local Development

## Required commands

```bash
npm install
npm run dev:site      # http://127.0.0.1:5177
npm run dev:docs      # http://127.0.0.1:5178
npm run dev:registry  # http://127.0.0.1:5179
```

`npm run dev:registry` runs `predev`, which applies local migrations and prepares the registry D1 state for `apps/registry`.

Run exactly one Registry instance. If startup reports that port `5179` is
already in use, inspect and probe the existing listener:

```bash
lsof -nP -iTCP:5179 -sTCP:LISTEN
curl -fsS http://127.0.0.1:5179/api/registry/v1/health
```

Reuse an expected healthy Registry. Otherwise stop only the exact owning
process, preferably with `Ctrl+C` in its original terminal, before starting
the Registry once. Do not choose another port automatically: local Registry
identity metadata and the sibling Core process both depend on the exact
`http://127.0.0.1:5179` origin. The Cloudflare inspector normally uses
`9229`; its automatic fallback is harmless and is not an application URL.

## Optional ID

`npm run build:id` builds both ID runtimes. Follow [the ID runbook](../apps/id/docs/README.md)
for issuer, PostgreSQL, secret-file and account/client provisioning configuration.
`npm run dev:id` serves the frontend on `5181` and proxies its local Node service
on `5182`. ID is optional for personal SQLite Core use and does not enable
Registry authentication merely by running. The optional Registry consumer has
its own [HTTPS/client setup](../apps/registry/docs/IDENTITY.md).

## Helpful registry commands

```bash
npm run registry:db:prepare:local
npm run registry:db:inspect:local
npm run registry:verify:fixtures
```

## Clean-state reset

```bash
rm -rf .wrangler/state/registry
npm run registry:db:prepare:local
```

If you keep using the previous local state by mistake, stale schema errors or old data may appear.

## Port layout

Development:

- Branespace Web Shell: `127.0.0.1:5173`
- site: `127.0.0.1:5177`
- docs: `127.0.0.1:5178`
- registry: `127.0.0.1:5179`
- optional ID frontend: `127.0.0.1:5181`
- optional ID Node service: `127.0.0.1:5182`
- Branespace Core HTTP surface: `127.0.0.1:8774`

Built-app previews:

- Branespace Web Shell: `127.0.0.1:4173`
- site: `127.0.0.1:4177`
- docs: `127.0.0.1:4178`

The public apps use explicit strict ports so running more than one app cannot
silently move a listener or collide with the production-style Shell.

## Loop reference

- Web Shell: `http://127.0.0.1:5173`
- Core HTTP surface: `http://127.0.0.1:8774`
- Site: `http://127.0.0.1:5177`
- Docs: `http://127.0.0.1:5178`
- Registry: `http://127.0.0.1:5179`
