-- Contact claims are notification data, never membership or identity-linking authority.
CREATE TABLE registry_email_contacts (
  issuer TEXT NOT NULL COLLATE BINARY, subject TEXT NOT NULL COLLATE BINARY,
  email TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  verified_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  PRIMARY KEY(issuer,subject)
);
CREATE TABLE registry_email_cursor (id INTEGER PRIMARY KEY CHECK(id=1), sequence INTEGER NOT NULL);
INSERT INTO registry_email_cursor VALUES (1,COALESCE((SELECT MAX(sequence) FROM registry_submission_events),0));
CREATE TABLE registry_email_outbox (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('invitation','submission','review')),
  issuer TEXT NOT NULL, subject TEXT, recipient TEXT NOT NULL,
  submission_id TEXT REFERENCES registry_submissions(id), event_sequence INTEGER,
  invitation_created_at TEXT, expected_state TEXT,
  state TEXT NOT NULL CHECK(state IN ('queued','sending','accepted','rejected','outcome_unknown','cancelled')),
  receipt TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX registry_email_pending ON registry_email_outbox(state,created_at);
