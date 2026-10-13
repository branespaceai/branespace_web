CREATE TABLE registry_publication_head (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  generation TEXT NOT NULL,
  root_sha256 TEXT, targets_sha256 TEXT, snapshot_sha256 TEXT, timestamp_sha256 TEXT,
  updated_at TEXT NOT NULL
);
INSERT INTO registry_publication_head(singleton, generation, updated_at) VALUES (1, '', '');
CREATE TABLE registry_publications (
  generation TEXT PRIMARY KEY,
  previous_generation TEXT NOT NULL,
  candidate_sha256 TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('publication', 'renewal')),
  committed_at TEXT NOT NULL,
  committed_guard INTEGER NOT NULL CHECK (committed_guard = 1)
);
CREATE TABLE registry_tuf_metadata (
  role TEXT NOT NULL CHECK (role IN ('root', 'targets', 'snapshot', 'timestamp')),
  version INTEGER NOT NULL CHECK (version > 0),
  sha256 TEXT NOT NULL, size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  PRIMARY KEY (role, version), UNIQUE (role, sha256)
);
CREATE TABLE registry_tuf_targets (
  path TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  generation TEXT NOT NULL REFERENCES registry_publications(generation)
);
