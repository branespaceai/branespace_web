import { strict as assert } from 'node:assert';
import { test, after } from 'node:test';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fixture, Browser, registryOrigin, issuer, account } from './identity-support.ts';
const dir = await mkdtemp(join(tmpdir(), 'registry-notifications-'));
after(() => rm(dir, { recursive: true, force: true }));
await build({
  stdin: {
    contents:
      "export * from './src/contributors/notifications/delivery'; export * from './src/contributors/notifications/storage'; export * from './src/contributors/intake/storage'; export { default as worker } from './src/worker/index';",
    resolveDir: process.cwd() + '/apps/registry',
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: join(dir, 'mail.cjs'),
});
const lib = createRequire(import.meta.url)(join(dir, 'mail.cjs'));

test('consented verified contact enables notifications; claims never grant reviewer access', async () => {
  const f = await fixture('worker', true, true);
  try {
    const browser = new Browser(f.transport);
    const api = (path: string, body?: unknown) =>
      browser.request(registryOrigin + '/api/contributors/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { origin: registryOrigin, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    assert.equal((await browser.request(await browser.login(account, 'openid email'))).status, 303);
    assert.equal(
      (await (await api('profile')).json()).notifications,
      null,
      'unverified email not admitted',
    );
    assert.equal((await api('profile', { displayName: 'New publisher' })).status, 403);
    await (await f.operator.$context).internalAdapter.updateUser(f.userId, { emailVerified: true });
    await browser.request(registryOrigin + '/api/account/logout', {
      method: 'POST',
      headers: { origin: registryOrigin },
    });
    assert.equal((await browser.request(await browser.login(account, 'openid email'))).status, 303);
    let profile = await (await api('profile')).json();
    assert.equal(profile.notifications.email, account.email);
    assert.equal(profile.reviewer, false);
    assert.equal((await api('profile', { displayName: 'New publisher' })).status, 201);
    assert.equal((await api('notifications', { enabled: false })).status, 200);
    await browser.request(registryOrigin + '/api/account/logout', {
      method: 'POST',
      headers: { origin: registryOrigin },
    });
    assert.equal((await browser.request(await browser.login(account, 'openid email'))).status, 303);
    profile = await (await api('profile')).json();
    assert.equal(profile.notifications.enabled, 0, 'new claim preserves opt-out');
    const sent: any[] = [];
    const env: any = {
      REGISTRY_DB: f.registryDb,
      REGISTRY_EMAIL: 'enabled',
      REGISTRY_ORIGIN: registryOrigin,
      REGISTRY_ID_ISSUER: issuer,
      MAIL_FROM: 'noreply@example.invalid',
      EMAIL: {
        send: async (input: any) => {
          sent.push(input);
          return { messageId: 'mail-' + sent.length };
        },
      },
    };
    const now = Math.floor(Date.now() / 1000),
      created = new Date().toISOString();
    await f.registryDb
      .prepare(
        "INSERT INTO registry_reviewer_invitations(email,issuer,state,created_at,updated_at) VALUES (?,?,'pending',?,?)",
      )
      .bind(account.email, issuer, created, created)
      .run();
    const queue = async (id: string) =>
      f.registryDb
        .prepare(
          "INSERT INTO registry_email_outbox(id,kind,issuer,recipient,invitation_created_at,state,created_at,updated_at) VALUES (?,'invitation',?,?,?,'queued',?,?)",
        )
        .bind(id, issuer, account.email, created, now, now)
        .run();
    await queue('invite-once');
    const scheduled = async () => {
      const tasks: Promise<unknown>[] = [];
      await lib.worker.scheduled({}, env, {
        waitUntil: (task: Promise<unknown>) => tasks.push(task),
      });
      await Promise.all(tasks);
    };
    await Promise.all([scheduled(), scheduled()]);
    assert.equal(sent.length, 1, 'atomic claim sends once under concurrent schedulers');
    assert.equal(sent[0].from, 'noreply@example.invalid');
    assert(sent[0].text.includes(issuer + '/sign-up'));
    assert.equal(
      (
        await f.registryDb
          .prepare('SELECT state FROM registry_email_outbox WHERE id=?')
          .bind('invite-once')
          .first()
      )?.state,
      'accepted',
    );
    assert.equal(
      (await (await api('profile')).json()).reviewer,
      false,
      'invitation is not membership',
    );
    await queue('invite-unknown');
    env.EMAIL.send = async () => {
      throw new Error('private provider diagnostic');
    };
    await lib.dispatchNotifications(env);
    await lib.dispatchNotifications(env);
    const failed = await f.registryDb
      .prepare('SELECT state,receipt FROM registry_email_outbox WHERE id=?')
      .bind('invite-unknown')
      .first();
    assert.equal(failed?.state, 'outcome_unknown');
    assert.equal(failed?.receipt, 'mail_outcome_unknown');
    await queue('invite-revoked');
    await f.registryDb
      .prepare("UPDATE registry_reviewer_invitations SET state='cancelled' WHERE email=?")
      .bind(account.email)
      .run();
    await lib.dispatchNotifications(env);
    assert.equal(
      (
        await f.registryDb
          .prepare('SELECT state FROM registry_email_outbox WHERE id=?')
          .bind('invite-revoked')
          .first()
      )?.state,
      'cancelled',
    );
    await api('notifications', { enabled: true });
    env.EMAIL.send = async (input: any) => {
      sent.push(input);
      return { messageId: 'mail-' + sent.length };
    };
    await f.registryDb
      .prepare(
        "INSERT INTO registry_reviewer_memberships(issuer,subject,state,revision,created_at) VALUES (?,'independent-reviewer','active',1,?)",
      )
      .bind(issuer, created)
      .run();
    await lib.refreshContact(env, {
      issuer,
      subject: 'independent-reviewer',
      email: 'reviewer@example.invalid',
    });
    const publisher = (await (await api('profile')).json()).publisher;
    const metadata = {
      pluginId: publisher.id + '.mailproof',
      version: '0.1.0',
      name: 'Mail proof',
      summary: 'Title records',
      description: 'No private evidence in notifications',
      license: 'MIT',
      repository: 'https://github.com/example/contribution',
      commit: 'a'.repeat(40),
      subpath: 'plugin',
      packageSha256: 'b'.repeat(64),
      packageSize: 100,
      platforms: ['darwin'],
      architectures: ['arm64'],
      coreVersion: '0.1.0rc1',
    };
    const createdSubmission = await api('submissions', metadata);
    assert.equal(createdSubmission.status, 201);
    const submission = await createdSubmission.json(),
      store = new lib.SubmissionStore(env);
    let row = await store.get(submission.id);
    for (const state of ['uploading', 'uploaded', 'validating', 'needs_review'])
      row = await store.transition(row, state, 'validator', 'fixture', {
        report: { private: 'DO_NOT_EMAIL' },
      });
    await lib.dispatchNotifications(env);
    assert.equal(
      sent.length,
      3,
      'publisher and independent reviewer receive current-state notices',
    );
    assert(sent.some((message) => message.to === 'reviewer@example.invalid'));
    assert(sent.every((message) => !JSON.stringify(message).includes('DO_NOT_EMAIL')));
    row = await store.transition(row, 'changes_requested', 'reviewer', 'fixture');
    await lib.enqueueEvents(env);
    await api('notifications', { enabled: false });
    await lib.dispatchNotifications(env);
    assert.equal(sent.length, 3, 'opt-out is checked again at dispatch');
    await api('notifications', { enabled: true });
    for (const state of ['approved', 'publishing', 'published'])
      row = await store.transition(row, state, 'signer', 'fixture');
    await lib.dispatchNotifications(env);
    assert.equal(sent.length, 4);
    assert(sent.at(-1).text.includes('published and available'));
    await lib.dispatchNotifications(env);
    assert.equal(sent.length, 4, 'durable event cursor prevents replay');
    f.faults.userinfoMismatch = true;
    assert.equal(
      (await browser.request(await browser.login(account, 'openid email'))).status,
      503,
      'UserInfo must match the signed ID-token subject',
    );
  } finally {
    await f.close();
  }
});

test('operator invitation binding requires a fresh matching contact even for an existing reviewer', () => {
  execFileSync(
    'python3',
    [
      '-c',
      `
import importlib.util, sqlite3, sys, contextlib, io
spec=importlib.util.spec_from_file_location('admin','apps/registry/scripts/contributors-admin.py')
admin=importlib.util.module_from_spec(spec);spec.loader.exec_module(admin)
db=sqlite3.connect(':memory:')
db.executescript("""
CREATE TABLE registry_reviewer_invitations(email TEXT PRIMARY KEY,issuer TEXT,state TEXT,subject TEXT,created_at TEXT,updated_at TEXT);
CREATE TABLE registry_reviewer_memberships(issuer TEXT,subject TEXT,state TEXT,revision INTEGER,created_at TEXT,PRIMARY KEY(issuer,subject));
CREATE TABLE registry_email_contacts(issuer TEXT,subject TEXT,email TEXT,expires_at INTEGER);
CREATE TABLE registry_app_sessions(issuer TEXT,subject TEXT,expires_at INTEGER);
""")
issuer=admin.ISSUER
# Existing authority must not bypass invitation contact/identity verification.
db.execute("INSERT INTO registry_reviewer_memberships VALUES (?,?,'active',1,'now')",(issuer,'person'))
db.execute("INSERT INTO registry_reviewer_invitations VALUES (?,?,'pending',NULL,'now','now')",('owner@example.invalid',issuer))
db.execute("INSERT INTO registry_email_contacts VALUES (?,?,?,unixepoch()+300)",(issuer,'person','different@example.invalid'))
db.execute("INSERT INTO registry_app_sessions VALUES (?,?,unixepoch()+300)",(issuer,'person'))
def execute(sql):
 db.executescript(sql)
 return []
admin.execute=execute
sys.argv=['contributors-admin','bind','owner@example.invalid','--subject','person']
def bind():
 with contextlib.redirect_stdout(io.StringIO()):admin.main()
bind()
assert db.execute('SELECT state FROM registry_reviewer_invitations').fetchone()[0]=='pending'
db.execute("UPDATE registry_email_contacts SET email='owner@example.invalid',expires_at=0")
bind()
assert db.execute('SELECT state FROM registry_reviewer_invitations').fetchone()[0]=='pending'
db.execute('UPDATE registry_email_contacts SET expires_at=unixepoch()+300')
bind()
assert db.execute('SELECT state,subject FROM registry_reviewer_invitations').fetchone()==('bound','person')
`,
    ],
    { stdio: 'pipe' },
  );
});
