import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { createLocalJWKSet, decodeProtectedHeader, jwtVerify } from 'jose';
import { createIdentity, identityOptions, type IdentityConfiguration } from '../src/auth/config.ts';
import { readIdentitySecret } from '../src/auth/secrets.ts';
import { recoveryAdapter, recoveryConfiguration } from '../src/recovery/evidence.ts';
import { recoveryFixture } from './recovery-fixture.ts';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import { operateIdentity } from '../src/auth/operator.ts';
import { postgresConfiguration } from '../src/runtimes/node/database.ts';
import { postgresTlsFixture } from './postgres-tls-fixture.ts';
import { account, authorization, Browser, close, exchange, listen, redirectUri, provision, verifyLogin, confidentialLogin } from './protocol-support.ts';

const day = 24 * 60 * 60;
const resource = 'https://workspace.example.invalid';
interface KeyRow { id: string; createdAt: string | number | Date; expiresAt: string | number | Date | null; privateKey: string }
interface KeyStorage {
  rows(): Promise<KeyRow[]>;
  expire(id: string, at: Date): Promise<void>;
  restart(): Promise<void>;
}

async function exerciseRotation(config: IdentityConfiguration, browser: Browser, storage: KeyStorage) {
  const user = await operateIdentity(config, 'create-account', account);
  const client = await operateIdentity(config, 'create-client', account,
    { client_name: 'Key rotation relying app', redirect_uris: [redirectUri], purpose: 'core' });
  assert('accountId' in user && 'clientId' in client);
  assert.equal(typeof client.clientId, 'string');
  const clientId = client.clientId!;
  const issue = async (identity = true) => {
    const code = await authorization(browser, clientId, { scope: identity ? 'openid branespace:connect' : 'branespace:connect', resource });
    const response = await exchange(browser, code, { resource });
    assert.equal(response.status, 200, 'Core code exchange must work after signing-key expiry');
    return { tokens: await response.json() as Record<string, string>, nonce: code.nonce, identity };
  };
  const jwks = async () => {
    const response = await browser.request('/api/auth/jwks');
    assert.equal(response.status, 200);
    const value = await response.json() as Parameters<typeof createLocalJWKSet>[0];
    for (const key of value.keys) assert(!Object.hasOwn(key, 'd'), 'JWKS must contain public keys only');
    return value;
  };
  const verify = async (issued: Awaited<ReturnType<typeof issue>>, keys: Awaited<ReturnType<typeof jwks>>) => {
    const resolver = createLocalJWKSet(keys);
    const access = await jwtVerify(issued.tokens.access_token!, resolver,
      { issuer: config.issuer, audience: resource, algorithms: ['ES256'], typ: 'at+jwt' });
    assert.equal(access.payload.sub, user.accountId);
    if (issued.identity) {
      const identity = await jwtVerify(issued.tokens.id_token!, resolver,
        { issuer: config.issuer, audience: clientId, algorithms: ['ES256'] });
      assert.equal(identity.payload.sub, user.accountId);
      assert.equal(identity.payload.nonce, issued.nonce);
    } else { assert.equal(issued.tokens.id_token, undefined); }
    assert.equal(access.payload.client_id, clientId);
    assert.equal(Number(access.payload.exp) - Number(access.payload.iat), 300);
    await assert.rejects(jwtVerify(issued.tokens.access_token!, resolver,
      { issuer: `${config.issuer}/wrong`, audience: resource, algorithms: ['ES256'] }));
    await assert.rejects(jwtVerify(issued.tokens.access_token!, resolver,
      { issuer: config.issuer, audience: clientId, algorithms: ['ES256'] }));
  };
  const first = await issue();
  const oldKid = decodeProtectedHeader(first.tokens.access_token!).kid!;
  await verify(first, await jwks());
  // Only the disposable fixture changes the timestamp. The signing, encryption,
  // key selection and public JWKS behavior are the actual library/runtime paths.
  await storage.expire(oldKid, new Date(Date.now() - 1_000));
  const rotationStartedAt = Date.now();
  const second = await issue(false);
  const rotationFinishedAt = Date.now();
  const newKid = decodeProtectedHeader(second.tokens.access_token!).kid!;
  assert.notEqual(newKid, oldKid);
  const overlap = await jwks();
  assert(overlap.keys.some((key) => key.kid === oldKid), 'old tokens retain verification overlap');
  await verify(first, overlap);
  await verify(second, overlap);
  const newKey = (await storage.rows()).find((key) => key.id === newKid)!;
  assert(newKey.expiresAt !== null, 'new signing keys must have a bounded lifetime');
  // The issuer sets expiry before the adapter timestamps the stored row.
  const issuedAt = new Date(newKey.expiresAt).getTime() - 30 * day * 1_000;
  const createdAt = new Date(newKey.createdAt).getTime();
  assert(issuedAt >= rotationStartedAt && issuedAt <= rotationFinishedAt, 'new keys receive the configured lifetime');
  assert(createdAt >= rotationStartedAt && createdAt <= rotationFinishedAt, 'new keys are stored during issuance');
  assert(!Object.hasOwn(JSON.parse(newKey.privateKey), 'd'), 'stored private key remains encrypted');
  await storage.restart();
  const session = await browser.request('/api/auth/get-session');
  assert.equal((await session.json()).user.id, user.accountId);
  const third = await issue();
  assert.equal(decodeProtectedHeader(third.tokens.access_token!).kid, newKid, 'restart keeps the active key');
  await verify(third, await jwks());
  const concurrentCodes = [];
  for (let index = 0; index < 4; index++) {
    concurrentCodes.push(await authorization(browser, clientId, { scope: 'openid branespace:connect', resource }));
  }
  await storage.expire(newKid, new Date(Date.now() - 1_000));
  const concurrent = await Promise.all(concurrentCodes.map(async (code) => {
    const response = await exchange(browser, code, { resource });
    assert.equal(response.status, 200, 'concurrent first use after expiry must issue a verifiable token');
    return { tokens: await response.json() as Record<string, string>, nonce: code.nonce, identity: true };
  }));
  const concurrentKeys = await jwks();
  for (const issued of concurrent) {
    assert.notEqual(decodeProtectedHeader(issued.tokens.access_token!).kid, newKid);
    await verify(issued, concurrentKeys);
  }
  await verify(third, concurrentKeys);
  await storage.expire(oldKid, new Date(Date.now() - (30 * day + 1) * 1_000));
  const retired = await jwks();
  assert(!retired.keys.some((key) => key.kid === oldKid), 'grace-expired keys leave the published JWKS');
  await assert.rejects(jwtVerify(first.tokens.access_token!, createLocalJWKSet(retired),
    { issuer: config.issuer, audience: resource, algorithms: ['ES256'] }), { code: 'ERR_JWKS_NO_MATCHING_KEY' });
  await verify(third, retired);
}

test('Node fast protocol fixture rotates signing keys without losing Core identity', async () => {
  const database = new DatabaseSync(':memory:');
  const runtime = await listen(database, resource);
  try {
    database.exec(await readFile('migrations/d1/0001_identity.sql', 'utf8'));
    await exerciseRotation(runtime.config, new Browser(runtime.config.issuer), {
      rows: async () => database.prepare('SELECT * FROM jwks').all() as unknown as KeyRow[],
      expire: async (id, at) => { database.prepare('UPDATE jwks SET expiresAt = ? WHERE id = ?').run(at.toISOString(), id); },
      restart: async () => { runtime.replace(); },
    });
  } finally { await close(runtime.server); database.close(); }
});

test('PostgreSQL TLS rotates signing keys through real OIDC and retains them across restart',
  { skip: process.env.ID_TEST_DOCKER_TLS !== '1' }, async () => {
    const fixture = await postgresTlsFixture();
    const database = new pg.Pool(postgresConfiguration(fixture.connectionString,
      { certificateAuthority: fixture.certificateAuthority }));
    const runtime = await listen(database, resource);
    try {
      await database.query(await readFile('migrations/postgres/0001_identity.sql', 'utf8'));
      await exerciseRotation(runtime.config, new Browser(runtime.config.issuer), {
        rows: async () => (await database.query('SELECT * FROM jwks')).rows,
        expire: async (id, at) => { await database.query('UPDATE jwks SET "expiresAt" = $1 WHERE id = $2', [at, id]); },
        restart: async () => { runtime.replace(); },
      });
    } finally { await close(runtime.server); await database.end(); await fixture.cleanup(); }
  });

test('compiled Worker/native D1 rotates signing keys and retains the same principal on restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'braneid-rotation-d1-'));
  const issuer = 'https://id-rotation.example.invalid';
  const secret = randomBytes(48).toString('base64url');
  const options = convertV4MiniflareOptions({ modules: true, scriptPath: 'dist/worker/index.mjs',
    compatibilityDate: '2026-08-05', compatibilityFlags: ['nodejs_compat'],
    d1Databases: ['ID_DB'], resourcePersistencePath: directory, telemetry: { enabled: false },
    bindings: { ID_ISSUER: issuer, ID_SECRET: secret, ID_CORE_RESOURCE: resource } });
  let worker = new Miniflare(options);
  try {
    let database = await worker.getD1Database('ID_DB');
    await database.exec((await readFile('migrations/d1/0001_identity.sql', 'utf8'))
      .split('\n').filter((line) => line.trim() && !line.startsWith('--')).join('\n'));
    const config = { issuer, secret, coreResource: resource, database: database as IdentityConfiguration['database'] };
    const transport: typeof fetch = (input, init) => worker.dispatchFetch(String(input),
      init as Parameters<Miniflare['dispatchFetch']>[1]) as unknown as Promise<Response>;
    await exerciseRotation(config, new Browser(issuer, transport), {
      rows: async () => (await database.prepare('SELECT * FROM jwks').all<KeyRow>()).results,
      expire: async (id, at) => { await database.prepare('UPDATE jwks SET expiresAt = ? WHERE id = ?').bind(at.toISOString(), id).run(); },
      restart: async () => { await worker.dispose(); worker = new Miniflare(options); database = await worker.getD1Database('ID_DB'); },
    });
  } finally { await worker.dispose(); await rm(directory, { recursive: true, force: true }); }
});


test('explicit ID key configuration rejects ambiguous keys and excludes ambient library secrets', async () => {
  const current = randomBytes(48).toString('base64url'), previous = randomBytes(48).toString('base64url');
  const value = { format: 'braneid-keys-v1', keys: [{ version: 2, value: current }, { version: 1, value: previous }] };
  assert.equal(readIdentitySecret(current).secrets[0]!.version, 0);
  assert.equal(readIdentitySecret(JSON.stringify(value)).secrets.length, 2);
  for (const invalid of [{ ...value, keys: [] }, { ...value, keys: [value.keys[0], value.keys[0]] },
    { ...value, keys: [{ version: 1, value: current }, { version: 2, value: current }] },
    { ...value, keys: [{ version: -1, value: current }] }, { ...value, legacy: 'short' },
    { ...value, extra: true }, { ...value, keys: [{ version: 1, value: 'short' }] }]) {
    assert.throws(() => readIdentitySecret(JSON.stringify(invalid)));
  }
  const database = new DatabaseSync(':memory:');
  const ambient = process.env.BETTER_AUTH_SECRETS;
  try {
    process.env.BETTER_AUTH_SECRETS = 'malformed-unrelated-host-value';
    const config = { issuer: 'https://id-keys.example.invalid', secret: current, database };
    const context = await createIdentity(config).$context;
    assert(context.secret === current, 'ambient key selection cannot override explicit ID custody');
    const before = await recoveryConfiguration(config, { runtime: 'fixture' });
    const changed = await recoveryConfiguration({ ...config, ...readIdentitySecret(JSON.stringify(value)) }, { runtime: 'fixture' });
    assert.notEqual(before, changed, 'restoration evidence binds the complete resolved key set');
    assert(identityOptions(config).secrets.length === 1);
  } finally {
    if (ambient === undefined) delete process.env.BETTER_AUTH_SECRETS; else process.env.BETTER_AUTH_SECRETS = ambient;
    database.close();
  }
});

for (const kind of ['postgres', 'd1'] as const) test(`compiled ${kind} rotates its encryption secret with resumable key rewrapping and stable identities`, {
  timeout: 90_000, skip: kind === 'postgres' && process.env.ID_TEST_DOCKER_TLS !== '1',
}, async () => {
  const fixture = await recoveryFixture(kind);
  try {
    const oldSecret = fixture.config().secret, nextSecret = randomBytes(48).toString('base64url');
    const { clientId, userId } = await provision(fixture.config());
    await fixture.start();
    const browser = new Browser(fixture.issuer, fixture.transport);
    const first = await verifyLogin(browser, clientId, userId);
    const callback = 'https://registry-rotation.example.invalid/callback';
    const confidential = await operateIdentity(fixture.config(), 'create-client', account,
      { client_name: 'Registry encryption-rotation proof', redirect_uris: [callback], purpose: 'identity' });
    assert('clientId' in confidential && typeof confidential.clientId === 'string' && typeof confidential.clientSecret === 'string');
    assert.equal((await confidentialLogin(browser, confidential.clientId, confidential.clientSecret, callback)).subject, userId);
    const adapter = await recoveryAdapter(fixture.config());
    const keys = () => adapter.findMany<Record<string, unknown> & { id: string; privateKey: string }>({ model: 'jwks', sortBy: { field: 'id', direction: 'asc' } });
    const initial = (await keys())[0]!;
    await adapter.update({ model: 'jwks', where: [{ field: 'id', value: initial.id }], update: { expiresAt: new Date(Date.now() - 1_000) } });
    await verifyLogin(browser, clientId, userId);
    const pending = await authorization(browser, clientId);
    // Include an existing library bare-hex key, as well as a versioned key.
    const oldContext = await createIdentity(fixture.config()).$context;
    const clear = await symmetricDecrypt({ key: oldContext.secretConfig, data: JSON.parse(initial.privateKey) });
    await adapter.update({ model: 'jwks', where: [{ field: 'id', value: initial.id }],
      update: { privateKey: JSON.stringify(await symmetricEncrypt({ key: oldSecret, data: clear })) } });
    const before = await keys(); assert.equal(before.length, 2);
    const publicBefore = await (await browser.request('/api/auth/jwks')).json();
    const overlap = JSON.stringify({ format: 'braneid-keys-v1', keys: [{ version: 2, value: nextSecret }, { version: 0, value: oldSecret }], legacy: oldSecret });
    const retired = JSON.stringify({ format: 'braneid-keys-v1', keys: [{ version: 2, value: nextSecret }] });
    await fixture.secrets(overlap); await fixture.start('closed');
    await assert.rejects(fixture.operator('rewrap-keys', {}, { ID_MAINTENANCE: undefined }));
    await fixture.secrets(retired);
    await assert.rejects(fixture.operator('rewrap-keys', {}), 'dropping old keys before rewrapping must fail');
    assert(JSON.stringify(await keys()) === JSON.stringify(before), 'unreadable ciphertext is rejected before any write');
    await fixture.secrets(overlap);
    const originalClient = await adapter.findOne<{ subjectType?: string }>({ model: 'oauthClient', where: [{ field: 'clientId', value: clientId }] });
    await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: clientId }], update: { subjectType: 'pairwise' } });
    await assert.rejects(fixture.operator('rewrap-keys', {}), 'secret-derived pairwise identities need a separate rotation policy');
    assert(JSON.stringify(await keys()) === JSON.stringify(before));
    await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: clientId }], update: { subjectType: originalClient?.subjectType ?? null } });
    await fixture.rewrapFault(before[1]!.id);
    await assert.rejects(fixture.operator('rewrap-keys', {}));
    const partial = await keys();
    assert.equal(partial.filter((row) => JSON.parse(row.privateKey).startsWith('$ba$2$')).length, 1);
    assert.equal((await browser.request('/api/auth/get-session')).status, 503, 'interrupted rotation cannot reopen maintenance');
    await fixture.rewrapFault();
    assert.deepEqual(await fixture.operator('rewrap-keys', {}), { encryptionKeysRewrapped: true });
    const rewrapped = await keys();
    assert(rewrapped.every((row) => JSON.parse(row.privateKey).startsWith('$ba$2$')));
    assert.deepEqual(rewrapped.map(({ privateKey: _private, ...row }) => row), before.map(({ privateKey: _private, ...row }) => row));
    assert.deepEqual(await fixture.operator('rewrap-keys', {}), { encryptionKeysRewrapped: true });
    assert(JSON.stringify(await keys()) === JSON.stringify(rewrapped), 'resuming an already finished rewrap does not rotate again');
    await fixture.secrets(retired); await fixture.start();
    assert.equal(await (await browser.request('/api/auth/get-session')).json(), null, 'old browser cookies require fresh sign-in');
    assert.equal((await exchange(browser, pending)).status, 200, 'planned encryption rotation does not revoke already issued one-time grants');
    const fresh = new Browser(fixture.issuer, fixture.transport);
    const after = await verifyLogin(fresh, clientId, userId);
    assert.equal((await confidentialLogin(fresh, confidential.clientId, confidential.clientSecret, callback)).subject, userId,
      'the existing confidential client secret survives master-key retirement');
    const publicKeys = (value: typeof after.jwks) => [...value.keys].sort((left, right) => String(left.kid).localeCompare(String(right.kid)));
    assert.deepEqual(publicKeys(after.jwks), publicKeys(publicBefore), 'rewrapping preserves the public key set; database row order is irrelevant');
    await jwtVerify(first.tokens.id_token!, createLocalJWKSet(after.jwks), { issuer: fixture.issuer, audience: clientId });
    const current = await createIdentity(fixture.config()).$context;
    for (const row of before) await assert.rejects(symmetricDecrypt({ key: current.secretConfig, data: JSON.parse(row.privateKey) }));
    await fixture.start();
    assert.equal((await (await fresh.request('/api/auth/get-session')).json()).user.id, userId);
    assert.deepEqual(publicKeys((await verifyLogin(fresh, clientId, userId)).jwks), publicKeys(publicBefore));
  } finally { await fixture.cleanup(); }
});
