# Local Registry Integration

The local registry endpoint expected by a local branespace node is:

```text
http://127.0.0.1:5179/.well-known/branespace-registry.json
```

The public registry app (`apps/registry`) also serves:

- `/.well-known/branespace-registry.json`
- `/api/registry/v1/*`
- a fail-closed install-intent route that returns
  `501 plugin_acquisition_unavailable`; package acquisition is not admitted
  in this milestone

This repository intentionally keeps registry discovery and browse behavior as
a prototype for backend reconciliation. It does not implement package
acquisition or backend-side discovery policy.

## Confirm local integration

- Open the URL above in a browser to verify discovery payload.
- The registry homepage remains a normal browser page and returns discovery URLs from request origin in local mode.
