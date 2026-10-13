import { strict as assert } from 'node:assert';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createIdentity, validateIssuer } from '../src/auth/config.ts';
import { Browser, authorization, close, exchange, listen, provision, verifyLogin, verifyRecovery } from './protocol-support.ts';

test('configuration requires TLS except loopback and refuses weak secrets', () => {
  assert.equal(validateIssuer('https://id.example.test'), 'https://id.example.test');
  for (const invalid of ['http://id.lan', 'https://id.test/path', 'https://user:password@id.test', 'https://id.test/?token=x']) assert.throws(() => validateIssuer(invalid));
  assert.throws(() => createIdentity({ issuer: 'https://id.test', secret: 'weak', database: new DatabaseSync(':memory:') }));
});

test('real HTTP OIDC login rejects replay, bad PKCE, registration and excess grants', async () => {
  const database = new DatabaseSync(':memory:');
  const runtime = await listen(database);
  try {
    const { userId, clientId } = await provision(runtime.config);
    const browser = new Browser(runtime.config.issuer);
    await verifyLogin(browser, clientId, userId);
    const code = await authorization(browser, clientId);
    assert.equal((await exchange(browser, code, { code_verifier: 'x'.repeat(43) })).status, 401);
    assert.equal((await browser.request('/api/auth/oauth2/register', { client_name: 'unauthorized', redirect_uris: ['https://attacker.invalid/callback'] })).status, 403);
    assert.equal((await browser.request('/api/auth/sign-up/email', { name: 'Unauthorized', email: 'other@example.invalid', password: 'never-create-this-account' })).status, 404);
    assert.equal((await browser.request('/api/auth/token')).status, 404);
    const denied = await fetch(`${browser.issuer}/api/auth/oauth2/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: 'unissued', client_id: clientId }) });
    assert.equal(denied.status, 400);
    const session = await browser.request('/api/auth/get-session');
    assert.equal(session.status, 200);
    runtime.replace();
    assert.equal((await (await browser.request('/api/auth/get-session')).json()).user.id, userId);
    await browser.request('/api/auth/sign-out', {});
    assert.equal(await (await browser.request('/api/auth/get-session')).json(), null);
  } finally { await close(runtime.server); database.close(); }
});


test('Core API access is purpose-bound to an explicitly linked resource', async () => {
  const database = new DatabaseSync(':memory:');
  const resource = 'https://workspace.example.invalid';
  const runtime = await listen(database, resource);
  try {
    const { clientId } = await provision(runtime.config);
    const browser = new Browser(runtime.config.issuer);
    const code = await authorization(browser, clientId, { scope: 'openid branespace:connect', resource });
    const response = await exchange(browser, code, { resource });
    assert.equal(response.status, 200);
    const tokens = await response.json() as Record<string, string>;
    assert(tokens.access_token);
    const keys = createLocalJWKSet(await (await browser.request('/api/auth/jwks')).json());
    const verified = await jwtVerify(tokens.access_token, keys, { issuer: browser.issuer, audience: resource, algorithms: ['ES256'], typ: 'at+jwt' });
    assert.equal(verified.payload.client_id, clientId);
    assert.equal(verified.payload.scope, 'openid branespace:connect');
    assert.equal(typeof verified.payload.jti, 'string');
    assert.equal(Number(verified.payload.exp) - Number(verified.payload.iat), 300);
    assert(tokens.id_token);
    await assert.rejects(jwtVerify(tokens.id_token, keys, { issuer: browser.issuer, audience: resource, typ: 'at+jwt' }));
    await assert.rejects(jwtVerify(tokens.access_token, keys, { issuer: browser.issuer, audience: 'https://other.invalid', typ: 'at+jwt' }));
  } finally { await close(runtime.server); database.close(); }
});


test('operator recovery consumes the library token once and revokes existing sessions', async () => {
  const database = new DatabaseSync(':memory:');
  const runtime = await listen(database);
  try {
    await provision(runtime.config);
    await verifyRecovery(runtime.config);
  } finally { await close(runtime.server); database.close(); }
});
