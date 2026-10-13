import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import pg from 'pg';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { postgresTlsFixture } from './postgres-tls-fixture.ts';
import { postgresConfiguration } from '../src/runtimes/node/database.ts';
import { account, Browser, provision, verifyLogin } from './protocol-support.ts';
import type { IdentityConfiguration } from '../src/auth/config.ts';

async function port() {
  const socket = createServer();
  await new Promise<void>((done) => socket.listen(0, '127.0.0.1', done));
  const address = socket.address();
  assert(address && typeof address === 'object');
  await new Promise<void>((done, fail) => socket.close((error) => (error ? fail(error) : done())));
  return address.port;
}

async function observeNode(environment: NodeJS.ProcessEnv, expected: 'refused' | 'ready') {
  const child = spawn(process.execPath, ['dist/node/server.mjs'], {
    cwd: process.cwd(),
    env: environment,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let diagnostics = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk: string) => {
    diagnostics = (diagnostics + chunk).slice(-4_096);
  });
  const exited = new Promise<void>((done, fail) => {
    child.once('error', fail);
    child.once('close', () => done());
  });
  try {
    let ready = false;
    const deadline = Date.now() + 7_000;
    while (child.exitCode === null && Date.now() < deadline) {
      try {
        ready = (
          await fetch(`${environment.ID_ISSUER}/health`, { signal: AbortSignal.timeout(200) })
        ).ok;
      } catch {
        /* not listening */
      }
      if (ready) break;
      await new Promise((done) => setTimeout(done, 25));
    }
    if (expected === 'refused') {
      assert.equal(
        ready,
        false,
        'incompatible identity storage must not start a listening Node server',
      );
      assert.equal(child.exitCode, 1, 'startup must settle with an error, not keep waiting');
      assert.equal(
        diagnostics.trim(),
        'ID startup failed. Check its schema and protected configuration.',
      );
    } else {
      assert(ready, 'explicitly provisioned compatible schema must start');
    }
  } finally {
    if (child.exitCode === null) child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 3_000);
    try {
      await exited;
    } finally {
      clearTimeout(timer);
    }
  }
}

test(
  'compiled Node validates its selected schema before listening and never migrates with runtime authority',
  { skip: process.env.ID_TEST_DOCKER_TLS !== '1' },
  async () => {
    const fixture = await postgresTlsFixture();
    const directory = await mkdtemp(join(tmpdir(), 'braneid-runtime-schema-'));
    const admin = new pg.Pool(
      postgresConfiguration(fixture.connectionString, {
        certificateAuthority: fixture.certificateAuthority,
      }),
    );
    const namespace = `identity_${randomBytes(5).toString('hex')}`;
    const runtimeRole = `runtime_${randomBytes(5).toString('hex')}`;
    const runtimePassword = randomBytes(32).toString('base64url');
    const runtimeUrl = new URL(fixture.connectionString);
    runtimeUrl.username = runtimeRole;
    runtimeUrl.password = runtimePassword;
    runtimeUrl.searchParams.set('options', `-c search_path=${namespace}`);
    const selectedUrl = new URL(fixture.connectionString);
    selectedUrl.searchParams.set('options', `-c search_path=${namespace}`);
    const owner = new pg.Pool(
      postgresConfiguration(selectedUrl.href, {
        certificateAuthority: fixture.certificateAuthority,
      }),
    );
    const runtime = new pg.Pool(
      postgresConfiguration(runtimeUrl.href, {
        certificateAuthority: fixture.certificateAuthority,
      }),
    );
    const selectedPort = await port();
    const environment = {
      NODE_ENV: 'test',
      PORT: String(selectedPort),
      ID_LISTEN_HOST: '127.0.0.1',
      ID_ISSUER: `http://127.0.0.1:${selectedPort}`,
      ID_SECRET_FILE: join(directory, 'secret'),
      ID_DATABASE_URL_FILE: join(directory, 'database'),
      ID_DATABASE_CA_FILE: fixture.caFile,
      ID_ASSETS_ROOT: resolve('dist/assets'),
    };
    try {
      await admin.query(`CREATE SCHEMA "${namespace}"`);
      await admin.query(`CREATE ROLE "${runtimeRole}" LOGIN PASSWORD '${runtimePassword}'`);
      await admin.query(`GRANT USAGE ON SCHEMA "${namespace}" TO "${runtimeRole}"`);
      await writeFile(environment.ID_SECRET_FILE, randomBytes(48).toString('base64url'), {
        mode: 0o600,
      });
      await writeFile(environment.ID_DATABASE_URL_FILE, runtimeUrl.href, { mode: 0o600 });
      await observeNode(environment, 'refused');
      assert.equal(
        (
          await admin.query(
            'SELECT count(*)::int AS total FROM information_schema.tables WHERE table_schema=$1',
            [namespace],
          )
        ).rows[0].total,
        0,
      );
      await owner.query(await readFile('migrations/postgres/0001_identity.sql', 'utf8'));
      await owner.query(
        `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "${namespace}" TO "${runtimeRole}"`,
      );
      await owner.query(
        `REVOKE INSERT, UPDATE, DELETE ON id_schema_migrations FROM "${runtimeRole}"`,
      );
      assert.equal(
        (
          await runtime.query(
            "SELECT has_schema_privilege(current_user,current_schema(),'CREATE') AS allowed",
          )
        ).rows[0].allowed,
        false,
      );
      await assert.rejects(runtime.query('CREATE TABLE forbidden_runtime_ddl (id text)'));
      await observeNode(environment, 'ready');
      await owner.query('ALTER TABLE "user" DROP COLUMN "emailVerified"');
      await observeNode(environment, 'refused');
      assert.equal(
        (
          await owner.query(
            "SELECT count(*)::int AS total FROM information_schema.columns WHERE table_schema=$1 AND table_name='user' AND column_name='emailVerified'",
            [namespace],
          )
        ).rows[0].total,
        0,
      );
      await owner.query('ALTER TABLE "user" ADD COLUMN "emailVerified" boolean NOT NULL');
      await owner.query('ALTER TABLE "user" ADD COLUMN "unwrittenRequiredValue" text NOT NULL');
      await observeNode(environment, 'refused');
      await owner.query('ALTER TABLE "user" DROP COLUMN "unwrittenRequiredValue"');
      await observeNode(environment, 'ready');
      assert.deepEqual((await owner.query('SELECT version FROM id_schema_migrations')).rows, [
        { version: '0001_identity' },
      ]);
    } finally {
      await Promise.all([owner.end(), runtime.end(), admin.end()]);
      await fixture.cleanup();
      await rm(directory, { recursive: true, force: true });
    }
  },
);

test('compiled Worker refuses authentication on missing D1 schema and admits it after explicit operator migration and restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'braneid-d1-schema-'));
  const issuer = 'https://id-schema.example.invalid';
  const secret = randomBytes(48).toString('base64url');
  const options = convertV4MiniflareOptions({
    modules: true,
    scriptPath: 'dist/worker/index.mjs',
    compatibilityDate: '2026-08-05',
    compatibilityFlags: ['nodejs_compat'],
    d1Databases: ['ID_DB'],
    resourcePersistencePath: directory,
    telemetry: { enabled: false },
    bindings: { ID_ISSUER: issuer, ID_SECRET: secret },
  });
  let worker = new Miniflare(options);
  const transport: typeof fetch = (input, init) =>
    worker.dispatchFetch(
      String(input),
      init as Parameters<Miniflare['dispatchFetch']>[1],
    ) as unknown as Promise<Response>;
  try {
    let database = await worker.getD1Database('ID_DB');
    const browser = new Browser(issuer, transport);
    const denied = await browser.request('/api/auth/sign-in/email', account);
    assert(denied.status >= 500, 'missing schema must refuse authentication');
    assert.equal(denied.headers.getSetCookie().length, 0, 'no session before schema admission');
    assert.equal(
      (
        await database
          .prepare("SELECT count(*) AS total FROM sqlite_master WHERE type='table' AND name='user'")
          .first<{ total: number }>()
      )?.total,
      0,
    );
    await database.exec(
      (await readFile('migrations/d1/0001_identity.sql', 'utf8'))
        .split('\n')
        .filter((line) => line.trim() && !line.startsWith('--'))
        .join('\n'),
    );
    const { userId, clientId } = await provision({
      issuer,
      secret,
      database: database as IdentityConfiguration['database'],
    });
    await worker.dispose();
    worker = new Miniflare(options);
    database = await worker.getD1Database('ID_DB');
    await verifyLogin(new Browser(issuer, transport), clientId, userId);
    assert.equal(
      (await database.prepare('SELECT count(*) AS total FROM "user"').first<{ total: number }>())
        ?.total,
      1,
    );
  } finally {
    await worker.dispose();
    await rm(directory, { recursive: true, force: true });
  }
});

test('compiled enrollment Worker uses D1 admission, library verification and a secret-free delivery ledger', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'braneid-enrollment-worker-'));
  const issuer = 'https://enrollment.example.invalid',
    secret = randomBytes(48).toString('base64url');
  const messages: import('@branespace/transactional-email').EmailMessage[] = [];
  const compiled = await readFile('dist/worker/index.mjs', 'utf8');
  assert(compiled.includes('worker_default as default'));
  // Substitute only the external mail boundary; execute the actual compiled artifact.
  await writeFile(
    join(directory, 'worker.mjs'),
    compiled.replace('worker_default as default', 'enrollmentTestDefault as default') +
      `
    const enrollmentTestDefault = {fetch(request, env, context) {return worker_default.fetch(request, {...env, EMAIL:{send:async message => {
      const response=await fetch('https://capture.invalid',{method:'POST',body:JSON.stringify(message)});return response.json();
    }}}, context);}};`,
  );
  const options = convertV4MiniflareOptions({
    modules: true,
    script: await readFile(join(directory, 'worker.mjs'), 'utf8'),
    compatibilityDate: '2026-08-05',
    compatibilityFlags: ['nodejs_compat'],
    d1Databases: ['ID_DB'],
    resourcePersistencePath: join(directory, 'state'),
    telemetry: { enabled: false },
    bindings: {
      ID_ISSUER: issuer,
      ID_SECRET: secret,
      ID_ENROLLMENT: 'enabled',
      MAIL_FROM: 'noreply@example.invalid',
    },
    outboundService: async (request: Request) => {
      assert.equal(new URL(request.url).origin, 'https://capture.invalid');
      messages.push(await request.json());
      return Response.json({ messageId: 'capture-' + messages.length });
    },
  });
  let worker = new Miniflare(options);
  const transport: typeof fetch = (input, init) =>
    worker.dispatchFetch(
      String(input),
      init as Parameters<Miniflare['dispatchFetch']>[1],
    ) as unknown as Promise<Response>;
  try {
    let db = await worker.getD1Database('ID_DB');
    for (const migration of ['0001_identity', '0002_email_enrollment'])
      await db.exec(
        (await readFile(`migrations/d1/${migration}.sql`, 'utf8'))
          .split('\n')
          .filter((line) => line.trim() && !line.startsWith('--'))
          .join('\n'),
      );
    const browser = new Browser(issuer, transport);
    const newUser = {
      name: 'Worker Signup',
      email: 'worker@example.invalid',
      password: randomBytes(24).toString('base64url'),
    };
    assert.equal((await (await browser.request('/api/enrollment')).json()).enabled, true);
    assert.equal(
      (
        await browser.request('/api/auth/sign-up/email', {
          ...newUser,
          callbackURL: issuer + '/sign-in?verified=1',
        })
      ).status,
      200,
    );
    const deadline = Date.now() + 5000;
    while (
      Date.now() < deadline &&
      (
        await db
          .prepare("SELECT count(*) AS total FROM id_email_deliveries WHERE state='accepted'")
          .first<{ total: number }>()
      )?.total !== 1
    )
      await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(messages.length, 1);
    assert.equal(messages[0]!.from, 'noreply@example.invalid');
    assert.equal((await browser.request('/api/auth/sign-in/email', newUser)).status, 403);
    await worker.dispose();
    worker = new Miniflare(options);
    db = await worker.getD1Database('ID_DB');
    assert.equal(
      (await browser.request('/api/auth/send-verification-email', { email: newUser.email })).status,
      429,
    );
    assert.equal((await browser.request(messages[0]!.text.match(/https[^\s]+/)![0]!)).status, 302);
    assert.equal((await browser.request('/api/auth/sign-in/email', newUser)).status, 200);
    const receipts = await db.prepare('SELECT * FROM id_email_deliveries').all();
    assert.equal(receipts.results[0]!.state, 'accepted');
    assert.equal(receipts.results[0]!.receipt, 'capture-1');
    assert(!JSON.stringify(receipts).includes('token='));
    assert(!JSON.stringify(receipts).includes(newUser.email));
  } finally {
    await worker.dispose();
    await rm(directory, { recursive: true, force: true });
  }
});
