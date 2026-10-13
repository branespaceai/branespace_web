import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { rootCertificates } from 'node:tls';
import pg from 'pg';
import { postgresConfiguration } from '../src/runtimes/node/database.ts';
import { postgresTlsFixture } from './postgres-tls-fixture.ts';

test(
  'actual PostgreSQL TLS verifies both CA and server identity',
  { skip: process.env.ID_TEST_DOCKER_TLS !== '1' },
  async () => {
    const fixture = await postgresTlsFixture();
    const valid = new pg.Pool(
      postgresConfiguration(fixture.connectionString, {
        certificateAuthority: fixture.certificateAuthority,
      }),
    );
    const wrongCa = new pg.Pool(
      postgresConfiguration(fixture.connectionString, {
        certificateAuthority: rootCertificates[0]!,
      }),
    );
    const wrongHost = new pg.Pool(
      postgresConfiguration(fixture.connectionString.replace('@127.0.0.1:', '@localhost:'), {
        certificateAuthority: fixture.certificateAuthority,
      }),
    );
    try {
      assert.equal(
        (await valid.query('SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()')).rows[0].ssl,
        true,
      );
      await assert.rejects(wrongCa.query('SELECT 1'), (error: unknown) => {
        const code = (error as { code: string }).code;
        return [
          'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
          'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
          'SELF_SIGNED_CERT_IN_CHAIN',
        ].includes(code);
      });
      await assert.rejects(wrongHost.query('SELECT 1'), { code: 'ERR_TLS_CERT_ALTNAME_INVALID' });
    } finally {
      await Promise.all([valid.end(), wrongCa.end(), wrongHost.end()]);
      await fixture.cleanup();
    }
  },
);

test('private enrollment SMTP verifies TLS and rejects an untrusted relay certificate', async () => {
  const { createServer } = await import('node:net');
  const { TLSSocket, createSecureContext } = await import('node:tls');
  const { execFileSync } = await import('node:child_process');
  const { mkdtemp, readFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { smtpBinding } = await import('@branespace/transactional-email/smtp');
  const { message, deliver } = await import('@branespace/transactional-email');
  const dir = await mkdtemp(join(tmpdir(), 'braneid-smtp-'));
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      '-keyout',
      join(dir, 'key.pem'),
      '-out',
      join(dir, 'cert.pem'),
    ],
    { stdio: 'ignore' },
  );
  const cert = await readFile(join(dir, 'cert.pem'), 'utf8'),
    key = await readFile(join(dir, 'key.pem'), 'utf8');
  const connections = new Set<import('node:net').Socket>();
  const received: string[] = [];
  const server = createServer((socket) => {
    connections.add(socket);
    socket.on('close', () => connections.delete(socket));
    socket.on('error', () => undefined);
    let data = '',
      encrypted = false,
      inBody = false,
      body = '';
    let active: import('node:net').Socket = socket;
    const onData = (chunk: Buffer) => {
      data += chunk.toString();
      while (data.includes('\r\n')) {
        const at = data.indexOf('\r\n'),
          line = data.slice(0, at);
        data = data.slice(at + 2);
        if (inBody) {
          if (line === '.') {
            received.push(body);
            inBody = false;
            active.write('250 accepted\r\n');
          } else body += line + '\n';
          continue;
        }
        if (line.startsWith('EHLO'))
          active.write(
            encrypted
              ? '250 smtp.example.invalid\r\n'
              : '250-smtp.example.invalid\r\n250 STARTTLS\r\n',
          );
        else if (line === 'STARTTLS') {
          active.write('220 Upgrade TLS\r\n');
          socket.removeListener('data', onData);
          active = new TLSSocket(socket, {
            isServer: true,
            secureContext: createSecureContext({ key, cert }),
          });
          active.on('error', () => active.destroy());
          active.on('data', onData);
          encrypted = true;
        } else if (line.startsWith('MAIL FROM:') || line.startsWith('RCPT TO:')) {
          assert(encrypted, 'no mail envelope before TLS');
          active.write('250 OK\r\n');
        } else if (line === 'DATA') {
          inBody = true;
          active.write('354 Send message\r\n');
        } else if (line === 'QUIT') active.end('221 Bye\r\n');
        else active.write('500 Unsupported\r\n');
      }
    };
    socket.on('data', onData);
    socket.write('220 smtp.example.invalid\r\n');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const target = server.address();
  assert(target && typeof target === 'object');
  const input = message(
    'noreply@example.invalid',
    'proof@example.invalid',
    'Verification',
    ['Synthetic mail only'],
    { label: 'Verify', url: 'https://id.example.invalid/verify' },
  );
  try {
    const good = await deliver(
      smtpBinding({ host: '127.0.0.1', port: target.port, certificateAuthority: cert }),
      input,
    );
    assert.equal(good.state, 'accepted');
    assert.equal(received.length, 1);
    const bad = await deliver(smtpBinding({ host: '127.0.0.1', port: target.port }), input);
    assert.equal(bad.state, 'outcome_unknown');
    assert.equal(received.length, 1, 'untrusted TLS sends no content');
  } finally {
    for (const socket of connections) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(dir, { recursive: true, force: true });
  }
});
