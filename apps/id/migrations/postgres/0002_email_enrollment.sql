BEGIN;
-- Receipts contain no addresses, passwords or authentication URLs/tokens.
CREATE TABLE id_email_limits (key TEXT NOT NULL, window_start BIGINT NOT NULL, count BIGINT NOT NULL, expires_at BIGINT NOT NULL, PRIMARY KEY(key,window_start));
CREATE INDEX id_email_limits_expiry ON id_email_limits(expires_at);
CREATE TABLE id_email_deliveries (id TEXT PRIMARY KEY, purpose TEXT NOT NULL, user_id TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('sending','accepted','rejected','outcome_unknown')), receipt TEXT, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL);
CREATE INDEX id_email_deliveries_age ON id_email_deliveries(created_at);
INSERT INTO id_schema_migrations(version) VALUES ('0002_email_enrollment');
COMMIT;
