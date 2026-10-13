import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import pg from 'pg';
import { postgresConfiguration } from '../src/runtimes/node/database.ts';

const remote = 'postgresql://synthetic-user:synthetic-password@database.example.invalid/id';

test('database transport requires certificate and hostname verification by default', () => {
  const config = postgresConfiguration(remote);
  assert.equal(typeof config.ssl, 'object');
  assert.equal((config.ssl as { rejectUnauthorized: boolean }).rejectUnauthorized, true);
  assert.equal(new URL(config.connectionString!).port, '5432');
  const client = new pg.Client(config);
  assert.equal((client as unknown as { connectionParameters: { ssl: { rejectUnauthorized: boolean } } }).connectionParameters.ssl.rejectUnauthorized, true);
  assert.throws(() => postgresConfiguration(remote, { certificateAuthority: '' }));
  const withCa = postgresConfiguration(remote + '?sslmode=verify-full', { certificateAuthority: 'test-ca' });
  assert(!withCa.connectionString!.includes('sslmode'));
  assert.equal((withCa.ssl as { ca: string }).ca, 'test-ca');
});

test('URL overrides cannot weaken TLS, select another host or read certificate files', () => {
  for (const query of ['sslmode=disable', 'sslmode=no-verify', 'sslmode=prefer', 'sslmode=require', 'sslmode=verify-ca', 'ssl=false', 'ssl=0', 'ssl=true', 'sslrootcert=/tmp/ca', 'uselibpqcompat=true', 'host=127.0.0.1', 'port=123', 'sslmode=verify-full&sslmode=disable']) {
    assert.throws(() => postgresConfiguration(`${remote}?${query}`));
  }
  assert.throws(() => postgresConfiguration('not-a-url-with-private-material'), (error: unknown) => error instanceof Error && !error.message.includes('private-material'));
});

test('ambient pg SSL configuration never overrides explicit policy', () => {
  const previous = process.env.PGSSLMODE;
  try {
    process.env.PGSSLMODE = 'no-verify';
    const config = postgresConfiguration(remote);
    const client = new pg.Client(config);
    assert.equal((client as unknown as { connectionParameters: { ssl: { rejectUnauthorized: boolean } } }).connectionParameters.ssl.rejectUnauthorized, true);
  } finally { if (previous === undefined) delete process.env.PGSSLMODE; else process.env.PGSSLMODE = previous; }
});

test('plaintext development needs explicit numeric loopback opt-in', () => {
  assert.equal(postgresConfiguration('postgres://u:p@127.0.0.1/id', { mode: 'loopback-development' }).ssl, false);
  assert.equal(postgresConfiguration('postgres://u:p@[::1]/id', { mode: 'loopback-development' }).ssl, false);
  assert.notEqual(postgresConfiguration('postgres://u:p@127.0.0.1/id').ssl, false);
  for (const host of ['localhost', 'database', 'host.docker.internal', '192.168.1.2', '127.0.0.1.attacker.invalid']) {
    assert.throws(() => postgresConfiguration(`postgres://u:p@${host}/id`, { mode: 'loopback-development' }));
  }
});
