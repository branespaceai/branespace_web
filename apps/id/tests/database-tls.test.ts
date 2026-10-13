import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { rootCertificates } from 'node:tls';
import pg from 'pg';
import { postgresConfiguration } from '../src/runtimes/node/database.ts';
import { postgresTlsFixture } from './postgres-tls-fixture.ts';

test('actual PostgreSQL TLS verifies both CA and server identity', { skip: process.env.ID_TEST_DOCKER_TLS !== '1' }, async () => {
  const fixture = await postgresTlsFixture();
  const valid = new pg.Pool(postgresConfiguration(fixture.connectionString, { certificateAuthority: fixture.certificateAuthority }));
  const wrongCa = new pg.Pool(postgresConfiguration(fixture.connectionString, { certificateAuthority: rootCertificates[0]! }));
  const wrongHost = new pg.Pool(postgresConfiguration(fixture.connectionString.replace('@127.0.0.1:', '@localhost:'), { certificateAuthority: fixture.certificateAuthority }));
  try {
    assert.equal((await valid.query('SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()')).rows[0].ssl, true);
    await assert.rejects(wrongCa.query('SELECT 1'), (error: unknown) => {
      const code = (error as { code: string }).code;
      return ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'SELF_SIGNED_CERT_IN_CHAIN'].includes(code);
    });
    await assert.rejects(wrongHost.query('SELECT 1'), { code: 'ERR_TLS_CERT_ALTNAME_INVALID' });
  } finally { await Promise.all([valid.end(), wrongCa.end(), wrongHost.end()]); await fixture.cleanup(); }
});
