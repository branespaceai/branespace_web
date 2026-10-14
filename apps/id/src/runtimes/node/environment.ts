import { smtpBinding } from '@branespace/transactional-email/smtp';
import { EnrollmentStore } from '../../enrollment/store.ts';
import { protectedText, exactObject } from './operator-files.ts';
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
  const certificateAuthority = process.env.ID_DATABASE_CA_FILE
    ? await secretFile('ID_DATABASE_CA_FILE')
    : undefined;
  const database = new pg.Pool(
    postgresConfiguration(connectionString, { mode, certificateAuthority }),
  );
  try {
    let enrollment;
    if (process.env.ID_ENROLLMENT !== undefined) {
      if (process.env.ID_ENROLLMENT !== 'enabled') throw new Error('Unknown ID enrollment mode');
      const input = exactObject(
        JSON.parse(await protectedText(process.env.ID_SMTP_CONFIG_FILE)),
        ['host', 'port', 'username', 'password', 'certificateAuthority'],
        ['host', 'port'],
      );
      if (
        typeof input.host !== 'string' ||
        typeof input.port !== 'number' ||
        ['username', 'password', 'certificateAuthority'].some(
          (key) => input[key] !== undefined && typeof input[key] !== 'string',
        )
      )
        throw new Error('Invalid protected SMTP configuration');
      const mail = smtpBinding(input as unknown as Parameters<typeof smtpBinding>[0]);
      const store = new EnrollmentStore({
        one: async <T>(sql: string, values: (string | number | null)[]) =>
          ((await database.query(sql, values)).rows[0] as T) ?? null,
      });
      // The HTTP boundary replaces this header from the actual socket address.
      enrollment = {
        from: process.env.MAIL_FROM ?? '',
        mail,
        store,
        clientAddress: (request?: Request) =>
          request?.headers.get('x-brane-client-address') ?? 'unknown',
        background: (task: Promise<unknown>) => {
          void task.catch(() => undefined);
        },
      };
      await store.clean(); // Refuse enrollment startup when its explicit migration is missing.
    }
    return { issuer, ...secrets, database, coreResource: process.env.ID_CORE_RESOURCE, enrollment };
  } catch (error) {
    await database.end();
    throw error;
  }
}
