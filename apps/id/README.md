# braneID

[![Open staging sign-in](https://img.shields.io/badge/braneID-staging-3856a5)](https://branespace-id-staging.ivansivak.workers.dev/sign-in)
[![OpenID Connect discovery](https://img.shields.io/badge/OpenID_Connect-discovery-475569)](https://branespace-id-staging.ivansivak.workers.dev/.well-known/openid-configuration)

braneID signs you in to participating Branespace applications. The Registry uses it to identify contributors. You can browse plugins and use a personal Core workspace without an account.

## Try it

1. Open [staging sign-up](https://branespace-id-staging.ivansivak.workers.dev/sign-up) and follow the verification link in your email.
2. [Sign in](https://branespace-id-staging.ivansivak.workers.dev/sign-in) to see and revoke your active ID sessions. To contribute a plugin, start sign-in from the [Registry contributor portal](https://branespace-registry-staging.ivansivak.workers.dev/publish).

## Run locally

From the repository root with Node 24.16 or later in the 24.x series, install the workspace dependencies and build ID.

```sh
npm ci
npm run build:id
```

For frontend development, `npm run dev:id` serves the UI at `http://127.0.0.1:5181` and proxies authentication requests to port 5182. To sign in locally, configure a backend using the [Node/PostgreSQL setup](docs/README.md#nodeprivate-setup) or [Workers/D1 setup](docs/README.md#workersd1). The [enrollment guide](docs/ENROLLMENT.md) covers email verification and password recovery.
