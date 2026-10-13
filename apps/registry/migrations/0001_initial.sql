PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS registry_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS publishers (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL CHECK (verification_status IN ('official', 'verified', 'community', 'unverified')),
  website_url TEXT,
  source_profile_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plugins (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  publisher_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  summary TEXT NOT NULL,
  description TEXT NOT NULL,
  trust_mode TEXT NOT NULL CHECK (trust_mode IN ('trusted-native', 'sandbox-only', 'backend-only')),
  verification TEXT NOT NULL CHECK (verification IN ('official', 'verified', 'community', 'unverified')),
  current_version TEXT NOT NULL,
  release_channel TEXT NOT NULL CHECK (release_channel IN ('stable', 'beta', 'alpha')),
  license_spdx TEXT NOT NULL,
  source_repository_url TEXT,
  documentation_url TEXT,
  icon_url TEXT NOT NULL,
  compatibility_json TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  screenshots_json TEXT NOT NULL DEFAULT '[]',
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  official INTEGER NOT NULL DEFAULT 0 CHECK (official IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'yanked', 'quarantined', 'deprecated')),
  search_text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (publisher_id) REFERENCES publishers(id)
);

CREATE TABLE IF NOT EXISTS plugin_versions (
  plugin_id TEXT NOT NULL,
  version TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('stable', 'beta', 'alpha')),
  published_at TEXT NOT NULL,
  changelog TEXT NOT NULL DEFAULT '',
  manifest_json TEXT NOT NULL,
  manifest_sha256 TEXT NOT NULL,
  artifact_r2_key TEXT NOT NULL,
  artifact_sha256 TEXT NOT NULL UNIQUE,
  artifact_size_bytes INTEGER NOT NULL,
  signature_status TEXT NOT NULL CHECK (signature_status IN ('prototype-unsigned', 'registry-signed', 'publisher-and-registry-signed')),
  compatibility_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('published', 'yanked', 'quarantined', 'deprecated')),
  PRIMARY KEY (plugin_id, version),
  FOREIGN KEY (plugin_id) REFERENCES plugins(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS plugin_categories (
  plugin_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  PRIMARY KEY (plugin_id, category_id),
  FOREIGN KEY (plugin_id) REFERENCES plugins(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS plugin_permissions (
  plugin_id TEXT NOT NULL,
  permission_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  risk TEXT NOT NULL CHECK (risk IN ('low', 'medium', 'high')),
  PRIMARY KEY (plugin_id, permission_id),
  FOREIGN KEY (plugin_id) REFERENCES plugins(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS plugin_contributions (
  plugin_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  contribution_count INTEGER NOT NULL DEFAULT 1,
  label TEXT NOT NULL,
  PRIMARY KEY (plugin_id, kind, label),
  FOREIGN KEY (plugin_id) REFERENCES plugins(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS plugin_dependencies (
  plugin_id TEXT NOT NULL,
  dependency_plugin_id TEXT NOT NULL,
  version_range TEXT NOT NULL,
  optional INTEGER NOT NULL DEFAULT 0 CHECK (optional IN (0, 1)),
  PRIMARY KEY (plugin_id, dependency_plugin_id),
  FOREIGN KEY (plugin_id) REFERENCES plugins(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS release_signatures (
  plugin_id TEXT NOT NULL,
  version TEXT NOT NULL,
  signer TEXT NOT NULL,
  key_id TEXT NOT NULL,
  algorithm TEXT NOT NULL,
  signature TEXT NOT NULL,
  status TEXT NOT NULL,
  PRIMARY KEY (plugin_id, version, signer, key_id),
  FOREIGN KEY (plugin_id, version) REFERENCES plugin_versions(plugin_id, version) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_plugins_publisher ON plugins(publisher_id);
CREATE INDEX IF NOT EXISTS idx_plugins_status_featured ON plugins(status, featured, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_plugins_trust ON plugins(trust_mode);
CREATE INDEX IF NOT EXISTS idx_plugin_versions_published ON plugin_versions(plugin_id, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_plugin_categories_category ON plugin_categories(category_id, plugin_id);
