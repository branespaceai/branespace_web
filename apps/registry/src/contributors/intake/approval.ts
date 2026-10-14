import type { RegistryEnv } from '../../worker/env';
import { bytes, hash } from '../../worker/publication_store';
import { isReviewer, requireFreshReview, type Actor } from './auth';
import { POLICY_VERSION, requireFact } from './policy';
import { memberSql, SubmissionStore, timestamp, type Submission } from './storage';
import type { ValidationReport } from './validation';
export interface Approval {
  schemaVersion: 1;
  kind: 'automatic' | 'human';
  policyVersion: string;
  approvedAt: string;
  reportSha256: string;
  packageSha256: string;
  metadataSha256: string;
  membershipRevision: number;
  reason: string | null;
  reviewer: null | { issuer: string; subject: string; revision: number };
}
export function checkedReport(row: Submission): ValidationReport {
  const report = JSON.parse(row.report_json ?? 'null') as ValidationReport | null;
  requireFact(
    report &&
      report.policyVersion === POLICY_VERSION &&
      row.policy_version === POLICY_VERSION &&
      report.schemaVersion === 1 &&
      report.packageSha256 === row.package_sha256 &&
      report.blockers.length === 0 &&
      report.profile === 'record-title-v1' &&
      Number.isFinite(Date.parse(report.checkedAt)) &&
      Date.now() - Date.parse(report.checkedAt) >= 0 &&
      Date.now() - Date.parse(report.checkedAt) < 86400000,
    'validation_required',
    409,
  );
  return report;
}
export async function approve(
  env: RegistryEnv,
  row: Submission,
  reviewer: Actor | null,
  reason: string | null = null,
) {
  requireFact(row.state === 'needs_review', 'submission_changed', 409);
  const report = checkedReport(row),
    store = new SubmissionStore(env);
  const membership = await store.db
    .prepare(
      "SELECT revision FROM registry_publisher_memberships WHERE publisher_id=? AND issuer=? AND subject=? AND state='active'",
    )
    .bind(row.publisher_id, row.submitter_issuer, row.submitter_subject)
    .first<{ revision: number }>();
  requireFact(membership, 'publisher_revoked', 403);
  let role: Approval['reviewer'] = null;
  if (reviewer) {
    requireFreshReview(reviewer);
    requireFact(
      typeof reason === 'string' && reason.length > 0 && reason.length <= 1024,
      'review_reason_required',
    );
    requireFact(await isReviewer(env, reviewer), 'reviewer_required', 403);
    requireFact(!(await store.owns(reviewer, row)), 'self_review_forbidden', 403);
    const result = await store.db
      .prepare(
        "SELECT revision FROM registry_reviewer_memberships WHERE issuer=? AND subject=? AND state='active'",
      )
      .bind(reviewer.issuer, reviewer.subject)
      .first<{ revision: number }>();
    requireFact(result, 'reviewer_required', 403);
    role = { issuer: reviewer.issuer, subject: reviewer.subject, revision: result.revision };
  } else requireFact(report.reviewReasons.length === 0, 'human_review_required', 409);
  const approval: Approval = {
    schemaVersion: 1,
    kind: reviewer ? 'human' : 'automatic',
    policyVersion: POLICY_VERSION,
    approvedAt: timestamp(),
    reportSha256: await hash(bytes(report)),
    packageSha256: row.package_sha256,
    metadataSha256: await hash(new TextEncoder().encode(row.metadata_json)),
    membershipRevision: membership.revision,
    reason,
    reviewer: role,
  };
  const condition = approvalFence(approval);
  return store.transition(
    row,
    'approved',
    reviewer ? 'reviewer' : 'policy',
    reviewer?.ref ?? POLICY_VERSION,
    { approval },
    condition.sql,
    condition.values,
  );
}
export function approvalFence(approval: Approval) {
  let sql = `AND ${memberSql} AND EXISTS (SELECT 1 FROM registry_publisher_memberships m WHERE m.publisher_id=registry_submissions.publisher_id
    AND m.issuer=registry_submissions.submitter_issuer AND m.subject=registry_submissions.submitter_subject AND m.revision=?)`;
  const values: (string | number)[] = [approval.membershipRevision];
  if (approval.reviewer) {
    sql +=
      " AND EXISTS (SELECT 1 FROM registry_reviewer_memberships WHERE issuer=? AND subject=? AND revision=? AND state='active')";
    values.push(approval.reviewer.issuer, approval.reviewer.subject, approval.reviewer.revision);
    sql +=
      " AND NOT EXISTS (SELECT 1 FROM registry_publisher_memberships m WHERE m.publisher_id=registry_submissions.publisher_id AND m.issuer=? AND m.subject=? AND m.state='active')";
    values.push(approval.reviewer.issuer, approval.reviewer.subject);
  }
  return { sql, values };
}
