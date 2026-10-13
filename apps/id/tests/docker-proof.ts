import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { postgresTlsFixture } from './postgres-tls-fixture.ts';
import { postgresConfiguration } from '../src/runtimes/node/database.ts';
import { Browser, provision, verifyLogin, verifyRecovery } from './protocol-support.ts';

const fixture = await postgresTlsFixture();
const adminUrl = fixture.connectionString;
const admin = new pg.Pool(postgresConfiguration(adminUrl, { certificateAuthority: fixture.certificateAuthority }));
const suffix = randomBytes(6).toString('hex');
const schema = `id_container_${suffix}`;
const role = `id_runtime_${suffix}`;
const container = `braneid-proof-${suffix}`;
const network = `braneid-proof-network-${suffix}`;
const databaseContainer = fixture.container;
const directory = await mkdtemp(join(tmpdir(), 'braneid-container-'));
const secret = randomBytes(48).toString('base64url');
const password = randomBytes(32).toString('base64url');
const socket = createServer();
await new Promise<void>((resolve) => socket.listen(0, '127.0.0.1', resolve));
const address = socket.address(); assert(address && typeof address === 'object');
const port = address.port;
await new Promise<void>((resolve) => socket.close(() => resolve()));
const issuer = `http://127.0.0.1:${port}`;
let database: pg.Pool | undefined;
let created = false;
let networkCreated = false;
let databaseAttached = false;
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
// A separate Node process sends real HTTP inside the network-isolated container.
// Request/response credentials travel through pipes, never command arguments/logs.
const transport: typeof fetch = async (input, init) => {
  const program = `let data='';for await(const chunk of process.stdin)data+=chunk;const input=JSON.parse(data);const url=new URL(input.url);url.hostname='127.0.0.1';url.port='5182';const response=await fetch(url,{...input.init,redirect:'manual'});process.stdout.write(JSON.stringify({status:response.status,headers:[...response.headers].filter(([name])=>name!=='set-cookie').concat(response.headers.getSetCookie().map(value=>['set-cookie',value])),body:Buffer.from(await response.arrayBuffer()).toString('base64')}));`;
  const output = execFileSync('docker', ['exec', '-i', container, 'node', '-e', program], {
    encoding: 'utf8', timeout: 10_000,
    input: JSON.stringify({ url: String(input), init: { ...init, headers: [...new Headers(init?.headers)], body: init?.body ? String(init.body) : undefined } }),
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const response = JSON.parse(output);
  return new Response(response.status === 204 ? null : Buffer.from(response.body, 'base64'), { status: response.status, headers: response.headers });
};
async function ready() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try { if ((await transport(`${issuer}/health`)).ok) return; } catch { /* startup */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  process.stderr.write(docker('logs', container));
  process.stderr.write(docker('exec', container, 'node', '-e', "fetch('http://127.0.0.1:5182/health').then(async r=>console.log(r.status, await r.text())).catch(()=>console.log('Container-local liveness unavailable'))"));
  throw new Error('Container readiness timed out');
}
try {
  await admin.query(`CREATE SCHEMA "${schema}"`);
  await admin.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${password}'`);
  database = new pg.Pool({ ...postgresConfiguration(adminUrl, { certificateAuthority: fixture.certificateAuthority }), options: `-c search_path=${schema}` });
  await database.query(await readFile('migrations/postgres/0001_identity.sql', 'utf8'));
  const config = { issuer, secret, database };
  const { userId, clientId } = await provision(config);
  await admin.query(`GRANT USAGE ON SCHEMA "${schema}" TO "${role}"`);
  await admin.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "${schema}" TO "${role}"`);
  await admin.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA "${schema}" TO "${role}"`);
  const runtimeUrl = new URL(adminUrl);
  runtimeUrl.username = role; runtimeUrl.password = password;
  docker('network', 'create', '--internal', network);
  networkCreated = true;
  docker('network', 'connect', '--alias', 'database', network, databaseContainer);
  databaseAttached = true;
  runtimeUrl.hostname = 'database'; runtimeUrl.port = '5432';
  runtimeUrl.searchParams.set('options', `-c search_path=${schema}`);
  const mountedSecret = join(directory, 'signing-secret');
  const mountedDatabase = join(directory, 'database-url');
  await writeFile(mountedSecret, secret, { mode: 0o644 });
  await writeFile(mountedDatabase, String(runtimeUrl), { mode: 0o644 });
  docker('run', '-d', '--name', container, '--network', network, '-p', `127.0.0.1:${port}:5182`,
    '--mount', `type=bind,source=${mountedSecret},target=/run/id-secret,readonly`,
    '--mount', `type=bind,source=${mountedDatabase},target=/run/id-database,readonly`,
    '--mount', `type=bind,source=${fixture.caFile},target=/run/id-database-ca,readonly`,
    '-e', 'ID_DATABASE_CA_FILE=/run/id-database-ca', '-e', `ID_ISSUER=${issuer}`, '-e', 'ID_SECRET_FILE=/run/id-secret', '-e', 'ID_DATABASE_URL_FILE=/run/id-database',
    process.env.ID_TEST_IMAGE ?? 'branespace-id-rd:local');
  created = true;
  await ready();
  docker('exec', container, 'node', '-e', "fetch('https://example.com', {signal: AbortSignal.timeout(1000)}).then(() => process.exit(1), () => process.exit(0))");
  const browser = new Browser(issuer, transport);
  assert.match(await (await transport(issuer)).text(), /braneID/);
  const first = await verifyLogin(browser, clientId, userId);
  docker('restart', container);
  await ready();
  assert.equal((await (await browser.request('/api/auth/get-session')).json()).user.id, userId);
  const second = await verifyLogin(browser, clientId, userId);
  assert.deepEqual(second.jwks, first.jwks);
  await verifyRecovery(config, transport);
  const privileges = await database.query('SELECT has_schema_privilege($1, $2, $3) AS can_create', [role, schema, 'CREATE']);
  assert.equal(privileges.rows[0].can_create, false);
  process.stdout.write('Docker HTTP sign-in, local assets, durable restart, recovery, verified database TLS, blocked internet and DML-only runtime role passed.\n');
} finally {
  if (created) docker('rm', '-f', container);
  if (databaseAttached) docker('network', 'disconnect', network, databaseContainer);
  if (networkCreated) docker('network', 'rm', network);
  await database?.end();
  await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await admin.query(`DROP ROLE IF EXISTS "${role}"`);
  await admin.end();
  await rm(directory, { recursive: true, force: true });
  await fixture.cleanup();
}
