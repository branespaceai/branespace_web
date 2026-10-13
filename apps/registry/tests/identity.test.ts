import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { fixture, Browser, registryOrigin, issuer } from './identity-support.ts';
import { readAccountSession } from '../src/api/account.ts';

test('Account session failures resolve to a renderable state', async () => {
  for (const transport of [
    async () => new Response('private-error', { status: 503 }),
    async () => { throw new Error('connection failed'); },
    async () => new Response('not-json'),
    async () => Response.json({ enabled: true, authenticated: true, expiresAt: 'forever' }),
  ]) assert.deepEqual(await readAccountSession(transport), { status: 'unavailable' });
  assert.deepEqual(await readAccountSession(async () => Response.json({ enabled: true, authenticated: false })), { status: 'anonymous' });
  assert.deepEqual(await readAccountSession(async () => Response.json({ enabled: true, authenticated: true, expiresAt: 0 })), { status: 'anonymous' });
  const expiresAt = Math.floor(Date.now() / 1000) + 900;
  assert.deepEqual(await readAccountSession(async () => Response.json({ enabled: true, authenticated: true, expiresAt })), { status: 'authenticated', expiresAt });
});

for (const kind of ['node', 'worker'] as const) test(`Registry HTTPS callback and D1 session against ${kind} ID`, { timeout: 60_000 }, async () => {
  const runtime = await fixture(kind);
  try {
    const browser = new Browser(runtime.transport);
    const callback = await browser.login();
    const unbound = await runtime.transport(callback);
    assert.equal(unbound.status, 400, 'Callback requires initiating browser cookie');
    const results = await Promise.all([browser.request(callback), browser.request(callback)]);
    assert.deepEqual(results.map((response) => response.status).sort(), [303, 400], 'Exactly one callback wins');
    const success = results.find((response) => response.status === 303)!;
    assert.equal(success.headers.get('access-control-allow-origin'), null);
    for (const cookie of success.headers.getSetCookie()) {
      assert(cookie.includes('Secure')); assert(cookie.includes('HttpOnly')); assert(cookie.includes('SameSite=Lax')); assert(!cookie.includes('Domain='));
    }
    let response = await browser.request(`${registryOrigin}/api/account/session`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const session = await response.json();
    assert.deepEqual(session, { enabled: true, authenticated: true, issuer, subject: runtime.userId, expiresAt: session.expiresAt });
    assert(session.expiresAt <= Math.floor(Date.now() / 1000) + 900);
    const stored = await runtime.registryDb.prepare('SELECT * FROM registry_app_sessions').all();
    assert.equal(stored.results.length, 1);
    assert.equal(stored.results[0]!.session_hash.toString().length, 64);
    await runtime.restart();
    assert.equal((await (await browser.request(`${registryOrigin}/api/account/session`)).json()).authenticated, true, 'Registry session survives Worker restart');
    response = await browser.request(`${registryOrigin}/api/account/logout`, { method: 'POST', headers: { origin: 'https://attacker.example.invalid' } });
    assert.equal(response.status, 403);
    const saved = new Map(browser.cookies.get(registryOrigin));
    response = await browser.request(`${registryOrigin}/api/account/logout`, { method: 'POST', headers: { origin: registryOrigin } });
    assert.equal(response.status, 303);
    browser.cookies.set(registryOrigin, saved);
    assert.equal((await (await browser.request(`${registryOrigin}/api/account/session`)).json()).authenticated, false, 'Copied cookie is revoked');
    response = await browser.request(`${registryOrigin}/api/publisher/releases`, { method: 'POST' });
    assert.equal(response.status, 501, 'Publishing remains disabled');
  } finally { await runtime.close(); }
});

test('Registry rejects stale, corrupt and confused login proofs without provider disclosure', { timeout: 60_000 }, async () => {
  const runtime = await fixture('node');
  try {
    const browser = new Browser(runtime.transport);
    let callback = await browser.login();
    await runtime.registryDb.prepare('UPDATE registry_login_requests SET expires_at=0').run();
    assert.equal((await browser.request(callback)).status, 400);
    callback = await browser.login();
    await runtime.registryDb.prepare("UPDATE registry_login_requests SET expires_at='forever'").run();
    assert.equal((await browser.request(callback)).status, 503, 'Corrupt pending expiry fails closed');
    assert.equal((await browser.request(callback)).status, 400, 'Corrupt pending row is consumed');
    callback = await browser.login();
    await runtime.registryDb.prepare('UPDATE registry_login_requests SET expires_at=?').bind(Math.floor(Date.now() / 1000) + 3600).run();
    assert.equal((await browser.request(callback)).status, 503, 'Distant-future pending expiry fails closed');
    callback = await browser.login();
    await runtime.registryDb.prepare('UPDATE registry_login_requests SET nonce=?').bind('D'.repeat(43)).run();
    let response = await browser.request(callback);
    assert.equal(response.status, 503);
    assert.equal((await browser.request(callback)).status, 400, 'Failed exchange is consumed, never retried');
    callback = await browser.login();
    runtime.faults.badSignature = true;
    response = await browser.request(callback);
    assert.equal(response.status, 503, 'Tampered signature rejected');
    runtime.faults.badSignature = false;
    runtime.faults.issuerMismatch = true;
    response = await browser.request(`${registryOrigin}/api/account/login`, { method: 'POST', headers: { origin: registryOrigin } });
    assert.equal(response.status, 503, 'Discovery issuer mismatch rejected');
    runtime.faults.issuerMismatch = false;
    runtime.faults.unavailable = true;
    response = await browser.request(`${registryOrigin}/api/account/login`, { method: 'POST', headers: { origin: registryOrigin } });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    assert.deepEqual(await response.json(), { error: 'identity_unavailable' });
    runtime.faults.unavailable = false;
    callback = await browser.login();
    assert.equal((await browser.request(callback)).status, 303);
    await runtime.registryDb.prepare("UPDATE registry_app_sessions SET expires_at='forever'").run();
    assert.equal((await browser.request(`${registryOrigin}/api/account/session`)).status, 503, 'Corrupt session expiry fails closed');
    await runtime.registryDb.prepare('UPDATE registry_app_sessions SET expires_at=0').run();
    assert.equal((await (await browser.request(`${registryOrigin}/api/account/session`)).json()).authenticated, false);
    response = await browser.request(`${registryOrigin}/api/account/login`, { method: 'GET' });
    assert.equal(response.status, 405);
    response = await browser.request(`${registryOrigin}/api/account/login`, { method: 'POST' });
    assert.equal(response.status, 403);
  } finally { await runtime.close(); }
});
