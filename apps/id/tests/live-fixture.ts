import { DatabaseSync } from 'node:sqlite';
import { writeFile, unlink } from 'node:fs/promises';
import { account, listen, provision, close } from './protocol-support.ts';

const path = process.env.ID_FIXTURE_INFO_FILE;
if (!path) throw new Error('ID_FIXTURE_INFO_FILE is required');
const database = new DatabaseSync(':memory:');
const runtime = await listen(database, 'https://workspace.example.invalid');
const registration = await provision(runtime.config, 'http://127.0.0.1:31337/oidc/callback');
await writeFile(path, JSON.stringify({ issuer: runtime.config.issuer, ...registration, account }), { mode: 0o600 });
process.stdout.write('Disposable ID interoperability fixture is ready. Credentials remain in the protected fixture file.\n');
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => { void close(runtime.server).then(async () => { database.close(); await unlink(path); }); });
