import { strict as assert } from 'node:assert';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createIdentity, validateIssuer } from '../src/auth/config.ts';
import {
  Browser,
  authorization,
  close,
  exchange,
  listen,
  provision,
  verifyLogin,
  verifyRecovery,
} from './protocol-support.ts';

test('configuration requires TLS except loopback and refuses weak secrets', () => {
  assert.equal(validateIssuer('https://id.example.test'), 'https://id.example.test');
  for (const invalid of [
    'http://id.lan',
    'https://id.test/path',
    'https://user:password@id.test',
    'https://id.test/?token=x',
  ])
    assert.throws(() => validateIssuer(invalid));
  assert.throws(() =>
    createIdentity({
      issuer: 'https://id.test',
      secret: 'weak',
      database: new DatabaseSync(':memory:'),
    }),
  );
});

test('real HTTP OIDC login rejects replay, bad PKCE, registration and excess grants', async () => {
  const database = new DatabaseSync(':memory:');
  const runtime = await listen(database);
  try {
    const { userId, clientId } = await provision(runtime.config);
    const browser = new Browser(runtime.config.issuer);
    await verifyLogin(browser, clientId, userId);
    const code = await authorization(browser, clientId);
    assert.equal((await exchange(browser, code, { code_verifier: 'x'.repeat(43) })).status, 401);
    assert.equal(
      (
        await browser.request('/api/auth/oauth2/register', {
          client_name: 'unauthorized',
          redirect_uris: ['https://attacker.invalid/callback'],
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await browser.request('/api/auth/sign-up/email', {
          name: 'Unauthorized',
          email: 'other@example.invalid',
          password: 'never-create-this-account',
        })
      ).status,
      404,
    );
    assert.equal((await browser.request('/api/auth/token')).status, 404);
    const denied = await fetch(`${browser.issuer}/api/auth/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: 'unissued',
        client_id: clientId,
      }),
    });
    assert.equal(denied.status, 400);
    const session = await browser.request('/api/auth/get-session');
    assert.equal(session.status, 200);
    runtime.replace();
    assert.equal((await (await browser.request('/api/auth/get-session')).json()).user.id, userId);
    await browser.request('/api/auth/sign-out', {});
    assert.equal(await (await browser.request('/api/auth/get-session')).json(), null);
  } finally {
    await close(runtime.server);
    database.close();
  }
});

test('Core API access is purpose-bound to an explicitly linked resource', async () => {
  const database = new DatabaseSync(':memory:');
  const resource = 'https://workspace.example.invalid';
  const runtime = await listen(database, resource);
  try {
    const { clientId } = await provision(runtime.config);
    const browser = new Browser(runtime.config.issuer);
    const code = await authorization(browser, clientId, {
      scope: 'openid branespace:connect',
      resource,
    });
    const response = await exchange(browser, code, { resource });
    assert.equal(response.status, 200);
    const tokens = (await response.json()) as Record<string, string>;
    assert(tokens.access_token);
    const keys = createLocalJWKSet(await (await browser.request('/api/auth/jwks')).json());
    const verified = await jwtVerify(tokens.access_token, keys, {
      issuer: browser.issuer,
      audience: resource,
      algorithms: ['ES256'],
      typ: 'at+jwt',
    });
    assert.equal(verified.payload.client_id, clientId);
    assert.equal(verified.payload.scope, 'openid branespace:connect');
    assert.equal(typeof verified.payload.jti, 'string');
    assert.equal(Number(verified.payload.exp) - Number(verified.payload.iat), 300);
    assert(tokens.id_token);
    await assert.rejects(
      jwtVerify(tokens.id_token, keys, {
        issuer: browser.issuer,
        audience: resource,
        typ: 'at+jwt',
      }),
    );
    await assert.rejects(
      jwtVerify(tokens.access_token, keys, {
        issuer: browser.issuer,
        audience: 'https://other.invalid',
        typ: 'at+jwt',
      }),
    );
  } finally {
    await close(runtime.server);
    database.close();
  }
});

test('operator recovery consumes the library token once and revokes existing sessions', async () => {
  const database = new DatabaseSync(':memory:');
  const runtime = await listen(database);
  try {
    await provision(runtime.config);
    await verifyRecovery(runtime.config);
  } finally {
    await close(runtime.server);
    database.close();
  }
});

test('self-service registration verifies email, recovers once and retains mail outcomes through restart', async () => {
  const { readFile } = await import('node:fs/promises');
  const { randomBytes } = await import('node:crypto');
  const { EnrollmentStore } = await import('../src/enrollment/store.ts');
  const database = new DatabaseSync(':memory:');
  const runtime = await listen(database);
  const messages: import('@branespace/transactional-email').EmailMessage[] = [];
  const tasks: Promise<unknown>[] = [];
  let failMail = false;
  try {
    await provision(runtime.config);
    database.exec(await readFile('migrations/d1/0002_email_enrollment.sql', 'utf8'));
    const store = new EnrollmentStore({
      one: async <T>(sql: string, values: (string | number | null)[]) =>
        (database
          .prepare(sql)
          .get(
            Object.fromEntries(values.map((value, index) => ['$' + (index + 1), value])),
          ) as T) ?? null,
    });
    Object.assign(runtime.config, {
      enrollment: {
        store,
        from: 'noreply@example.invalid',
        background: (task: Promise<unknown>) => tasks.push(task),
        clientAddress: () => '127.0.0.1',
        mail: {
          send: async (input: import('@branespace/transactional-email').EmailMessage) => {
            if (failMail) throw new Error('Synthetic private provider response must not escape');
            messages.push(input);
            return { messageId: 'local-' + messages.length };
          },
        },
      },
    });
    runtime.replace();
    const browser = new Browser(runtime.config.issuer);
    const user = {
      name: 'New person <script>',
      email: 'new-person@example.invalid',
      password: randomBytes(24).toString('base64url'),
    };
    const flush = async () => {
      await Promise.all(tasks.splice(0));
    };
    const clearLimits = () => database.exec('DELETE FROM id_email_limits');
    const signup = await browser.request('/api/auth/sign-up/email', {
      ...user,
      callbackURL: runtime.config.issuer + '/sign-in?verified=1',
    });
    assert.equal(signup.status, 200);
    assert.equal((await signup.json()).token, null);
    await flush();
    assert.equal(messages.length, 1);
    assert.equal(messages[0]!.from, 'noreply@example.invalid');
    assert.equal(await (await browser.request('/api/auth/get-session')).json(), null);
    assert.equal(
      (await browser.request('/api/auth/sign-in/email', user)).status,
      403,
      'unverified login denied',
    );
    assert.equal(
      (await browser.request('/api/auth/send-verification-email', { email: user.email })).status,
      429,
      'recipient cooldown is durable',
    );
    runtime.replace();
    assert.equal(
      (await browser.request('/api/auth/send-verification-email', { email: user.email })).status,
      429,
      'cooldown survives runtime recreation',
    );
    const verification = messages[0]!.text.match(/http[^\s]+/)![0]!;
    assert.equal((await browser.request(verification)).status, 302);
    assert.equal((await browser.request('/api/auth/sign-in/email', user)).status, 200);
    assert.equal(
      (await (await browser.request('/api/auth/get-session')).json()).user.emailVerified,
      true,
    );
    clearLimits();
    const reset = await browser.request('/api/auth/request-password-reset', {
      email: user.email,
      redirectTo: runtime.config.issuer + '/reset-password',
    });
    assert.equal(reset.status, 200);
    await flush();
    assert.equal(messages.length, 2);
    const callback = await browser.request(messages[1]!.text.match(/http[^\s]+/)![0]!);
    const token = new URL(callback.headers.get('location')!).searchParams.get('token')!;
    const next = randomBytes(24).toString('base64url');
    assert.equal(
      (await browser.request('/api/auth/reset-password', { token, newPassword: next })).status,
      200,
    );
    assert.equal(
      (await browser.request('/api/auth/reset-password', { token, newPassword: next })).status,
      400,
      'one-use reset',
    );
    assert.equal(
      await (await browser.request('/api/auth/get-session')).json(),
      null,
      'reset revokes browser sessions',
    );
    clearLimits();
    assert.equal(
      (await browser.request('/api/auth/sign-up/email', user)).status,
      200,
      'duplicate signup is generic',
    );
    await flush();
    assert.equal(messages.length, 2);
    clearLimits();
    assert.equal(
      (
        await browser.request('/api/auth/request-password-reset', {
          email: 'missing@example.invalid',
          redirectTo: runtime.config.issuer + '/reset-password',
        })
      ).status,
      200,
    );
    await flush();
    assert.equal(messages.length, 2);
    clearLimits();
    assert.equal(
      (
        await browser.request('/api/auth/request-password-reset', {
          email: user.email,
          redirectTo: 'https://attacker.invalid/reset',
        })
      ).status,
      403,
      'external callback refused',
    );
    clearLimits();
    failMail = true;
    assert.equal(
      (
        await browser.request('/api/auth/request-password-reset', {
          email: user.email,
          redirectTo: runtime.config.issuer + '/reset-password',
        })
      ).status,
      200,
    );
    await flush();
    const receipt = database
      .prepare('SELECT state,receipt FROM id_email_deliveries ORDER BY rowid DESC LIMIT 1')
      .get();
    assert.equal(receipt!.state, 'outcome_unknown');
    assert.equal(receipt!.receipt, 'mail_outcome_unknown');
    assert(
      !JSON.stringify(database.prepare('SELECT * FROM id_email_deliveries').all()).includes(token),
    );
    runtime.replace();
    assert.equal(
      database.prepare('SELECT COUNT(*) AS total FROM id_email_deliveries').get()!.total,
      3,
    );
  } finally {
    await Promise.all(tasks);
    await close(runtime.server);
    database.close();
  }
});
