import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { getAuthTables } from 'better-auth/db';
import { getMigrations } from 'better-auth/db/migration';
import { postgresConfiguration, type DatabaseTransport } from '../src/runtimes/node/database.ts';
import { identityOptions } from '../src/auth/config.ts';

const engine = process.argv[2];
if (engine !== 'd1' && engine !== 'postgres') throw new Error('Expected d1 or postgres.');
const database = engine === 'd1' ? new DatabaseSync(':memory:') : new pg.Pool(postgresConfiguration((await readFile(process.env.ID_DATABASE_URL_FILE!, 'utf8')).trim(), {
  mode: process.env.ID_DATABASE_TRANSPORT as DatabaseTransport['mode'],
  certificateAuthority: process.env.ID_DATABASE_CA_FILE ? await readFile(process.env.ID_DATABASE_CA_FILE, 'utf8') : undefined,
}));
try {
  const options = identityOptions({ issuer: 'https://schema.example.invalid', secret: randomBytes(48).toString('base64url'), database });
  const plan = await getMigrations(options);
  if (plan.toBeAdded.length || plan.toBeCreated.length !== Object.keys(getAuthTables(options)).length) throw new Error('Generate the baseline only against an empty, independently owned ID namespace.');
  if (engine === 'postgres') process.stdout.write('BEGIN;\n');
  process.stdout.write('-- Generated from better-auth 1.7.7 and @better-auth/oauth-provider 1.7.7.\n');
  process.stdout.write('-- Operator-applied baseline; runtime startup never executes this file.\n');
  process.stdout.write(await plan.compileMigrations());
  if (engine === 'postgres') process.stdout.write("\nCREATE TABLE id_schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP);\nINSERT INTO id_schema_migrations (version) VALUES ('0001_identity');\nCOMMIT;\n");
} finally { if (database instanceof DatabaseSync) database.close(); else await database.end(); }
