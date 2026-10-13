-- Registry-owned ephemeral credentials. No publisher/profile/namespace authority.
CREATE TABLE registry_login_requests (
  state_hash TEXT PRIMARY KEY,
  browser_hash TEXT NOT NULL,
  issuer TEXT NOT NULL,
  client_id TEXT NOT NULL,
  verifier TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX registry_login_expiry ON registry_login_requests(expires_at);
CREATE TABLE registry_app_sessions (
  session_hash TEXT PRIMARY KEY,
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  client_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX registry_session_expiry ON registry_app_sessions(expires_at);
