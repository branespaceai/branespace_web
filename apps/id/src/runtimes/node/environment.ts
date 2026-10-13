import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { postgresConfiguration, type DatabaseTransport } from './database.ts';
import { validateIssuer } from '../../auth/config.ts';
import { readIdentitySecret } from '../../auth/secrets.ts';

async function secretFile(name: string): Promise<string> {
  const path = process.env[name];
  if (!path) throw new Error(`Missing ${name}: provide an operator-managed secret file.`);
  return (await readFile(path, 'utf8')).trim();
}

export async function nodeConfiguration() {
  const issuer = validateIssuer(process.env.ID_ISSUER ?? '');
  const secrets = readIdentitySecret(await secretFile('ID_SECRET_FILE'));
  const connectionString = await secretFile('ID_DATABASE_URL_FILE');
  const mode = process.env.ID_DATABASE_TRANSPORT as DatabaseTransport['mode'];
  const certificateAuthority = process.env.ID_DATABASE_CA_FILE ? await secretFile('ID_DATABASE_CA_FILE') : undefined;
  const database = new pg.Pool(postgresConfiguration(connectionString, { mode, certificateAuthority }));
  return { issuer, ...secrets, database, coreResource: process.env.ID_CORE_RESOURCE };
}
