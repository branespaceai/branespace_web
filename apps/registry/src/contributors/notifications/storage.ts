import type { RegistryEnv } from '../../worker/env';
export interface Contact {
  email: string;
  enabled: number;
  expires_at: number;
}
export async function refreshContact(
  env: RegistryEnv,
  identity: { issuer: string; subject: string; email: string | null },
) {
  if (!identity.email) {
    await env
      .REGISTRY_DB!.prepare(
        'UPDATE registry_email_contacts SET expires_at=0 WHERE issuer=? AND subject=?',
      )
      .bind(identity.issuer, identity.subject)
      .run();
    return;
  }
  const now = Math.floor(Date.now() / 1000);
  await env
    .REGISTRY_DB!.prepare(
      `INSERT INTO registry_email_contacts(issuer,subject,email,verified_at,expires_at) VALUES (?,?,?,?,?)
    ON CONFLICT(issuer,subject) DO UPDATE SET email=excluded.email,verified_at=excluded.verified_at,expires_at=excluded.expires_at`,
    )
    .bind(identity.issuer, identity.subject, identity.email, now, now + 30 * 86400)
    .run();
}
export async function contact(
  env: RegistryEnv,
  actor: { issuer: string; subject: string },
): Promise<Contact | null> {
  if (env.REGISTRY_ID_EMAIL_SCOPE !== 'enabled') return null;
  return env
    .REGISTRY_DB!.prepare(
      'SELECT email,enabled,expires_at FROM registry_email_contacts WHERE issuer=? AND subject=? AND expires_at>?',
    )
    .bind(actor.issuer, actor.subject, Math.floor(Date.now() / 1000))
    .first<Contact>();
}
export async function enqueueEvents(env: RegistryEnv) {
  const db = env.REGISTRY_DB!,
    now = Math.floor(Date.now() / 1000);
  const cursor = await db
    .prepare('SELECT sequence FROM registry_email_cursor WHERE id=1')
    .first<{ sequence: number }>();
  if (!cursor) throw new Error('Notification cursor unavailable');
  const events = await db
    .prepare(
      'SELECT sequence,submission_id,state FROM registry_submission_events WHERE sequence>? ORDER BY sequence LIMIT 100',
    )
    .bind(cursor.sequence)
    .all<{ sequence: number; submission_id: string; state: string }>();
  if (!events.results.length) return;
  const statements = [];
  for (const event of events.results) {
    if (
      ![
        'uploaded',
        'validation_blocked',
        'changes_requested',
        'needs_review',
        'approved',
        'published',
        'rejected',
        'outcome_unknown',
      ].includes(event.state)
    )
      continue;
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO registry_email_outbox(id,kind,issuer,subject,recipient,submission_id,event_sequence,expected_state,state,created_at,updated_at)
      SELECT 'submission:'||e.sequence,'submission',s.submitter_issuer,s.submitter_subject,c.email,s.id,e.sequence,e.state,'queued',?,?
      FROM registry_submission_events e JOIN registry_submissions s ON s.id=e.submission_id
      JOIN registry_email_contacts c ON c.issuer=s.submitter_issuer AND c.subject=s.submitter_subject
      WHERE e.sequence=? AND s.state=e.state AND c.enabled=1 AND c.expires_at>?
      AND EXISTS(SELECT 1 FROM registry_publisher_memberships m WHERE m.publisher_id=s.publisher_id AND m.issuer=c.issuer AND m.subject=c.subject AND m.state='active')`,
        )
        .bind(now, now, event.sequence, now),
    );
    if (event.state === 'needs_review')
      statements.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO registry_email_outbox(id,kind,issuer,subject,recipient,submission_id,event_sequence,expected_state,state,created_at,updated_at)
      SELECT 'review:'||?||':'||c.issuer||':'||c.subject,'review',c.issuer,c.subject,c.email,?,?,'needs_review','queued',?,?
      FROM registry_reviewer_memberships m JOIN registry_email_contacts c ON c.issuer=m.issuer AND c.subject=m.subject
      WHERE m.state='active' AND c.enabled=1 AND c.expires_at>? AND NOT EXISTS
      (SELECT 1 FROM registry_submissions s JOIN registry_publisher_memberships p ON p.publisher_id=s.publisher_id WHERE s.id=? AND p.issuer=c.issuer AND p.subject=c.subject AND p.state='active')`,
          )
          .bind(
            event.sequence,
            event.submission_id,
            event.sequence,
            now,
            now,
            now,
            event.submission_id,
          ),
      );
  }
  statements.push(
    db
      .prepare('UPDATE registry_email_cursor SET sequence=MAX(sequence,?) WHERE id=1')
      .bind(events.results.at(-1)!.sequence),
  );
  await db.batch(statements);
}
