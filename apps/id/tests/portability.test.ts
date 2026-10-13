import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { Browser, close, listen, provision, verifyLogin, verifyRecovery } from './protocol-support.ts';
import { postgresConfiguration } from '../src/runtimes/node/database.ts';
import type { IdentityConfiguration } from '../src/auth/config.ts';

test('PostgreSQL namespace retains account, keys and session across auth restart', { skip: !process.env.ID_TEST_DATABASE_URL_FILE }, async () => {
  const url = (await readFile(process.env.ID_TEST_DATABASE_URL_FILE!, 'utf8')).trim();
  const admin = new pg.Pool(postgresConfiguration(url, { mode: 'loopback-development' }));
  const schema = `id_proof_${randomBytes(8).toString('hex')}`;
  await admin.query(`CREATE SCHEMA "${schema}"`);
  const database = new pg.Pool({ ...postgresConfiguration(url, { mode: 'loopback-development' }), options: `-c search_path=${schema}` });
  const runtime = await listen(database);
  try {
    await database.query(await readFile('migrations/postgres/0001_identity.sql', 'utf8'));
    const { userId, clientId } = await provision(runtime.config);
    const browser = new Browser(runtime.config.issuer);
    const first = await verifyLogin(browser, clientId, userId);
    runtime.replace();
    assert.equal((await (await browser.request('/api/auth/get-session')).json()).user.id, userId);
    const second = await verifyLogin(browser, clientId, userId);
    assert.deepEqual(second.jwks, first.jwks);
    await verifyRecovery(runtime.config);
  } finally {
    await close(runtime.server); await database.end();
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`); await admin.end();
  }
});

test('compiled Worker uses native D1 through workerd for the same OIDC flow', async () => {
  const state = await mkdtemp(join(tmpdir(), 'braneid-d1-proof-'));
  const issuer = 'https://id-worker.example.invalid';
  const secret = randomBytes(48).toString('base64url');
  const options = convertV4MiniflareOptions({ modules: true, scriptPath: 'dist/worker/index.mjs', compatibilityDate: '2026-08-05',
    compatibilityFlags: ['nodejs_compat'], d1Databases: ['ID_DB'], resourcePersistencePath: state,
    bindings: { ID_ISSUER: issuer, ID_SECRET: secret }, telemetry: { enabled: false } });
  let worker = new Miniflare(options);
  try {
    const database = await worker.getD1Database('ID_DB');
    await database.exec((await readFile('migrations/d1/0001_identity.sql', 'utf8')).split('\n').filter((line) => line.trim() && !line.startsWith('--')).join('\n'));
    const { userId, clientId } = await provision({ issuer, secret, database: database as IdentityConfiguration['database'] });
    const transport: typeof fetch = (input, init) => worker.dispatchFetch(String(input), init as Parameters<Miniflare['dispatchFetch']>[1]) as unknown as Promise<Response>;
    const browser = new Browser(issuer, transport);
    const first = await verifyLogin(browser, clientId, userId);
    await worker.dispose();
    worker = new Miniflare(options);
    assert.equal((await (await browser.request('/api/auth/get-session')).json()).user.id, userId);
    const second = await verifyLogin(browser, clientId, userId);
    assert.deepEqual(second.jwks, first.jwks);
    await verifyRecovery({ issuer, secret, database: await worker.getD1Database('ID_DB') as IdentityConfiguration['database'] }, transport);
  } finally { await worker.dispose(); await rm(state, { recursive: true, force: true }); }
});
