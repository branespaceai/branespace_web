// Isolated API fault injection; the real library still owns account/client writes.
import { strict as assert } from 'node:assert';
import { mock } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { betterAuth as original } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';

let signOutFailure = false;
let created: { client_id: string; client_secret?: string | null } | undefined;
let creates = 0;
mock.module('better-auth', { namedExports: { betterAuth: (...args: Parameters<typeof original>) => {
  const auth = original(...args);
  const api = auth.api as unknown as Record<string, (...args: any[]) => any>;
  return { ...auth, api: { ...api,
    adminCreateOAuthClient: async (...input: unknown[]) => {
      creates++; created = await api.adminCreateOAuthClient!(...input); return created;
    },
    signOut: async (...input: unknown[]) => {
      if (signOutFailure) throw new Error('Injected final sign-out failure.');
      return api.signOut!(...input);
    },
  } };
} } });
const { identityOptions } = await import('../src/auth/config.ts');
const { operateFromFiles } = await import('../src/runtimes/node/operator-files.ts');
for (const failure of ['resource', 'link', 'signout']) {
  const root = await mkdtemp(join(tmpdir(), 'id-custody-'));
  const database = new DatabaseSync(':memory:');
  try {
    const config = { issuer: 'https://id.example.invalid', secret: randomBytes(48).toString('base64url'),
      database, coreResource: 'https://workspace.example.invalid' };
    await (await getMigrations(identityOptions(config, true))).runMigrations();
    const account = { name: 'Synthetic Operator', email: 'operator@example.invalid', password: randomBytes(32).toString('base64url') };
    const accountFile = join(root, 'account.json'), clientFile = join(root, 'client.json'), outputFile = join(root, 'client-output.json');
    const env = { ID_ACCOUNT_INPUT_FILE: accountFile, ID_CLIENT_INPUT_FILE: clientFile, ID_CLIENT_OUTPUT_FILE: outputFile };
    await writeFile(accountFile, JSON.stringify(account), { mode: 0o600 });
    await operateFromFiles(config, 'create-account', env);
    await writeFile(clientFile, JSON.stringify({ client_name: 'Disposable',
      purpose: failure === 'signout' ? 'identity' : 'core',
      redirect_uris: [failure === 'signout' ? 'https://registry.example.invalid/callback' : 'http://127.0.0.1:49152/oidc/callback'],
    }), { mode: 0o600 });
    if (failure !== 'signout') database.exec(`CREATE TRIGGER injected_failure BEFORE INSERT ON "${failure === 'resource' ? 'oauthResource' : 'oauthClientResource'}" BEGIN SELECT RAISE(ABORT, 'Injected post-create failure'); END`);
    signOutFailure = failure === 'signout'; creates = 0; created = undefined;
    await assert.rejects(operateFromFiles(config, 'create-client', env));
    assert.equal(creates, 1);
    const captured = created as { client_id: string; client_secret?: string | null } | undefined;
    assert(captured);
    const retained = JSON.parse(await readFile(outputFile, 'utf8'));
    assert.deepEqual(retained, { clientId: captured.client_id,
      ...(captured.client_secret === undefined ? {} : { clientSecret: captured.client_secret }),
      provisioning: 'creation_confirmed' });
    if (failure === 'signout') assert.equal(typeof retained.clientSecret, 'string');
    assert.equal((database.prepare('SELECT COUNT(*) AS n FROM "oauthClient"').get() as { n: number }).n, 1);
    await assert.rejects(operateFromFiles(config, 'create-client', env));
    assert.equal(creates, 1, 'reserved custody prevents a second client effect');
  } finally { signOutFailure = false; database.close(); await rm(root, { recursive: true, force: true }); }
}
process.stdout.write('post-create-custody-retained\n');
