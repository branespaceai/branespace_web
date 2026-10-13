# Public Web Architecture

branespace web has four independently buildable applications inside one npm
workspace. Site, Docs and Registry retain their existing deployment profiles.
ID is a private R&D application with Worker/D1 and Node/PostgreSQL proofs; it
has not been publicly deployed.

## App ownership

- `apps/site` (`branespace.ai`)
  - Marketing and product entry points.
  - Routes: `/`, `/get-started`.
  - Static Vite/Solid app; no D1/R2 bindings.

- `apps/docs` (`docs.branespace.ai`)
  - Documentation and SDK/reference content.
  - Routes: `/`, `/:slug`.
  - Static Vite/Solid app; no D1/R2 bindings.

- `apps/registry` (`registry.branespace.ai`)
  - Official plugin storefront and registry API.
  - Routes: `/`, `/plugins`, `/plugins/:slug`, `/publishers/:slug`, `/publish`, `/account`, `/api/registry/v1/*`, `/.well-known/*`.
  - Worker + static UI, with D1/R2 bindings.

- `apps/id` (planned `id.branespace.ai`)
  - Optional account and authentication authority, shared Solid UI and auth policy.
  - Separate Worker/D1 and Node/container runtime compositions.
  - Independently owned credential storage, keys and migrations.
  - See [the ID runbook](../apps/id/docs/README.md) for verified scope and gaps.

## Separation model

Apps communicate through normal links and independent browser navigation.
Authenticated consumers use explicitly trusted OIDC clients and application-scoped
sessions; they do not share one unrestricted subdomain cookie.

- Shared brand and protocol contracts live in workspace packages:
  - `@branespace/brand`
  - `@branespace/registry-contracts`
- `apps/site` and `apps/docs` must remain usable when registry is unavailable.
- Registry owns catalog and publisher records; ID owns accounts and credentials.
  Cohosting does not permit cross-owner SQL joins or migrations.
- Registry optionally consumes ID through its [identity integration](../apps/registry/docs/IDENTITY.md).
  Existing publisher IDs remain stable; a matching email or GitHub username grants
  no publishing authority. Account sign-in does not enable publication.

## Domains and authority

- Registry discovery must be `https://registry.branespace.ai/.well-known/branespace-registry.json`.
- API base is `https://registry.branespace.ai/api/registry/v1`.
- Site/docs must use explicit canonical cross-app links for those domains.
