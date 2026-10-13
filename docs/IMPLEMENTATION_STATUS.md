# Implementation status

## Implemented

- SolidJS SPA and responsive design;
- Cloudflare Vite plugin configuration;
- Worker API;
- D1 repository with bundled fallback;
- D1 migrations and seed catalog;
- R2 artifact lookup with static deterministic fixtures;
- registry discovery, plugin, version, manifest, artifact, category, publisher and snapshot endpoints;
- SEO shell injection for plugin and publisher routes;
- browse-only install guidance and a fail-closed install-intent endpoint;
- docs/SDK pages;
- publisher and braneID scaffolds;
- JSON Schemas;
- example packages and registry config.

## Deliberately not implemented

- authenticated publisher writes;
- GitHub OAuth;
- braneID/OIDC;
- real release signing;
- malware/static analysis;
- Cloudflare Queues;
- moderation console;
- ratings/reviews;
- payments;
- production legal documents;
- real branespace installer integration.
- remote plugin acquisition (the install-intent endpoint intentionally returns
  `501 plugin_acquisition_unavailable`).

## Known prototype shortcuts

- client and Worker can fall back to bundled seed data;
- static fixture packages emulate R2 content;
- release signatures say `prototype-placeholder`;
- exact plugin contribution schema is intentionally open;
- installation commands and GitHub URL require confirmation;
- SQL is informative and may not match backend conventions.
