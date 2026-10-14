import { refreshContact } from '../contributors/notifications/storage';
import type { RegistryEnv } from '../worker/env';
import { identityConfig, LOGIN_SECONDS, SESSION_SECONDS, now } from './config';
import { beginLogin, completeLogin, digest, randomSecret } from './protocol';
import { IdentityStore } from './storage';
import { cookie, cookieHeader, PENDING_COOKIE, SESSION_COOKIE, privateResponse } from './http';

export async function accountRoutes(
  request: Request,
  env: RegistryEnv,
): Promise<Response | undefined> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/account/')) return undefined;
  try {
    if (
      !env.REGISTRY_ID_ISSUER &&
      url.pathname === '/api/account/session' &&
      request.method === 'GET'
    ) {
      return privateResponse({ enabled: false, authenticated: false });
    }
    const config = identityConfig(env);
    if (url.origin !== config.origin) return privateResponse({ error: 'untrusted_origin' }, 400);
    const store = new IdentityStore(env.REGISTRY_DB!);
    const session = cookie(request, SESSION_COOKIE);
    if (request.method === 'GET' && url.pathname === '/api/account/session') {
      const account = session ? await store.current(await digest(session), config, now()) : null;
      return privateResponse({
        enabled: true,
        authenticated: !!account,
        ...(account
          ? { issuer: account.issuer, subject: account.subject, expiresAt: account.expires_at }
          : {}),
      });
    }
    if (request.method === 'GET' && url.pathname === '/api/account/callback') {
      const state = url.searchParams.get('state');
      const browser = cookie(request, PENDING_COOKIE);
      let repeated = false;
      url.searchParams.forEach((_value, key) => {
        if (url.searchParams.getAll(key).length !== 1) repeated = true;
      });
      if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state) || !browser || repeated) {
        return privateResponse({ error: 'login_unavailable' }, 400);
      }
      const pending = await store.consume(
        await digest(state),
        await digest(browser),
        config,
        now(),
      );
      if (!pending) return privateResponse({ error: 'login_unavailable' }, 400);
      const identity = await completeLogin(config, url, { state, ...pending });
      if (config.emailScope) await refreshContact(env, identity);
      if (session) await store.revoke(await digest(session));
      const next = randomSecret();
      await store.create(await digest(next), config, identity.subject, now() + SESSION_SECONDS);
      const headers = new Headers({ location: '/account' });
      headers.append('set-cookie', cookieHeader(PENDING_COOKIE, '', 0));
      headers.append('set-cookie', cookieHeader(SESSION_COOKIE, next, SESSION_SECONDS));
      return privateResponse(null, 303, headers);
    }
    if (request.method !== 'POST') return privateResponse({ error: 'method_not_allowed' }, 405);
    if (
      request.headers.get('origin') !== config.origin ||
      (request.headers.has('sec-fetch-site') &&
        request.headers.get('sec-fetch-site') !== 'same-origin')
    ) {
      return privateResponse({ error: 'untrusted_origin' }, 403);
    }
    if (url.pathname === '/api/account/logout') {
      if (session) await store.revoke(await digest(session));
      return privateResponse(null, 303, {
        location: '/account',
        'set-cookie': cookieHeader(SESSION_COOKIE, '', 0),
      });
    }
    if (url.pathname === '/api/account/login') {
      const login = await beginLogin(config);
      const browser = randomSecret();
      await store.clean(now());
      await store.start(
        await digest(login.state),
        await digest(browser),
        config,
        login.verifier,
        login.nonce,
        now() + LOGIN_SECONDS,
      );
      return privateResponse(null, 303, {
        location: login.authorization,
        'set-cookie': cookieHeader(PENDING_COOKIE, browser, LOGIN_SECONDS),
      });
    }
    return privateResponse({ error: 'endpoint_not_found' }, 404);
  } catch {
    // Provider responses can contain codes, tokens or personal data. Never log them.
    return privateResponse({ error: 'identity_unavailable' }, 503);
  }
}
