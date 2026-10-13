import type { D1DatabaseLike, D1Value, RegistryEnv } from '../../worker/env';
import type { Actor } from './auth';
import {
  MAX_ACTIVE,
  MAX_DAILY,
  POLICY_VERSION,
  requireFact,
  type SubmissionMetadata,
} from './policy';
import { canonical } from '../../worker/publication_store';
export interface Submission {
  id: string;
  publisher_id: string;
  submitter_issuer: string;
  submitter_subject: string;
  plugin_id: string;
  version: string;
  metadata_json: string;
  package_sha256: string;
  package_size: number;
  state: string;
  revision: number;
  policy_version: string;
  report_json: string | null;
  approval_json: string | null;
  publication_generation: string | null;
  created_at: string;
  updated_at: string;
}
export const timestamp = () => new Date().toISOString();
export const memberSql =
  "EXISTS (SELECT 1 FROM registry_publisher_memberships m WHERE m.publisher_id=registry_submissions.publisher_id AND m.issuer=registry_submissions.submitter_issuer AND m.subject=registry_submissions.submitter_subject AND m.state='active')";
export class SubmissionStore {
  readonly db: D1DatabaseLike;
  constructor(env: RegistryEnv) {
    requireFact(env.REGISTRY_DB, 'storage_unavailable', 503);
    this.db = env.REGISTRY_DB;
  }
  async publisher(actor: Actor): Promise<{ id: string; displayName: string } | null> {
    return this.db
      .prepare(
        `SELECT p.id,p.display_name AS displayName FROM registry_contributor_enrollments e
      JOIN publishers p ON p.id=e.publisher_id JOIN registry_publisher_memberships m ON m.publisher_id=p.id
      AND m.issuer=e.issuer AND m.subject=e.subject WHERE e.issuer=? AND e.subject=? AND m.state='active'`,
      )
      .bind(actor.issuer, actor.subject)
      .first();
  }
  async enroll(actor: Actor, displayName: string) {
    const existing = await this.publisher(actor);
    if (existing) return existing;
    const id = 'community.p' + crypto.randomUUID().replaceAll('-', ''),
      now = timestamp();
    // A duplicate identity insertion rolls back the entire batch, including its publisher.
    try {
      await this.db.batch([
        this.db
          .prepare(
            `INSERT INTO publishers(id,slug,display_name,description,verification_status,created_at,updated_at)
        VALUES (?,?,?,'Independent contributor','community',?,?)`,
          )
          .bind(id, id.replaceAll('.', '-'), displayName, now, now),
        this.db
          .prepare(
            'INSERT INTO registry_contributor_enrollments(issuer,subject,publisher_id,created_at) VALUES (?,?,?,?)',
          )
          .bind(actor.issuer, actor.subject, id, now),
        this.db
          .prepare(
            "INSERT INTO registry_publisher_memberships(publisher_id,issuer,subject,state,created_at) VALUES (?,?,?,'active',?)",
          )
          .bind(id, actor.issuer, actor.subject, now),
      ]);
    } catch {
      const recovered = await this.publisher(actor);
      requireFact(recovered, 'enrollment_conflict', 409);
      return recovered;
    }
    return { id, displayName };
  }
  async create(actor: Actor, publisher: string, input: SubmissionMetadata) {
    const id = crypto.randomUUID().replaceAll('-', ''),
      now = timestamp(),
      since = new Date(Date.now() - 86400000).toISOString();
    try {
      await this.db
        .prepare(
          `INSERT INTO registry_submissions(id,publisher_id,submitter_issuer,submitter_subject,plugin_id,version,
        metadata_json,package_sha256,package_size,state,revision,policy_version,actor_kind,actor_ref,created_at,updated_at)
        SELECT ?,?,?,?,?,?,?,?,?,'draft',1,?,'contributor',?,?,?
        WHERE EXISTS (SELECT 1 FROM registry_publisher_memberships WHERE publisher_id=? AND issuer=? AND subject=? AND state='active')
        AND (SELECT count(*) FROM registry_submissions WHERE publisher_id=? AND state NOT IN ('published','rejected','cancelled')) < ?
        AND (SELECT count(*) FROM registry_submissions WHERE publisher_id=? AND created_at>=?) < ?`,
        )
        .bind(
          id,
          publisher,
          actor.issuer,
          actor.subject,
          input.pluginId,
          input.version,
          canonical(input),
          input.packageSha256,
          input.packageSize,
          POLICY_VERSION,
          actor.ref,
          now,
          now,
          publisher,
          actor.issuer,
          actor.subject,
          publisher,
          MAX_ACTIVE,
          publisher,
          since,
          MAX_DAILY,
        )
        .run();
    } catch {
      requireFact(false, 'release_coordinate_conflict', 409);
    }
    const created = await this.get(id);
    requireFact(created, 'submission_quota_or_membership', 429);
    return created;
  }
  get(id: string): Promise<Submission | null> {
    return this.db
      .prepare('SELECT * FROM registry_submissions WHERE id=?')
      .bind(id)
      .first<Submission>();
  }
  async owns(actor: Actor, row: Submission): Promise<boolean> {
    return !!(await this.db
      .prepare(
        "SELECT 1 FROM registry_publisher_memberships WHERE publisher_id=? AND issuer=? AND subject=? AND state='active'",
      )
      .bind(row.publisher_id, actor.issuer, actor.subject)
      .first());
  }
  async list(actor: Actor, reviewer = false) {
    if (reviewer)
      return (
        await this.db
          .prepare(
            "SELECT * FROM registry_submissions WHERE state IN ('needs_review','validation_blocked','approved','publishing','outcome_unknown') ORDER BY updated_at LIMIT 50",
          )
          .all<Submission>()
      ).results;
    return (
      await this.db
        .prepare(
          `SELECT s.* FROM registry_submissions s JOIN registry_publisher_memberships m ON m.publisher_id=s.publisher_id
      WHERE m.issuer=? AND m.subject=? AND m.state='active' ORDER BY s.created_at DESC LIMIT 50`,
        )
        .bind(actor.issuer, actor.subject)
        .all<Submission>()
    ).results;
  }
  async transition(
    row: Submission,
    state: string,
    actorKind: string,
    actorRef: string,
    fields: { report?: unknown; approval?: unknown; generation?: string } = {},
    extraCondition = '',
    extraValues: D1Value[] = [],
  ) {
    const updates = [
      'state=?',
      'revision=revision+1',
      'actor_kind=?',
      'actor_ref=?',
      'updated_at=?',
    ];
    const values: D1Value[] = [state, actorKind, actorRef, timestamp()];
    for (const [input, column] of [
      ['report', 'report_json'],
      ['approval', 'approval_json'],
      ['generation', 'publication_generation'],
    ] as const) {
      if (fields[input] !== undefined) {
        updates.push(column + '=?');
        values.push(input === 'generation' ? fields[input]! : canonical(fields[input]));
      }
    }
    values.push(row.id, row.revision, row.state, ...extraValues);
    // RETURNING identifies our CAS winner; D1 changes also counts audit-trigger inserts.
    const current = await this.db
      .prepare(
        `UPDATE registry_submissions SET ${updates.join(',')} WHERE id=? AND revision=? AND state=? ${extraCondition} RETURNING *`,
      )
      .bind(...values)
      .first<Submission>();
    requireFact(
      current && current.revision === row.revision + 1 && current.state === state,
      'submission_changed',
      409,
    );
    return current;
  }
  async history(id: string) {
    return (
      await this.db
        .prepare(
          `SELECT revision,state,actor_kind,policy_version,recorded_at FROM registry_submission_events
      WHERE submission_id=? ORDER BY revision LIMIT 100`,
        )
        .bind(id)
        .all()
    ).results;
  }
}
export function publicSubmission(row: Submission) {
  return {
    id: row.id,
    publisherId: row.publisher_id,
    metadata: JSON.parse(row.metadata_json),
    state: row.state,
    revision: row.revision,
    policyVersion: row.policy_version,
    report: row.report_json ? JSON.parse(row.report_json) : null,
    approval: row.approval_json ? JSON.parse(row.approval_json) : null,
    publicationGeneration: row.publication_generation,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
