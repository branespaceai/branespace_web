# `.bspkg` package-format proposal

The Phase 0 fixture uses a deterministic ZIP with the media type:

```text
application/vnd.branespace.plugin+zip
```

Proposed full structure:

```text
plugin.bspkg
├── branespace.plugin.json
├── backend/
├── frontend/
├── assets/
├── migrations/
├── README.md
├── LICENSE
└── SBOM.json
```

## Required invariants

- no absolute paths;
- no `..` traversal;
- no symlink escape;
- bounded compressed and decompressed size;
- one root manifest;
- manifest ID/version match release coordinate;
- deterministic hashing;
- executable/native code explicitly declared;
- signature covers manifest and artifact digest;
- installation occurs into a staging directory and activates atomically.

## Open questions for backend reconciliation

- Are backend and frontend assets already packaged separately?
- Are Python environments or wheels embedded, referenced or built locally?
- How are native binaries handled across platforms?
- How are migrations scoped and rolled back?
- Does the source catalog already have a package abstraction?
- How are standard plugins bundled with the main distribution?
