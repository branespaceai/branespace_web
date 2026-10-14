import { deliver, message } from '@branespace/transactional-email';
import type { RegistryEnv } from '../../worker/env';
import { enqueueEvents } from './storage';
interface Outbox {
  id: string;
  kind: 'invitation' | 'submission' | 'review';
  issuer: string;
  subject: string | null;
  recipient: string;
  submission_id: string | null;
  event_sequence: number | null;
  invitation_created_at: string | null;
  expected_state: string | null;
  created_at: number;
}
const labels: Record<string, string> = {
  uploaded: 'Your plugin package was received.',
  validation_blocked: 'Plugin validation needs attention.',
  changes_requested: 'Changes were requested for your plugin.',
  needs_review: 'Your plugin is awaiting review.',
  approved: 'Your plugin has been approved and is awaiting publication.',
  published: 'Your plugin is published and available in the Registry.',
  rejected: 'Your plugin submission was rejected.',
  outcome_unknown: 'Your plugin publication needs operator reconciliation.',
};
export async function dispatchNotifications(env: RegistryEnv) {
  if (env.REGISTRY_EMAIL !== 'enabled') return;
  if (
    !env.EMAIL ||
    !env.MAIL_FROM ||
    !env.REGISTRY_DB ||
    !env.REGISTRY_ORIGIN ||
    !env.REGISTRY_ID_ISSUER
  )
    throw new Error('Mail configuration unavailable');
  const db = env.REGISTRY_DB,
    now = Math.floor(Date.now() / 1000);
  await db
    .prepare(
      "UPDATE registry_email_outbox SET state='outcome_unknown',receipt='interrupted',updated_at=? WHERE state='sending' AND updated_at<?",
    )
    .bind(now, now - 300)
    .run();
  await db
    .prepare(
      "DELETE FROM registry_email_outbox WHERE state IN ('accepted','rejected','outcome_unknown','cancelled') AND created_at<?",
    )
    .bind(now - 30 * 86400)
    .run();
  await enqueueEvents(env);
  for (let count = 0; count < 10; count++) {
    const row = await db
      .prepare(
        "UPDATE registry_email_outbox SET state='sending',updated_at=? WHERE id=(SELECT id FROM registry_email_outbox WHERE state='queued' ORDER BY created_at,id LIMIT 1) AND state='queued' RETURNING *",
      )
      .bind(now)
      .first<Outbox>();
    if (!row) return;
    let admitted = false;
    if (row.issuer === env.REGISTRY_ID_ISSUER && row.kind === 'invitation') {
      admitted = !!(await db
        .prepare(
          "SELECT 1 FROM registry_reviewer_invitations WHERE email=? AND issuer=? AND state='pending' AND created_at=?",
        )
        .bind(row.recipient, row.issuer, row.invitation_created_at)
        .first());
    } else if (row.issuer === env.REGISTRY_ID_ISSUER) {
      const current = await db
        .prepare(
          `SELECT 1 FROM registry_email_contacts c JOIN registry_submissions s ON s.id=?
        WHERE c.issuer=? AND c.subject=? AND c.email=? AND c.enabled=1 AND c.expires_at>?
        AND s.state=? AND s.revision=(SELECT revision FROM registry_submission_events WHERE sequence=?)
        AND ((?='submission' AND EXISTS(SELECT 1 FROM registry_publisher_memberships m WHERE m.publisher_id=s.publisher_id AND m.issuer=c.issuer AND m.subject=c.subject AND m.state='active'))
        OR (?='review' AND EXISTS(SELECT 1 FROM registry_reviewer_memberships m WHERE m.issuer=c.issuer AND m.subject=c.subject AND m.state='active') AND NOT EXISTS(SELECT 1 FROM registry_publisher_memberships p WHERE p.publisher_id=s.publisher_id AND p.issuer=c.issuer AND p.subject=c.subject AND p.state='active')))`,
        )
        .bind(
          row.submission_id,
          row.issuer,
          row.subject,
          row.recipient,
          Math.floor(Date.now() / 1000),
          row.expected_state,
          row.event_sequence,
          row.kind,
          row.kind,
        )
        .first();
      admitted = !!current;
    }
    if (!admitted || now - row.created_at > 86400) {
      await db
        .prepare(
          "UPDATE registry_email_outbox SET state='cancelled',receipt='authority_or_state_changed',updated_at=? WHERE id=? AND state='sending'",
        )
        .bind(now, row.id)
        .run();
      continue;
    }
    const invitation = row.kind === 'invitation',
      review = row.kind === 'review';
    const title = invitation
      ? 'Your Branespace Registry reviewer invitation'
      : review
        ? 'A plugin is ready for your review'
        : 'Your Branespace plugin submission';
    const paragraphs = invitation
      ? [
          'You have been invited by the Branespace operator to become a Registry reviewer.',
          'Create and verify your braneID, then sign in to the Registry. The operator will bind reviewer access to your verified account. This email itself does not grant access.',
        ]
      : review
        ? [
            'A plugin submission is awaiting review. Sign in to inspect its evidence and current status.',
          ]
        : [
            labels[row.expected_state!] ?? 'Your submission has an update.',
            'Open the Registry for the current state and any action needed.',
          ];
    const url = invitation ? row.issuer + '/sign-up' : env.REGISTRY_ORIGIN + '/publish';
    const result = await deliver(
      env.EMAIL,
      message(env.MAIL_FROM, row.recipient, title, paragraphs, {
        label: invitation ? 'Create your braneID' : 'Open the Registry',
        url,
      }),
    );
    await db
      .prepare(
        "UPDATE registry_email_outbox SET state=?,receipt=?,updated_at=? WHERE id=? AND state='sending'",
      )
      .bind(
        result.state,
        result.state === 'accepted' ? result.messageId : result.code,
        Math.floor(Date.now() / 1000),
        row.id,
      )
      .run();
  }
}
