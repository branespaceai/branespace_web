import { strict as assert } from 'node:assert';
import { createServer, type Server } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { toNodeHandler } from 'better-auth/node';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { createIdentity, identityOptions, type IdentityConfiguration } from '../src/auth/config.ts';
import { identityHandler } from '../src/http/handler.ts';

export const account = { name: 'Synthetic Operator', email: 'operator@example.invalid', password: randomBytes(32).toString('base64url') };
export const redirectUri = 'http://127.0.0.1:49152/oidc/callback';
export async function provision(config: IdentityConfiguration, callback = redirectUri) {
  const options = identityOptions(config, true);
  const plan = await getMigrations(options);
  await plan.runMigrations();
  const operator = betterAuth(options);
  const user = await operator.api.signUpEmail({ body: account });
  const session = await operator.api.signInEmail({ body: account, returnHeaders: true });
  const headers = new Headers({ cookie: session.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') });
  const client = await operator.api.adminCreateOAuthClient({ headers, body: {
    client_name: 'Disposable relying application', redirect_uris: [callback],
    application_type: 'native', token_endpoint_auth_method: 'none',
    scope: config.coreResource ? 'openid profile email branespace:connect' : 'openid profile email', grant_types: ['authorization_code'],
    response_types: ['code'], require_pkce: true, skip_consent: false,
  } });
  if (config.coreResource) {
    await operator.api.adminCreateOAuthResource({ headers, body: { identifier: config.coreResource, name: 'Core workspace API', accessTokenTtl: 300, signingAlgorithm: 'ES256', allowedScopes: ['openid', 'profile', 'email', 'branespace:connect'] } });
    await operator.api.adminLinkClientResource({ headers, params: { identifier: config.coreResource, client_id: client.client_id } });
  }
  return { userId: user.user.id, clientId: client.client_id };
}

export async function listen(database: IdentityConfiguration['database'], coreResource?: string) {
  const secret = randomBytes(48).toString('base64url');
  let handler: (request: Request) => Promise<Response> = async () => new Response(null, { status: 503 });
  const server = createServer(toNodeHandler((request) => handler(request)));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const issuer = `http://127.0.0.1:${address.port}`;
  const config = { database, issuer, secret, coreResource };
  let auth: ReturnType<typeof createIdentity> | undefined;
  handler = (request) => { auth ??= createIdentity(config); return identityHandler(auth)(request); };
  return { server, config, replace: () => { auth = undefined; } };
}
export async function close(server: Server) {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

export class Browser {
  cookie = '';
  readonly issuer: string;
  readonly transport: typeof fetch;
  constructor(issuer: string, transport: typeof fetch = fetch) { this.issuer = issuer; this.transport = transport; }
  async request(path: string, body?: Record<string, unknown>) {
    const url = new URL(path, this.issuer);
    const response = await this.transport(url, { redirect: 'manual', method: body ? 'POST' : 'GET',
      headers: { ...(this.cookie ? { Cookie: this.cookie } : {}), Origin: this.issuer, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    const cookies = response.headers.getSetCookie();
    if (cookies.length) this.cookie = cookies.map((value) => value.split(';')[0]).join('; ');
    return response;
  }
}
export async function authorization(browser: Browser, clientId: string, extra: Record<string, string> = {}) {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString('base64url');
  const state = randomBytes(24).toString('base64url');
  const nonce = randomBytes(24).toString('base64url');
  const query = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri,
    response_type: 'code', scope: 'openid profile email', code_challenge: challenge,
    code_challenge_method: 'S256', state, nonce, max_age: '0', ...extra });
  let response = await browser.request(`/api/auth/oauth2/authorize?${query}`);
  let result = response.status === 302 ? { url: response.headers.get('location')! } : await response.json() as { url: string };
  assert(result.url, 'authorization must return a redirect');
  let target = new URL(result.url, browser.issuer);
  if (target.pathname === '/sign-in') {
    response = await browser.request('/api/auth/sign-in/email', { ...account, oauth_query: target.search.slice(1) });
    assert.equal(response.status, 200, 'email login');
    result = await response.json() as { url: string };
    target = new URL(result.url, browser.issuer);
  }
  if (target.pathname === '/consent') {
    response = await browser.request('/api/auth/oauth2/consent', { accept: true, oauth_query: target.search.slice(1) });
    assert.equal(response.status, 200, 'consent');
    result = await response.json() as { url: string };
    target = new URL(result.url, browser.issuer);
  }
  assert.equal(target.origin + target.pathname, redirectUri);
  assert.equal(target.searchParams.get('state'), state);
  assert.equal(target.searchParams.get('error'), null);
  assert(target.searchParams.get('code'));
  return { verifier, nonce, code: target.searchParams.get('code')!, clientId };
}
export async function exchange(browser: Browser, input: Awaited<ReturnType<typeof authorization>>, overrides: Record<string, string> = {}) {
  return browser.transport(`${browser.issuer}/api/auth/oauth2/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: input.clientId,
      redirect_uri: redirectUri, code: input.code, code_verifier: input.verifier, ...overrides }),
  });
}
export async function verifyLogin(browser: Browser, clientId: string, expectedUser: string) {
  const discovery = await browser.request('/.well-known/openid-configuration');
  assert.equal(discovery.status, 200);
  const metadata = await discovery.json() as Record<string, unknown>;
  assert.equal(metadata.issuer, browser.issuer);
  assert.deepEqual(metadata.grant_types_supported, ['authorization_code']);
  assert(!(metadata.scopes_supported as string[]).includes('offline_access'));
  assert.equal(metadata.registration_endpoint, undefined);
  const authorizationCode = await authorization(browser, clientId);
  const tokenResponse = await exchange(browser, authorizationCode);
  assert.equal(tokenResponse.status, 200, 'code exchange');
  const tokens = await tokenResponse.json() as Record<string, string>;
  assert.equal(tokens.refresh_token, undefined);
  assert(tokens.id_token);
  const jwksResponse = await browser.request(String(metadata.jwks_uri));
  const jwks = await jwksResponse.json() as Parameters<typeof createLocalJWKSet>[0];
  const verified = await jwtVerify(tokens.id_token, createLocalJWKSet(jwks), {
    issuer: browser.issuer, audience: clientId, algorithms: ['ES256'],
  });
  assert.equal(verified.payload.sub, expectedUser);
  assert.equal(verified.payload.nonce, authorizationCode.nonce);
  assert.equal(typeof verified.payload.auth_time, 'number');
  assert.equal((await exchange(browser, authorizationCode)).status, 400, 'code replay rejected');
  await assert.rejects(jwtVerify(tokens.id_token, createLocalJWKSet(jwks), { issuer: `${browser.issuer}/other`, audience: clientId }));
  await assert.rejects(jwtVerify(tokens.id_token, createLocalJWKSet(jwks), { issuer: browser.issuer, audience: 'different-client' }));
  return { tokens, jwks };
}

export async function verifyRecovery(config: IdentityConfiguration, transport: typeof fetch = fetch) {
  const first = new Browser(config.issuer, transport);
  const second = new Browser(config.issuer, transport);
  await first.request('/api/auth/sign-in/email', account);
  await second.request('/api/auth/sign-in/email', account);
  const other = await (await second.request('/api/auth/get-session')).json();
  assert.equal((await first.request('/api/auth/revoke-session', { token: other.session.token })).status, 200);
  assert.equal(await (await second.request('/api/auth/get-session')).json(), null);
  await second.request('/api/auth/sign-in/email', account);
  let token: string | undefined;
  const operator = betterAuth(identityOptions(config, true, async (input) => { token = input.token; }));
  await operator.api.requestPasswordReset({ body: { email: account.email } });
  assert(token);
  const newPassword = randomBytes(32).toString('base64url');
  const outcomes = await Promise.allSettled([
    operator.api.resetPassword({ body: { token, newPassword } }),
    operator.api.resetPassword({ body: { token, newPassword } }),
  ]);
  assert.equal(outcomes.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(await (await first.request('/api/auth/get-session')).json(), null);
  assert.equal(await (await second.request('/api/auth/get-session')).json(), null);
  let rejected = await first.request('/api/auth/sign-in/email', account);
  if (rejected.status === 429) {
    // Production's upstream sign-in throttling remains enabled in container proof.
    await new Promise((resolve) => setTimeout(resolve, 11_000));
    rejected = await first.request('/api/auth/sign-in/email', account);
  }
  assert.equal(rejected.status, 401);
  assert.equal((await first.request('/api/auth/sign-in/email', { email: account.email, password: newPassword })).status, 200);
  assert.equal((await (await first.request('/api/auth/get-session')).json()).user.emailVerified, false);
  assert.equal((await first.request('/api/auth/request-password-reset', { email: account.email })).status, 404);
}

export async function confidentialLogin(browser: Browser, clientId: string, secret: string, redirect: string) {
  const verifier = randomBytes(32).toString('base64url'), nonce = randomUUID(), state = randomUUID();
  const challenge = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString('base64url');
  const query = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirect,
    scope: 'openid', code_challenge: challenge, code_challenge_method: 'S256', nonce, state, max_age: '0' });
  let response = await browser.request(`/api/auth/oauth2/authorize?${query}`);
  let target = new URL(response.status === 302 ? response.headers.get('location')! : (await response.json()).url, browser.issuer);
  if (target.pathname === '/sign-in') {
    response = await browser.request('/api/auth/sign-in/email', { ...account, oauth_query: target.search.slice(1) });
    assert.equal(response.status, 200); target = new URL((await response.json()).url, browser.issuer);
  }
  if (target.pathname === '/consent') {
    response = await browser.request('/api/auth/oauth2/consent', { accept: true, oauth_query: target.search.slice(1) });
    assert.equal(response.status, 200); target = new URL((await response.json()).url, browser.issuer);
  }
  if (target.searchParams.has('error')) return { error: target.searchParams.get('error'), status: response.status };
  assert.equal(target.origin + target.pathname, redirect); assert.equal(target.searchParams.get('state'), state);
  response = await browser.transport(`${browser.issuer}/api/auth/oauth2/token`, { method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({
      grant_type: 'authorization_code', client_id: clientId, client_secret: secret,
      redirect_uri: redirect, code: target.searchParams.get('code')!, code_verifier: verifier,
    }) });
  const result = await response.json();
  if (response.ok) {
    const keys = await (await browser.request('/api/auth/jwks')).json();
    const verified = await jwtVerify(result.id_token, createLocalJWKSet(keys), { issuer: browser.issuer, audience: clientId, algorithms: ['ES256'] });
    assert.equal(verified.payload.nonce, nonce);
    return { status: response.status, subject: verified.payload.sub };
  }
  return { status: response.status, error: result.error };
}

