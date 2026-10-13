import type { RegistryEnv } from '../../worker/env';
import type { AccountSession } from '../../identity/storage';
import { IdentityStore } from '../../identity/storage';
import { identityConfig, now, SESSION_SECONDS } from '../../identity/config';
import { digest } from '../../identity/protocol';
import { cookie, SESSION_COOKIE } from '../../identity/http';
import { requireFact } from './policy';
export type Actor = AccountSession & { ref: string };
export async function actor(request: Request, env: RegistryEnv): Promise<Actor> {
  requireFact(env.REGISTRY_CONTRIBUTORS === 'enabled', 'contributors_unavailable', 503);
  const config = identityConfig(env);
  requireFact(new URL(request.url).origin === config.origin, 'untrusted_origin', 403);
  if (!['GET', 'HEAD'].includes(request.method))
    requireFact(
      request.headers.get('origin') === config.origin &&
        (!request.headers.has('sec-fetch-site') ||
          request.headers.get('sec-fetch-site') === 'same-origin'),
      'untrusted_origin',
      403,
    );
  const session = cookie(request, SESSION_COOKIE);
  requireFact(session, 'sign_in_required', 401);
  const account = await new IdentityStore(env.REGISTRY_DB!).current(
    await digest(session),
    config,
    now(),
  );
  requireFact(account, 'sign_in_required', 401);
  return { ...account, ref: await digest(account.issuer + '\0' + account.subject) };
}
export async function isReviewer(env: RegistryEnv, current: Actor): Promise<boolean> {
  return !!(await env
    .REGISTRY_DB!.prepare(
      "SELECT 1 AS admitted FROM registry_reviewer_memberships WHERE issuer=? AND subject=? AND state='active'",
    )
    .bind(current.issuer, current.subject)
    .first());
}
export function requireFreshReview(current: Actor): void {
  requireFact(now() - (current.expires_at - SESSION_SECONDS) <= 300, 'fresh_sign_in_required', 401);
}
