import { strict as assert } from 'node:assert';
import { randomBytes, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { betterAuth } from 'better-auth';
import { identityOptions } from '../src/auth/config.ts';
import { account, Browser, close, listen, provision, redirectUri, verifyLogin } from './protocol-support.ts';

const claims = JSON.stringify({ userinfo: { email: { essential: true }, email_verified: { essential: true } } });
function requestQuery(clientId: string) {
  const verifier = randomBytes(32).toString('base64url');
  return new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri,
    response_type: 'code', scope: 'openid', prompt: 'consent',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256', state: randomBytes(24).toString('base64url'),
    nonce: randomBytes(24).toString('base64url') });
}
async function unsupported(response: Response) {
  assert.equal(response.status, 400);
  assert.equal(response.headers.get('location'), null);
  const body = await response.json() as { code?: string; message?: string };
  assert.equal(body.code, 'UNSUPPORTED_CLAIMS_REQUEST');
  assert.equal(body.message, 'This identity deployment supports scope-based consent only.');
  assert(!JSON.stringify(body).includes('email_verified'));
  assert.equal(response.headers.get('cache-control'), 'no-store');
}

test('scope-only consent rejects the hidden email claims on GET and POST before login', async () => {
  const database = new DatabaseSync(':memory:');
  const runtime = await listen(database);
  try {
    const { clientId, userId } = await provision(runtime.config);
    const browser = new Browser(runtime.config.issuer);
    const query = requestQuery(clientId);
    query.set('claims', claims);
    await unsupported(await browser.request(`/api/auth/oauth2/authorize?${query}`));
    await unsupported(await fetch(`${browser.issuer}/api/auth/oauth2/authorize`, {
      method: 'POST', redirect: 'manual', headers: { Origin: browser.issuer,
        Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: query,
    }));
    for (const path of ['/.well-known/openid-configuration', '/.well-known/oauth-authorization-server']) {
      const discovery = await (await browser.request(path)).json();
      assert.equal(discovery.claims_parameter_supported, false);
      assert.equal((await browser.request(`/api/auth${path}`)).status, 404);
    }
    assert.equal(await (await browser.request('/api/auth/get-session')).json(), null);
    assert.equal(database.prepare('SELECT count(*) AS n FROM oauthConsent').get()!.n, 0);
    // Ordinary scope consent still supports the actual full login/code/token path.
    await verifyLogin(browser, clientId, userId);
  } finally { await close(runtime.server); database.close(); }
});

test('signed claims continuations issued before the restriction cannot grant hidden data', async () => {
  const database = new DatabaseSync(':memory:');
  const runtime = await listen(database);
  try {
    const { clientId } = await provision(runtime.config);
    const browser = new Browser(runtime.config.issuer);
    // Model a request already signed by the same provider before this policy
    // existed; use its actual implementation, never construct our own signature.
    const legacy = betterAuth({ ...identityOptions(runtime.config), hooks: undefined });
    const query = requestQuery(clientId);
    query.set('claims', claims);
    async function legacyPrompt() {
      const response = await legacy.handler(new Request(`${browser.issuer}/api/auth/oauth2/authorize?${query}`, {
        headers: { Origin: browser.issuer, Accept: 'application/json', Cookie: browser.cookie },
      }));
      assert.equal(response.status, 200);
      return new URL((await response.json() as { url: string }).url, browser.issuer);
    }
    const login = await legacyPrompt();
    assert.equal(login.pathname, '/sign-in');
    await unsupported(await browser.request('/api/auth/sign-in/email', { ...account, oauth_query: login.search.slice(1) }));
    assert.equal(await (await browser.request('/api/auth/get-session')).json(), null);
    assert.equal((await browser.request('/api/auth/sign-in/email', account)).status, 200);
    const consent = await legacyPrompt();
    assert.equal(consent.pathname, '/consent');
    await unsupported(await browser.request('/api/auth/oauth2/consent', { accept: true, oauth_query: consent.search.slice(1) }));
    await unsupported(await browser.request('/api/auth/oauth2/continue', { postLogin: true, oauth_query: consent.search.slice(1) }));
    assert.equal(database.prepare('SELECT count(*) AS n FROM oauthConsent').get()!.n, 0);
  } finally { await close(runtime.server); database.close(); }
});

test('ordinary signed consent continues to reject client and scope tampering', async () => {
  const database = new DatabaseSync(':memory:');
  const runtime = await listen(database);
  try {
    const { clientId } = await provision(runtime.config);
    const browser = new Browser(runtime.config.issuer);
    await browser.request('/api/auth/sign-in/email', account);
    const response = await browser.request(`/api/auth/oauth2/authorize?${requestQuery(clientId)}`);
    const target = new URL((await response.json() as { url: string }).url, browser.issuer);
    assert.equal(target.pathname, '/consent');
    for (const field of ['client_id', 'scope']) {
      const mutated = new URLSearchParams(target.search);
      mutated.set(field, field === 'scope' ? 'openid email' : 'unregistered-client');
      const rejected = await browser.request('/api/auth/oauth2/consent', { accept: true, oauth_query: mutated.toString() });
      assert.equal(rejected.status, 400);
      assert.equal((await rejected.json()).error, 'invalid_signature');
    }
    assert.equal(database.prepare('SELECT count(*) AS n FROM oauthConsent').get()!.n, 0);
    assert.equal((await browser.request('/api/auth/oauth2/consent', { accept: true, oauth_query: target.search.slice(1) })).status, 200);
  } finally { await close(runtime.server); database.close(); }
});
