import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmod, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { postgresConfiguration } from '../src/runtimes/node/database.ts';

export async function postgresTlsFixture() {
  const directory = await mkdtemp(join(tmpdir(), 'braneid-pg-tls-'));
  const container = `braneid-pg-tls-${randomBytes(6).toString('hex')}`;
  const password = randomBytes(32).toString('base64url');
  const caFile = join(directory, 'ca.crt');
  const run = (program: string, args: string[]) => execFileSync(program, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 });
  let created = false;
  const cleanup = async () => {
    if (created) run('docker', ['rm', '-fv', container]);
    await rm(directory, { recursive: true, force: true });
  };
  try {
    run('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(directory, 'ca.key'), '-out', caFile, '-days', '1', '-subj', '/CN=BraneID disposable proof CA']);
    run('openssl', ['req', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(directory, 'server.key'), '-out', join(directory, 'server.csr'), '-subj', '/CN=database']);
    await writeFile(join(directory, 'extensions'), 'subjectAltName=DNS:database,IP:127.0.0.1\nextendedKeyUsage=serverAuth\n');
    run('openssl', ['x509', '-req', '-in', join(directory, 'server.csr'), '-CA', caFile, '-CAkey', join(directory, 'ca.key'), '-CAcreateserial', '-out', join(directory, 'server.crt'), '-days', '1', '-extfile', join(directory, 'extensions')]);
    const credentials = join(directory, 'postgres.env');
    await writeFile(credentials, `POSTGRES_USER=id_proof\nPOSTGRES_DB=id_proof\nPOSTGRES_PASSWORD=${password}\n`, { mode: 0o600 });
    run('docker', ['run', '-d', '--name', container, '-p', '127.0.0.1::5432', '--env-file', credentials,
      '--mount', `type=bind,source=${directory},target=/run/id-proof,readonly`,
      '--entrypoint', 'sh', 'postgres:17-alpine', '-c',
      'cp /run/id-proof/server.key /tmp/id-server.key && cp /run/id-proof/server.crt /tmp/id-server.crt && chown postgres:postgres /tmp/id-server.key /tmp/id-server.crt && chmod 600 /tmp/id-server.key && exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tmp/id-server.crt -c ssl_key_file=/tmp/id-server.key']);
    created = true;
    const port = run('docker', ['port', container, '5432/tcp']).trim().split(':').at(-1)!;
    const connectionString = `postgresql://id_proof:${password}@127.0.0.1:${port}/id_proof`;
    const certificateAuthority = await readFile(caFile, 'utf8');
    await chmod(caFile, 0o644);
    for (let attempt = 0; attempt < 40; attempt++) {
      const probe = new pg.Pool({ ...postgresConfiguration(connectionString, { certificateAuthority }), connectionTimeoutMillis: 1_000 });
      try {
        await probe.query('SELECT 1');
        return { container, connectionString, certificateAuthority, caFile, cleanup };
      } catch {
        if (attempt === 39) throw new Error('Disposable TLS PostgreSQL did not become ready.');
        await new Promise((resolve) => setTimeout(resolve, 100));
      } finally { await probe.end(); }
    }
    throw new Error('Disposable TLS PostgreSQL initialization failed.');
  } catch (error) { await cleanup(); throw error; }
}
