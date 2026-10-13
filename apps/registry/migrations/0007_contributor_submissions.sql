-- Registry-owned authority. ID credentials and claims never enter these tables.
CREATE TABLE registry_contributor_enrollments (
  issuer TEXT NOT NULL COLLATE BINARY,
  subject TEXT NOT NULL COLLATE BINARY,
  publisher_id TEXT NOT NULL UNIQUE REFERENCES publishers(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (issuer, subject)
);
CREATE TABLE registry_publisher_memberships (
  publisher_id TEXT NOT NULL REFERENCES publishers(id),
  issuer TEXT NOT NULL COLLATE BINARY,
  subject TEXT NOT NULL COLLATE BINARY,
  state TEXT NOT NULL CHECK (state IN ('active','revoked')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TEXT NOT NULL,
  PRIMARY KEY (publisher_id, issuer, subject)
);
CREATE TABLE registry_reviewer_memberships (
  issuer TEXT NOT NULL COLLATE BINARY,
  subject TEXT NOT NULL COLLATE BINARY,
  state TEXT NOT NULL CHECK (state IN ('active','revoked')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TEXT NOT NULL,
  PRIMARY KEY (issuer, subject)
);
CREATE TABLE registry_submissions (
  id TEXT PRIMARY KEY,
  publisher_id TEXT NOT NULL REFERENCES publishers(id),
  submitter_issuer TEXT NOT NULL COLLATE BINARY,
  submitter_subject TEXT NOT NULL COLLATE BINARY,
  plugin_id TEXT NOT NULL,
  version TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  package_sha256 TEXT NOT NULL,
  package_size INTEGER NOT NULL CHECK (package_size > 0 AND package_size <= 8388608),
  state TEXT NOT NULL CHECK (state IN ('draft','uploading','uploaded','validating','validation_blocked','changes_requested','needs_review','approved','publishing','published','rejected','cancelled','outcome_unknown')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  policy_version TEXT NOT NULL,
  report_json TEXT,
  approval_json TEXT,
  publication_generation TEXT,
  actor_kind TEXT NOT NULL,
  actor_ref TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (plugin_id LIKE publisher_id || '.%')
);
CREATE UNIQUE INDEX registry_submission_coordinate ON registry_submissions(plugin_id, version)
  WHERE state NOT IN ('rejected','cancelled');
CREATE INDEX registry_submission_queue ON registry_submissions(state, updated_at);
CREATE INDEX registry_submission_owner ON registry_submissions(publisher_id, created_at);
CREATE TABLE registry_submission_events (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id TEXT NOT NULL REFERENCES registry_submissions(id),
  revision INTEGER NOT NULL,
  state TEXT NOT NULL,
  actor_kind TEXT NOT NULL,
  actor_ref TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  report_json TEXT,
  approval_json TEXT,
  publication_generation TEXT,
  recorded_at TEXT NOT NULL,
  UNIQUE (submission_id, revision)
);
CREATE TRIGGER registry_submission_created AFTER INSERT ON registry_submissions BEGIN
  INSERT INTO registry_submission_events(submission_id,revision,state,actor_kind,actor_ref,policy_version,report_json,approval_json,publication_generation,recorded_at)
  VALUES (new.id,new.revision,new.state,new.actor_kind,new.actor_ref,new.policy_version,new.report_json,new.approval_json,new.publication_generation,new.updated_at);
END;
CREATE TRIGGER registry_submission_changed AFTER UPDATE ON registry_submissions BEGIN
  INSERT INTO registry_submission_events(submission_id,revision,state,actor_kind,actor_ref,policy_version,report_json,approval_json,publication_generation,recorded_at)
  VALUES (new.id,new.revision,new.state,new.actor_kind,new.actor_ref,new.policy_version,new.report_json,new.approval_json,new.publication_generation,new.updated_at);
END;
CREATE TRIGGER registry_submission_immutable BEFORE UPDATE ON registry_submissions
WHEN new.id != old.id OR new.publisher_id != old.publisher_id OR new.submitter_issuer != old.submitter_issuer
 OR new.submitter_subject != old.submitter_subject OR new.plugin_id != old.plugin_id OR new.version != old.version
 OR new.metadata_json != old.metadata_json OR new.package_sha256 != old.package_sha256 OR new.package_size != old.package_size
 OR new.created_at != old.created_at OR new.revision != old.revision + 1
BEGIN SELECT RAISE(ABORT, 'immutable submission or invalid revision'); END;
CREATE TRIGGER registry_submission_history_update BEFORE UPDATE ON registry_submission_events
BEGIN SELECT RAISE(ABORT, 'submission history is append only'); END;
CREATE TRIGGER registry_submission_history_delete BEFORE DELETE ON registry_submission_events
BEGIN SELECT RAISE(ABORT, 'submission history is append only'); END;

-- Operator configuration records intent, never grants authority by email.
CREATE TABLE registry_reviewer_invitations (
  email TEXT PRIMARY KEY, issuer TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending','bound','cancelled')),
  subject TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  CHECK ((state = 'bound' AND subject IS NOT NULL) OR state != 'bound')
);

CREATE TABLE registry_submission_publication_receipts (
  submission_id TEXT PRIMARY KEY REFERENCES registry_submissions(id),
  generation TEXT NOT NULL UNIQUE REFERENCES registry_publications(generation),
  approval_sha256 TEXT NOT NULL,
  committed_guard INTEGER NOT NULL CHECK (committed_guard = 1)
);
