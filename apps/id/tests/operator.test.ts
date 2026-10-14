import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, writeFile, stat, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { Browser } from './protocol-support.ts';
import { d1Target } from '../src/runtimes/node/d1-target.ts';
import { protectedText } from '../src/runtimes/node/operator-files.ts';
import { runD1Operator } from '../src/runtimes/node/d1-process.ts';
import pg from 'pg';
import { postgresConfiguration } from '../src/runtimes/node/database.ts';
import { close, listen } from './protocol-support.ts';

const execute = promisify(execFile);
async function privateJson(path: string, data: unknown) {
  await writeFile(path, JSON.stringify(data), { mode: 0o600 });
}

async function login(
  browser: Browser,
  account: { email: string; password: string },
  client: { clientId: string; clientSecret?: string },
  native: boolean,
) {
  const redirect = native
    ? 'http://127.0.0.1:49152/oidc/callback'
    : 'https://registry.example.invalid/api/account/callback';
  const verifier = randomBytes(32).toString('base64url');
  const challenge = Buffer.from(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
  ).toString('base64url');
  const nonce = randomUUID(),
    state = randomUUID();
  const query = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: redirect,
    response_type: 'code',
    scope: native ? 'openid branespace:connect' : 'openid',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    nonce,
    state,
    max_age: '0',
    ...(native ? { resource: 'https://workspace.example.invalid' } : {}),
  });
  let response = await browser.request(`/api/auth/oauth2/authorize?${query}`);
  let value =
    response.status === 302
      ? { url: response.headers.get('location')! }
      : ((await response.json()) as { url: string });
  let target = new URL(value.url, browser.issuer);
  if (target.pathname === '/sign-in') {
    response = await browser.request('/api/auth/sign-in/email', {
      ...account,
      oauth_query: target.search.slice(1),
    });
    assert.equal(response.status, 200);
    value = (await response.json()) as { url: string };
    target = new URL(value.url, browser.issuer);
  }
  if (target.pathname === '/consent') {
    response = await browser.request('/api/auth/oauth2/consent', {
      accept: true,
      oauth_query: target.search.slice(1),
    });
    assert.equal(response.status, 200);
    value = (await response.json()) as { url: string };
    target = new URL(value.url, browser.issuer);
  }
  assert.equal(target.origin + target.pathname, redirect);
  assert.equal(target.searchParams.get('state'), state);
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: client.clientId,
    redirect_uri: redirect,
    code: target.searchParams.get('code')!,
    code_verifier: verifier,
    ...(client.clientSecret ? { client_secret: client.clientSecret } : {}),
    ...(native ? { resource: 'https://workspace.example.invalid' } : {}),
  });
  response = await browser.transport(`${browser.issuer}/api/auth/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  assert.equal(response.status, 200);
  const tokens = (await response.json()) as {
    id_token: string;
    access_token: string;
    refresh_token?: string;
  };
  assert.equal(tokens.refresh_token, undefined);
  const jwks = await (await browser.request('/api/auth/jwks')).json();
  const verified = await jwtVerify(tokens.id_token, createLocalJWKSet(jwks), {
    issuer: browser.issuer,
    audience: client.clientId,
    algorithms: ['ES256'],
  });
  assert.equal(verified.payload.nonce, nonce);
  assert.equal(verified.payload.email_verified, undefined, 'identity-only scope exposes no email');
  if (native) {
    const access = await jwtVerify(tokens.access_token, createLocalJWKSet(jwks), {
      issuer: browser.issuer,
      audience: 'https://workspace.example.invalid',
      algorithms: ['ES256'],
    });
    assert.equal(access.protectedHeader.typ, 'at+jwt');
  }
  return { subject: verified.payload.sub, jwks };
}

test(
  'separate D1 operator CLI provisions both client purposes and recovers compiled Worker accounts',
  { timeout: 60_000 },
  async () => {
    const root = await mkdtemp(join(tmpdir(), 'id-d1-operator-'));
    await chmod(root, 0o700);
    const issuer = 'https://id-d1-operator.example.invalid',
      databaseId = randomUUID();
    const secret = randomBytes(48).toString('base64url');
    const secretFile = join(root, 'secret'),
      targetFile = join(root, 'target.json'),
      accountFile = join(root, 'account.json');
    const clientFile = join(root, 'client.json'),
      outputFile = join(root, 'client-output.json');
    const persistTo = join(root, 'state'),
      persistence = join(persistTo, 'v3');
    const account = {
      name: 'Synthetic Operator',
      email: 'operator@example.invalid',
      password: randomBytes(32).toString('base64url'),
    };
    await writeFile(secretFile, secret, { mode: 0o600 });
    await privateJson(accountFile, account);
    await privateJson(targetFile, {
      mode: 'local',
      issuer,
      database_id: databaseId,
      persistence_path: persistence,
      secret_file: secretFile,
      core_resource: 'https://workspace.example.invalid',
    });
    const options = convertV4MiniflareOptions({
      modules: true,
      scriptPath: 'dist/worker/index.mjs',
      compatibilityDate: '2026-08-05',
      compatibilityFlags: ['nodejs_compat'],
      cf: false,
      telemetry: { enabled: false },
      d1Databases: { ID_DB: databaseId },
      resourcePersistencePath: persistence,
      bindings: {
        ID_ISSUER: issuer,
        ID_SECRET: secret,
        ID_CORE_RESOURCE: 'https://workspace.example.invalid',
      },
    });
    let worker = new Miniflare(options);
    const environment = {
      ...process.env,
      ID_D1_TARGET_FILE: targetFile,
      ID_ACCOUNT_INPUT_FILE: accountFile,
      ID_CLIENT_INPUT_FILE: clientFile,
      ID_CLIENT_OUTPUT_FILE: outputFile,
      // Ambient platform authority/settings must have no effect on the local target.
      CLOUDFLARE_API_TOKEN: 'synthetic-invalid-must-not-be-used',
      CLOUDFLARE_ACCOUNT_ID: 'invalid',
      WRANGLER_LOG: 'debug',
      WRANGLER_SEND_METRICS: 'true',
    };
    async function cli(command: string) {
      const result = await execute(
        process.execPath,
        ['--experimental-strip-types', 'src/runtimes/node/d1-operator.ts', command],
        { env: environment, timeout: 65_000, maxBuffer: 16_384 },
      );
      assert(!result.stdout.includes(secret) && !result.stderr.includes(secret));
      assert(
        !result.stdout.includes(account.password) && !result.stderr.includes(account.password),
      );
      assert.equal(result.stderr, '');
      return JSON.parse(result.stdout);
    }
    try {
      const wranglerConfig = join(root, 'wrangler.json');
      await privateJson(wranglerConfig, {
        name: 'id-operator-proof',
        compatibility_date: '2026-08-05',
        d1_databases: [
          {
            binding: 'ID_DB',
            database_id: databaseId,
            database_name: 'id-operator-proof',
            migrations_dir: resolve('migrations/d1'),
          },
        ],
      });
      const wrangler = resolve(
        createRequire(import.meta.url).resolve('wrangler/package.json'),
        '../bin/wrangler.js',
      );
      await execute(
        process.execPath,
        [
          wrangler,
          'd1',
          'migrations',
          'apply',
          'ID_DB',
          '--local',
          '--config',
          wranglerConfig,
          '--persist-to',
          persistTo,
        ],
        {
          env: {
            PATH: process.env.PATH,
            HOME: root,
            WRANGLER_SEND_METRICS: 'false',
            WRANGLER_WRITE_LOGS: 'false',
            CLOUDFLARE_CF_FETCH_ENABLED: 'false',
          },
          timeout: 15_000,
          maxBuffer: 16_384,
        },
      );
      const database = await worker.getD1Database('ID_DB');
      const created = await cli('create-account');
      await privateJson(clientFile, {
        client_name: 'Registry identity only',
        redirect_uris: ['https://registry.example.invalid/api/account/callback'],
      });
      assert.deepEqual(await cli('create-client'), { clientCredentialsWritten: true });
      const identityClient = JSON.parse(await readFile(outputFile, 'utf8'));
      assert.equal(identityClient.provisioning, 'creation_confirmed');
      assert.equal(
        (await database
          .prepare('SELECT COUNT(*) AS total FROM "oauthClientResource"')
          .first<{ total: number }>())!.total,
        0,
      );
      // Existing private output cannot be overwritten or cause another registration.
      await assert.rejects(cli('create-client'));
      assert.equal(
        (await database
          .prepare('SELECT COUNT(*) AS total FROM "oauthClient"')
          .first<{ total: number }>())!.total,
        1,
      );
      assert.equal((await stat(outputFile)).mode & 0o777, 0o600);
      await rm(outputFile);
      await privateJson(clientFile, {
        client_name: 'Core native',
        purpose: 'core',
        redirect_uris: ['http://127.0.0.1:49152/oidc/callback'],
      });
      await cli('create-client');
      const nativeClient = JSON.parse(await readFile(outputFile, 'utf8'));
      assert.equal(nativeClient.clientSecret, undefined);
      const transport: typeof fetch = (input, init) =>
        worker.dispatchFetch(
          String(input),
          init as Parameters<Miniflare['dispatchFetch']>[1],
        ) as unknown as Promise<Response>;
      const browser = new Browser(issuer, transport);
      const first = await login(browser, account, identityClient, false);
      assert.equal(first.subject, created.accountId);
      assert.equal(
        (await login(new Browser(issuer, transport), account, nativeClient, true)).subject,
        created.accountId,
      );
      await worker.dispose();
      worker = new Miniflare(options);
      assert.equal(
        (await (await browser.request('/api/auth/get-session')).json()).user.id,
        created.accountId,
      );
      assert.deepEqual(await (await browser.request('/api/auth/jwks')).json(), first.jwks);
      await privateJson(clientFile, {
        client_id: identityClient.clientId,
        redirect_uri: 'https://registry.example.invalid/api/account/callback',
      });
      assert.deepEqual(await cli('enable-client-email'), { clientEmailEnabled: true });
      assert.deepEqual(
        await cli('enable-client-email'),
        { clientEmailEnabled: true },
        'scope update is idempotent',
      );
      await privateJson(clientFile, {
        client_id: nativeClient.clientId,
        redirect_uri: 'http://127.0.0.1:49152/oidc/callback',
      });
      await assert.rejects(
        cli('enable-client-email'),
        'native Core clients cannot acquire contact scope through this operation',
      );
      const newPassword = randomBytes(32).toString('base64url');
      await privateJson(accountFile, { email: account.email, newPassword });
      assert.deepEqual(await cli('recover-account'), { recovered: true });
      assert.equal(await (await browser.request('/api/auth/get-session')).json(), null);
      const fresh = new Browser(issuer, transport);
      assert.equal((await fresh.request('/api/auth/sign-in/email', account)).status, 401);
      assert.equal(
        (
          await fresh.request('/api/auth/sign-in/email', {
            email: account.email,
            password: newPassword,
          })
        ).status,
        200,
      );
      assert.equal(
        (await (await fresh.request('/api/auth/get-session')).json()).user.emailVerified,
        false,
      );
      assert.equal(
        (await fresh.request('/api/auth/request-password-reset', { email: account.email })).status,
        404,
      );
    } finally {
      await worker.dispose();
      await rm(root, { recursive: true, force: true });
    }
  },
);

test('D1 targets require exact explicit mode and cannot mix remote and local authority', () => {
  const common = {
    issuer: 'https://id.example.invalid',
    database_id: randomUUID(),
    secret_file: '/private/id-secret',
  };
  assert.throws(() => d1Target(common));
  assert.throws(() =>
    d1Target({
      ...common,
      mode: 'remote',
      persistence_path: '/tmp/state',
      account_id: 'a'.repeat(32),
      api_token_file: '/private/api',
    }),
  );
  assert.throws(() =>
    d1Target({
      ...common,
      mode: 'local',
      persistence_path: '/tmp/state',
      account_id: 'a'.repeat(32),
    }),
  );
  assert.throws(() =>
    d1Target({ ...common, mode: 'remote', account_id: 'invalid', api_token_file: '/private/api' }),
  );
  assert.throws(() => d1Target({ ...common, mode: 'local', persistence_path: './ambient' }));
  assert.equal(
    d1Target({ ...common, mode: 'local', persistence_path: '/tmp/state' }).mode,
    'local',
  );
});

test('operator protected input rejects public permissions and symlinks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'id-input-proof-'));
  try {
    const file = join(root, 'input');
    await writeFile(file, 'synthetic', { mode: 0o644 });
    await assert.rejects(protectedText(file));
    await chmod(file, 0o600);
    assert.equal(await protectedText(file), 'synthetic');
    const { symlink } = await import('node:fs/promises');
    await symlink(file, join(root, 'link'));
    await assert.rejects(protectedText(join(root, 'link')));
    await assert.rejects(protectedText(resolve(root, 'absent')));
    const fifo = join(root, 'fifo');
    await execute('mkfifo', ['-m', '600', fifo]);
    const started = performance.now();
    await assert.rejects(protectedText(fifo));
    assert(performance.now() - started < 1_000, 'FIFO must not block waiting for a writer');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('owned D1 operator startup deadline settles without exposing child output', async () => {
  const started = performance.now();
  await assert.rejects(runD1Operator('create-account', {}, 1), /unconfirmed/);
  assert(performance.now() - started < 5_000);
});

test(
  'actual Node operator retains account/client/recovery behavior over verified TLS PostgreSQL',
  {
    skip:
      !process.env.ID_TEST_OPERATOR_DATABASE_URL_FILE ||
      !process.env.ID_TEST_OPERATOR_DATABASE_CA_FILE,
    timeout: 30_000,
  },
  async () => {
    const root = await mkdtemp(join(tmpdir(), 'id-node-operator-'));
    const url = (await readFile(process.env.ID_TEST_OPERATOR_DATABASE_URL_FILE!, 'utf8')).trim();
    const ca = await readFile(process.env.ID_TEST_OPERATOR_DATABASE_CA_FILE!, 'utf8');
    const admin = new pg.Pool(postgresConfiguration(url, { certificateAuthority: ca }));
    const schema = `operator_${randomBytes(8).toString('hex')}`;
    let database: pg.Pool | undefined;
    let runtime: Awaited<ReturnType<typeof listen>> | undefined;
    let created = false;
    try {
      await admin.query(`CREATE SCHEMA "${schema}"`);
      created = true;
      const selected = new URL(url);
      selected.searchParams.set('options', `-c search_path=${schema}`);
      database = new pg.Pool(postgresConfiguration(selected.href, { certificateAuthority: ca }));
      await database.query(await readFile('migrations/postgres/0001_identity.sql', 'utf8'));
      runtime = await listen(database);
      const secretFile = join(root, 'secret'),
        urlFile = join(root, 'database'),
        accountFile = join(root, 'account.json');
      const clientFile = join(root, 'client.json'),
        outputFile = join(root, 'client-output.json');
      await writeFile(secretFile, runtime.config.secret, { mode: 0o600 });
      await writeFile(urlFile, selected.href, { mode: 0o600 });
      const account = {
        name: 'Synthetic Node Operator',
        email: 'node-operator@example.invalid',
        password: randomBytes(32).toString('base64url'),
      };
      await privateJson(accountFile, account);
      const env = {
        ...process.env,
        ID_ISSUER: runtime.config.issuer,
        ID_SECRET_FILE: secretFile,
        ID_DATABASE_URL_FILE: urlFile,
        ID_DATABASE_CA_FILE: process.env.ID_TEST_OPERATOR_DATABASE_CA_FILE,
        ID_DATABASE_TRANSPORT: 'verified-tls',
        ID_ACCOUNT_INPUT_FILE: accountFile,
        ID_CLIENT_INPUT_FILE: clientFile,
        ID_CLIENT_OUTPUT_FILE: outputFile,
      };
      async function cli(command: string) {
        const result = await execute(
          process.execPath,
          ['--experimental-strip-types', 'src/runtimes/node/operator.ts', command],
          { env, timeout: 10_000, maxBuffer: 16_384 },
        );
        assert.equal(result.stderr, '');
        assert(!result.stdout.includes(account.password));
        return JSON.parse(result.stdout);
      }
      const user = await cli('create-account');
      await privateJson(clientFile, {
        client_name: 'Registry',
        redirect_uris: ['https://registry.example.invalid/api/account/callback'],
      });
      assert.deepEqual(await cli('create-client'), { clientCredentialsWritten: true });
      const client = JSON.parse(await readFile(outputFile, 'utf8'));
      const browser = new Browser(runtime.config.issuer);
      assert.equal((await login(browser, account, client, false)).subject, user.accountId);
      const newPassword = randomBytes(32).toString('base64url');
      await privateJson(accountFile, { email: account.email, newPassword });
      assert.deepEqual(await cli('recover-account'), { recovered: true });
      assert.equal(await (await browser.request('/api/auth/get-session')).json(), null);
      assert.equal((await browser.request('/api/auth/sign-in/email', account)).status, 401);
      assert.equal(
        (
          await browser.request('/api/auth/sign-in/email', {
            email: account.email,
            password: newPassword,
          })
        ).status,
        200,
      );
    } finally {
      if (runtime) await close(runtime.server);
      await database?.end();
      if (created) await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      await admin.end();
      await rm(root, { recursive: true, force: true });
    }
  },
);

test(
  'created client credentials survive later resource, link and sign-out failures',
  { timeout: 15_000 },
  async () => {
    const result = await execute(
      process.execPath,
      [
        '--experimental-strip-types',
        '--experimental-test-module-mocks',
        'tests/operator-custody.ts',
      ],
      { timeout: 12_000, maxBuffer: 16_384 },
    );
    assert.equal(result.stdout, 'post-create-custody-retained\n');
  },
);

test(
  'owned process deadline settles a live child and its live platform descendant',
  { timeout: 12_000 },
  async () => {
    const root = await mkdtemp(join(tmpdir(), 'id-process-custody-'));
    const source = await readFile('src/runtimes/node/d1-process.ts', 'utf8');
    const operatorFiles = pathToFileURL(resolve('src/runtimes/node/operator-files.ts')).href;
    const ownerPath = join(root, 'd1-process.ts');
    await writeFile(
      ownerPath,
      source.replace("'./operator-files.ts'", JSON.stringify(operatorFiles)),
    );
    const workerPath = join(root, 'd1-worker.ts'),
      marker = join(root, 'live.json');
    await writeFile(
      workerPath,
      `import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const helper = spawn(process.execPath, ['-e', "process.on('SIGTERM',()=>{});process.send('live');setInterval(()=>{},1000)"], {stdio:['ignore','ignore','ignore','ipc']});
process.on('SIGTERM',()=>{});
helper.once('message',()=>writeFileSync(process.env.HOME+'/live.json',JSON.stringify([process.pid,helper.pid]),{mode:0o600}));
setInterval(()=>{},1000);`,
    );
    let pids: number[] = [];
    try {
      const owner = (await import(
        pathToFileURL(ownerPath).href
      )) as typeof import('../src/runtimes/node/d1-process.ts');
      const pending = owner.runD1Operator('create-account', { HOME: root }, 2_000);
      const rejection = assert.rejects(pending, /unconfirmed/);
      for (let i = 0; i < 150; i++) {
        try {
          pids = JSON.parse(await readFile(marker, 'utf8'));
          break;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
      }
      assert.equal(pids.length, 2, 'both actual processes must be live before the deadline');
      for (const pid of pids) process.kill(pid, 0);
      await rejection;
      for (let i = 0; i < 100; i++) {
        if (
          pids.every((pid) => {
            try {
              process.kill(pid, 0);
              return false;
            } catch {
              return true;
            }
          })
        )
          break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      for (const pid of pids) assert.throws(() => process.kill(pid, 0));
      await writeFile(
        workerPath,
        'process.send({ok:true,result:{recovered:true}});process.disconnect();',
      );
      await assert.rejects(
        owner.runD1Operator('create-client', { HOME: root }, 2_000),
        /unconfirmed/,
        'a successful receipt for another command cannot confirm this operation',
      );
    } finally {
      for (const pid of pids) {
        try {
          process.kill(pid, 'SIGKILL');
        } catch {}
      }
      await rm(root, { recursive: true, force: true });
    }
  },
);

test('Node operator disposal failure cannot print the underlying exception', async () => {
  const environmentModule = pathToFileURL(resolve('src/runtimes/node/environment.ts')).href;
  const filesModule = pathToFileURL(resolve('src/runtimes/node/operator-files.ts')).href;
  const operatorModule = pathToFileURL(resolve('src/runtimes/node/operator.ts')).href;
  const script = `import { mock } from 'node:test';
mock.module(${JSON.stringify(environmentModule)}, {namedExports:{nodeConfiguration:async()=>({database:{end:async()=>{throw new Error('PRIVATE_CLEANUP_SENTINEL')}}})}});
const realFiles = await import(${JSON.stringify(filesModule)});
mock.module(${JSON.stringify(filesModule)}, {namedExports:{...realFiles,operateFromFiles:async()=>({accountId:'synthetic-account'}),operatorCommand:()=> 'create-account'}});
await import(${JSON.stringify(operatorModule)});`;
  try {
    await execute(
      process.execPath,
      [
        '--experimental-strip-types',
        '--experimental-test-module-mocks',
        '--input-type=module',
        '-e',
        script,
      ],
      { timeout: 5_000 },
    );
    assert.fail('cleanup must fail the command');
  } catch (error) {
    const result = error as { code?: number; stdout?: string; stderr?: string };
    assert.equal(result.code, 1);
    assert.equal(result.stdout, '{"accountId":"synthetic-account"}\n');
    assert(result.stderr?.includes('ID operator cleanup failed.'));
    assert(!result.stderr?.includes('PRIVATE_CLEANUP_SENTINEL'));
  }
});
