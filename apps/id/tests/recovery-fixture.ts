import { strict as assert } from 'node:assert';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:net';
import { mkdtemp, readFile, writeFile, rm, cp, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomUUID, randomBytes } from 'node:crypto';
import pg from 'pg';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { postgresTlsFixture } from './postgres-tls-fixture.ts';
import { postgresConfiguration } from '../src/runtimes/node/database.ts';
import type { IdentityConfiguration } from '../src/auth/config.ts';
import { readIdentitySecret } from '../src/auth/secrets.ts';

const execute = promisify(execFile);
async function freePort() {
  const socket = createServer();
  await new Promise<void>((done) => socket.listen(0, '127.0.0.1', done));
  const address = socket.address(); assert(address && typeof address === 'object');
  await new Promise<void>((done) => socket.close(() => done()));
  return address.port;
}
async function startNode(env: NodeJS.ProcessEnv, issuer: string, status: number) {
  const child = spawn(process.execPath, ['dist/node/server.mjs'], { env, stdio: 'ignore' });
  const ended = new Promise<void>((done, fail) => { child.once('error', fail); child.once('close', () => done()); });
  const stop = async () => {
    if (child.exitCode === null) child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 2_000);
    try { await ended; } finally { clearTimeout(timer); }
  };
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw new Error('Fixture server exited.');
      try { if ((await fetch(`${issuer}/health`, { signal: AbortSignal.timeout(200) })).status === status) return stop; } catch { /* starting */ }
      await new Promise((done) => setTimeout(done, 30));
    }
    throw new Error('Fixture server did not become ready.');
  } catch (error) { await stop(); throw error; }
}

export async function recoveryFixture(kind: 'postgres' | 'd1') {
  const root = await mkdtemp(join(tmpdir(), 'braneid-recovery-proof-')); await chmod(root, 0o700);
  const secret = randomBytes(48).toString('base64url');
  let secretPayload = secret;
  const port = await freePort();
  const issuer = kind === 'postgres' ? `http://127.0.0.1:${port}` : 'https://id-recovery.example.invalid';
  const coreResource = 'https://core-recovery.example.invalid';
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR,
    NODE_ENV: 'test', PORT: String(port), ID_ISSUER: issuer, ID_LISTEN_HOST: '127.0.0.1',
    ID_SECRET_FILE: join(root, 'secret'), ID_DATABASE_URL_FILE: join(root, 'database'), ID_ASSETS_ROOT: resolve('dist/assets'),
    ID_CORE_RESOURCE: coreResource, ID_RECOVERY_INPUT_FILE: join(root, 'input.json'), ID_RECOVERY_EVIDENCE_FILE: join(root, 'evidence.json') };
  await writeFile(env.ID_SECRET_FILE!, secret, { mode: 0o600 });
  let database: IdentityConfiguration['database'];
  let stopNode: (() => Promise<void>) | undefined;
  let worker: Miniflare | undefined, binding: Miniflare | undefined;
  let native: Awaited<ReturnType<typeof postgresTlsFixture>> | undefined;
  let pool: pg.Pool | undefined;
  const namespace = `identity_${randomBytes(6).toString('hex')}`, databaseId = randomUUID();
  const state = join(root, 'state'), archive = join(root, 'archive');
  function workerOptions(maintenance?: string) {
    return convertV4MiniflareOptions({ modules: true, scriptPath: 'dist/worker/index.mjs',
      compatibilityDate: '2026-08-05', compatibilityFlags: ['nodejs_compat'], cf: false,
      d1Databases: { ID_DB: databaseId }, resourcePersistencePath: state, telemetry: { enabled: false },
      bindings: { ID_ISSUER: issuer, ID_SECRET: secretPayload, ID_CORE_RESOURCE: coreResource,
        ...(maintenance === undefined ? {} : { ID_MAINTENANCE: maintenance }) } });
  }
  async function openDatabase() {
    if (kind === 'postgres') return;
    binding = new Miniflare(workerOptions('closed'));
    database = await binding.getD1Database('ID_DB') as IdentityConfiguration['database'];
  }
  async function stop() { await stopNode?.(); stopNode = undefined; await worker?.dispose(); worker = undefined; }
  async function cleanup() {
    await stop(); await binding?.dispose(); await pool?.end();
    await native?.cleanup(); await rm(root, { recursive: true, force: true });
  }
  try {
    if (kind === 'postgres') {
      native = await postgresTlsFixture();
      const url = new URL(native.connectionString); url.searchParams.set('options', `-c search_path=${namespace}`);
      pool = new pg.Pool(postgresConfiguration(url.href, { certificateAuthority: native.certificateAuthority })); database = pool;
      await pool.query(`CREATE SCHEMA "${namespace}"`);
      await pool.query(await readFile('migrations/postgres/0001_identity.sql', 'utf8'));
      await pool.query('CREATE SCHEMA neighbor; CREATE TABLE neighbor.marker (value text); INSERT INTO neighbor.marker VALUES (\'after-backup\')');
      await writeFile(env.ID_DATABASE_URL_FILE!, url.href, { mode: 0o600 }); env.ID_DATABASE_CA_FILE = native.caFile;
    } else {
      await openDatabase();
      await (database as Awaited<ReturnType<Miniflare['getD1Database']>>).exec((await readFile('migrations/d1/0001_identity.sql', 'utf8'))
        .split('\n').filter((line) => line.trim() && !line.startsWith('--')).join('\n'));
      env.ID_D1_TARGET_FILE = join(root, 'target.json');
      await writeFile(env.ID_D1_TARGET_FILE, JSON.stringify({ mode: 'local', issuer, database_id: databaseId,
        persistence_path: state, secret_file: env.ID_SECRET_FILE, core_resource: coreResource }), { mode: 0o600 });
    }
    const fixture = {
      root, env, kind, issuer,
      config: () => ({ issuer, ...readIdentitySecret(secretPayload), database, coreResource }),
      async secrets(value: string) {
        secretPayload = value;
        await writeFile(env.ID_SECRET_FILE!, value, { mode: 0o600 });
      },
      async rewrapFault(id?: string) {
        if (id !== undefined && !/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('Invalid synthetic key ID.');
        if (kind === 'postgres') {
          if (id) await pool!.query(`CREATE FUNCTION refuse_rewrap() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture key write blocked'; END; $$;
            CREATE TRIGGER refuse_rewrap BEFORE UPDATE ON jwks FOR EACH ROW WHEN (OLD.id = '${id}') EXECUTE FUNCTION refuse_rewrap()`);
          else await pool!.query('DROP TRIGGER refuse_rewrap ON jwks; DROP FUNCTION refuse_rewrap()');
        } else await (database as Awaited<ReturnType<Miniflare['getD1Database']>>).exec(id
          ? `CREATE TRIGGER refuse_rewrap BEFORE UPDATE ON jwks WHEN OLD.id = '${id}' BEGIN SELECT RAISE(ABORT, 'fixture key write blocked'); END;`
          : 'DROP TRIGGER refuse_rewrap');
      },
      transport: ((input, init) => kind === 'postgres' ? fetch(input, init)
        : worker!.dispatchFetch(String(input), init as Parameters<Miniflare['dispatchFetch']>[1])) as typeof fetch,
      async start(maintenance?: string) {
        await stop();
        if (kind === 'postgres') stopNode = await startNode({ ...env, ...(maintenance === undefined ? {} : { ID_MAINTENANCE: maintenance }) }, issuer, maintenance === undefined ? 200 : 503);
        else worker = new Miniflare(workerOptions(maintenance));
      }, stop,
      async backup() {
        await stop();
        if (native) {
          await pool!.query("UPDATE neighbor.marker SET value='before-backup'");
          await execute('docker', ['exec', native.container, 'pg_dump', '-U', 'id_proof', '-d', 'id_proof',
            '--schema', namespace, '--format=custom', '--no-owner', '--no-acl', '--file=/tmp/identity.dump'], { timeout: 30_000 });
          await pool!.query("UPDATE neighbor.marker SET value='after-backup'");
        } else { await binding!.dispose(); binding = undefined; await cp(state, archive, { recursive: true }); await openDatabase(); }
      },
      async restore() {
        await stop();
        if (native) {
          await execute('docker', ['exec', native.container, 'pg_restore', '-U', 'id_proof', '-d', 'id_proof',
            '--clean', '--if-exists', '--single-transaction', '--no-owner', '--no-acl', '/tmp/identity.dump'], { timeout: 30_000 });
          assert.equal((await pool!.query('SELECT value FROM neighbor.marker')).rows[0].value, 'after-backup');
        } else { await binding!.dispose(); binding = undefined; await rm(state, { recursive: true }); await cp(archive, state, { recursive: true }); await openDatabase(); }
      },
      async retirementFault(enabled: boolean) {
        if (kind === 'postgres') {
          if (enabled) await pool!.query(`CREATE FUNCTION refuse_retirement() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture retirement blocked'; END; $$;
            CREATE TRIGGER refuse_retirement BEFORE DELETE ON verification FOR EACH ROW EXECUTE FUNCTION refuse_retirement()`);
          else await pool!.query('DROP TRIGGER refuse_retirement ON verification; DROP FUNCTION refuse_retirement()');
        } else await (database as Awaited<ReturnType<Miniflare['getD1Database']>>).exec(enabled
          ? "CREATE TRIGGER refuse_retirement BEFORE DELETE ON verification BEGIN SELECT RAISE(ABORT, 'fixture retirement blocked'); END;"
          : 'DROP TRIGGER refuse_retirement');
      },
      async clientFault(fault: 'activation' | 'signout', enabled: boolean) {
        const table = fault === 'activation' ? '"oauthClient"' : '"session"';
        const event = fault === 'activation' ? 'UPDATE' : 'DELETE';
        const name = `refuse_${fault}`;
        if (kind === 'postgres') {
          const condition = fault === 'activation' ? ' WHEN (OLD.disabled IS TRUE AND NEW.disabled IS FALSE)' : '';
          if (enabled) await pool!.query(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture client operation blocked'; END; $$;
            CREATE TRIGGER ${name} BEFORE ${event} ON ${table} FOR EACH ROW${condition} EXECUTE FUNCTION ${name}()`);
          else await pool!.query(`DROP TRIGGER ${name} ON ${table}; DROP FUNCTION ${name}()`);
        } else {
          const condition = fault === 'activation' ? ' WHEN OLD.disabled = 1 AND NEW.disabled = 0' : '';
          await (database as Awaited<ReturnType<Miniflare['getD1Database']>>).exec(enabled
            ? `CREATE TRIGGER ${name} BEFORE ${event} ON ${table}${condition} BEGIN SELECT RAISE(ABORT, 'fixture client operation blocked'); END;`
            : `DROP TRIGGER ${name}`);
        }
      },
      async operator(command: string, input: unknown, extra: NodeJS.ProcessEnv = {}) {
        await writeFile(env.ID_RECOVERY_INPUT_FILE!, JSON.stringify(input), { mode: 0o600 });
        try {
          const result = await execute(process.execPath, [kind === 'postgres' ? 'dist/node/operator.mjs' : 'dist/node/d1-operator.mjs', command],
            { env: { ...env, ID_MAINTENANCE: 'closed', ...extra }, timeout: 30_000, maxBuffer: 4_096 });
          assert.equal(result.stderr, ''); return JSON.parse(result.stdout);
        } catch { throw new Error('Fixture operator did not confirm completion.'); }
      },
      async evidence() { return JSON.parse(await readFile(env.ID_RECOVERY_EVIDENCE_FILE!, 'utf8')); },
      cleanup,
    };
    return fixture;
  } catch (error) { await cleanup(); throw error; }
}
