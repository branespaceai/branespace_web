import { contact } from '../notifications/storage';
import type { RegistryEnv, WorkerExecutionContextLike } from '../../worker/env';
import { actor, isReviewer, requireFreshReview } from './auth';
import { approve } from './approval';
import { bodyBytes, jsonBody } from './body';
import {
  LICENSES,
  MAX_METADATA,
  MAX_UPLOAD,
  POLICY_VERSION,
  SubmissionError,
  exact,
  metadata,
  requireFact,
  text,
} from './policy';
import { memberSql, publicSubmission, SubmissionStore } from './storage';
import { packageBytes, quarantineKey, validateSubmission } from './validation';
import { hash } from '../../worker/publication_store';

const BASE = '/api/contributors/';
const headers = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
  vary: 'Cookie, Origin',
};
const reply = (value: unknown, status = 200) => Response.json(value, { status, headers });
export async function contributorRoutes(
  request: Request,
  env: RegistryEnv,
  context: WorkerExecutionContextLike,
): Promise<Response | undefined> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(BASE)) return;
  try {
    const current = await actor(request, env),
      store = new SubmissionStore(env);
    requireFact(!url.search, 'query_not_allowed');
    const path = url.pathname.slice(BASE.length),
      reviewer = await isReviewer(env, current);
    if (path === 'profile' && request.method === 'GET')
      return reply({
        publisher: await store.publisher(current),
        reviewer,
        policyVersion: POLICY_VERSION,
        licenses: LICENSES,
        maxPackageBytes: MAX_UPLOAD,
        registryId: env.REGISTRY_ID,
        notifications: await contact(env, current),
      });
    if (path === 'notifications' && request.method === 'POST') {
      const input = await jsonBody(request, 128);
      exact(input, 'enabled');
      requireFact(typeof input.enabled === 'boolean', 'invalid_notification_preference');
      requireFact(await contact(env, current), 'verified_email_required', 403);
      await env
        .REGISTRY_DB!.prepare(
          'UPDATE registry_email_contacts SET enabled=? WHERE issuer=? AND subject=?',
        )
        .bind(input.enabled ? 1 : 0, current.issuer, current.subject)
        .run();
      return reply({ notifications: await contact(env, current) });
    }
    if (path === 'profile' && request.method === 'POST') {
      if (env.REGISTRY_ID_EMAIL_SCOPE === 'enabled')
        requireFact(await contact(env, current), 'verified_email_required', 403);
      const input = await jsonBody(request, 1024);
      exact(input, 'displayName');
      return reply(await store.enroll(current, text(input.displayName, 128)), 201);
    }
    if (path === 'submissions' && request.method === 'GET')
      return reply({ items: (await store.list(current)).map(publicSubmission) });
    if (path === 'review' && request.method === 'GET') {
      requireFact(reviewer, 'reviewer_required', 403);
      return reply({ items: (await store.list(current, true)).map(publicSubmission) });
    }
    if (path === 'submissions' && request.method === 'POST') {
      const publisher = await store.publisher(current);
      requireFact(publisher, 'publisher_enrollment_required', 403);
      const input = metadata(await jsonBody(request, MAX_METADATA), publisher.id);
      return reply(publicSubmission(await store.create(current, publisher.id, input)), 201);
    }
    const match =
      /^submissions\/([a-f0-9]{32})(?:\/(upload|reconcile-upload|retry-validation|cancel|decision|package))?$/u.exec(
        path,
      );
    requireFact(match, 'route_not_found', 404);
    const row = await store.get(match[1]!);
    requireFact(row, 'submission_not_found', 404);
    const owns = await store.owns(current, row);
    requireFact(owns || reviewer, 'submission_not_found', 404);
    const action = match[2];
    if (!action && request.method === 'GET')
      return reply({ ...publicSubmission(row), history: await store.history(row.id) });
    if (action === 'package' && request.method === 'GET') {
      return new Response(await packageBytes(env, row), {
        headers: {
          ...headers,
          'content-type': 'application/octet-stream',
          'content-disposition': `attachment; filename="${row.package_sha256}.bspkg"`,
        },
      });
    }
    if (action === 'decision' && request.method === 'POST') {
      requireFact(reviewer, 'reviewer_required', 403);
      requireFreshReview(current);
      requireFact(!owns, 'self_review_forbidden', 403);
      const input = await jsonBody(request, 2048);
      exact(input, 'decision revision reason');
      requireFact(input.revision === row.revision, 'submission_changed', 409);
      requireFact(
        ['needs_review', 'validation_blocked'].includes(row.state),
        'submission_changed',
        409,
      );
      requireFact(
        ['approve', 'reject', 'changes_requested'].includes(String(input.decision)),
        'invalid_decision',
      );
      const reason = text(input.reason, 1024, true);
      if (input.decision === 'approve')
        return reply(publicSubmission(await approve(env, row, current, reason)));
      const next = input.decision === 'reject' ? 'rejected' : 'changes_requested';
      const changed = await store.transition(
        row,
        next,
        'reviewer',
        current.ref,
        {
          report: {
            ...JSON.parse(row.report_json ?? '{}'),
            reviewDecision: { decision: input.decision, reason },
          },
        },
        "AND EXISTS (SELECT 1 FROM registry_reviewer_memberships WHERE issuer=? AND subject=? AND state='active')",
        [current.issuer, current.subject],
      );
      return reply(publicSubmission(changed));
    }
    requireFact(owns, 'publisher_required', 403);
    if (action === 'upload' && request.method === 'PUT') {
      requireFact(row.state === 'draft', 'upload_requires_reconciliation', 409);
      requireFact(
        request.headers.get('content-type')?.split(';')[0] ===
          'application/vnd.branespace.plugin+zip',
        'package_content_type_required',
        415,
      );
      requireFact(env.PLUGIN_QUARANTINE?.put, 'quarantine_unavailable', 503);
      const raw = await bodyBytes(request, MAX_UPLOAD);
      requireFact(
        raw.length === row.package_size && (await hash(raw)) === row.package_sha256,
        'package_digest_mismatch',
      );
      const uploading = await store.transition(
        row,
        'uploading',
        'contributor',
        current.ref,
        {},
        'AND ' + memberSql,
      );
      try {
        await env.PLUGIN_QUARANTINE.put(quarantineKey(row), raw, {
          onlyIf: { etagDoesNotMatch: '*' },
          httpMetadata: { contentType: 'application/octet-stream', cacheControl: 'no-store' },
        });
        await packageBytes(env, uploading);
      } catch {
        return reply(
          {
            error: 'upload_outcome_unknown',
            submission: publicSubmission(uploading),
            action: 'reconcile-upload',
          },
          503,
        );
      }
      const uploaded = await store.transition(
        uploading,
        'uploaded',
        'contributor',
        current.ref,
        {},
        'AND ' + memberSql,
      );
      context.waitUntil(validateSubmission(env, row.id));
      return reply(publicSubmission(uploaded), 202);
    }
    if (action === 'reconcile-upload' && request.method === 'POST') {
      requireFact(row.state === 'uploading', 'submission_changed', 409);
      await packageBytes(env, row); // Read only: an uncertain upload is never repeated.
      const uploaded = await store.transition(
        row,
        'uploaded',
        'contributor',
        current.ref,
        {},
        'AND ' + memberSql,
      );
      context.waitUntil(validateSubmission(env, row.id));
      return reply(publicSubmission(uploaded), 202);
    }
    if (action === 'retry-validation' && request.method === 'POST') {
      requireFact(
        ['validation_blocked', 'uploaded', 'validating'].includes(row.state),
        'submission_changed',
        409,
      );
      requireFact(
        Date.now() - Date.parse(row.updated_at) > 300000 && row.revision < 30,
        'validation_retry_limited',
        429,
      );
      const queued = await store.transition(
        row,
        'uploaded',
        'contributor',
        current.ref,
        {},
        'AND ' + memberSql,
      );
      context.waitUntil(validateSubmission(env, row.id));
      return reply(publicSubmission(queued), 202);
    }
    if (action === 'cancel' && request.method === 'POST') {
      requireFact(
        !['publishing', 'published', 'outcome_unknown', 'rejected', 'cancelled'].includes(
          row.state,
        ),
        'submission_changed',
        409,
      );
      return reply(
        publicSubmission(
          await store.transition(
            row,
            'cancelled',
            'contributor',
            current.ref,
            {},
            'AND ' + memberSql,
          ),
        ),
      );
    }
    return reply({ error: 'method_not_allowed' }, 405);
  } catch (error) {
    return reply(
      { error: error instanceof SubmissionError ? error.code : 'contributor_service_unavailable' },
      error instanceof SubmissionError ? error.status : 503,
    );
  }
}
export async function resumeValidation(env: RegistryEnv): Promise<void> {
  if (env.REGISTRY_CONTRIBUTORS !== 'enabled' || !env.REGISTRY_DB) return;
  const pending = await env.REGISTRY_DB.prepare(
    "SELECT id FROM registry_submissions WHERE state='uploaded' ORDER BY updated_at LIMIT 1",
  ).first<{ id: string }>();
  if (pending) await validateSubmission(env, pending.id);
}
