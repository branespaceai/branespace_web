import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { dirname, isAbsolute } from 'node:path';
import {
  operateIdentity,
  enableClientEmail,
  type OperatorCommand,
  type AccountInput,
} from '../../auth/operator.ts';
import type { ClientInput } from '../../auth/client-registration.ts';
import type { IdentityConfiguration } from '../../auth/config.ts';
import { rewrapIdentityKeys } from '../../auth/key-rewrap.ts';

export async function protectedText(path: string | undefined, maximum = 16_384): Promise<string> {
  if (!path || !isAbsolute(path)) throw new Error('Protected absolute file required.');
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (
      !stat.isFile() ||
      (stat.mode & 0o077) !== 0 ||
      stat.size > maximum ||
      stat.size === 0 ||
      (process.getuid && stat.uid !== process.getuid())
    )
      throw new Error('Protected input required.');
    const data = Buffer.alloc(maximum + 1);
    const { bytesRead } = await file.read(data, 0, data.length, 0);
    if (bytesRead > maximum) throw new Error('Input exceeds limit.');
    return data.subarray(0, bytesRead).toString('utf8');
  } finally {
    await file.close();
  }
}

export function exactObject(
  value: unknown,
  allowed: string[],
  required: string[],
): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid input.');
  const object = value as Record<string, unknown>;
  if (
    Object.keys(object).some((key) => !allowed.includes(key)) ||
    required.some((key) => !Object.hasOwn(object, key))
  )
    throw new Error('Invalid input.');
  return object;
}

export type RecoveryCommand =
  | 'recovery-capture'
  | 'recovery-reconcile'
  | 'recovery-repair-client'
  | 'recovery-finish';
export type FileOperatorCommand =
  | OperatorCommand
  | RecoveryCommand
  | 'rewrap-keys'
  | 'enable-client-email';
export function operatorCommand(value: string | undefined): FileOperatorCommand {
  if (
    ![
      'create-account',
      'create-client',
      'enable-client-email',
      'recover-account',
      'recovery-capture',
      'recovery-reconcile',
      'recovery-repair-client',
      'recovery-finish',
      'rewrap-keys',
    ].includes(value ?? '')
  )
    throw new Error('Invalid operation.');
  return value as FileOperatorCommand;
}
export function isRecoveryCommand(command: FileOperatorCommand): command is RecoveryCommand {
  return (
    command === 'recovery-capture' ||
    command === 'recovery-reconcile' ||
    command === 'recovery-repair-client' ||
    command === 'recovery-finish'
  );
}

export async function operateFromFiles(
  config: IdentityConfiguration,
  command: OperatorCommand | 'rewrap-keys' | 'enable-client-email',
  env: NodeJS.ProcessEnv = process.env,
  capturedClientInput?: unknown,
  onCredentialsRetained?: () => Promise<void>,
): Promise<Record<string, unknown>> {
  if (command === 'rewrap-keys') {
    if (env.ID_MAINTENANCE !== 'closed')
      throw new Error('Independent closed maintenance required.');
    return await rewrapIdentityKeys(config);
  }
  const keys =
    command === 'create-account'
      ? ['name', 'email', 'password']
      : command === 'recover-account'
        ? ['email', 'newPassword']
        : ['email', 'password'];
  const account = exactObject(
    JSON.parse(await protectedText(env.ID_ACCOUNT_INPUT_FILE)),
    ['create-client', 'enable-client-email'].includes(command) ? ['name', ...keys] : keys,
    keys,
  );
  if (
    Object.values(account).some(
      (value) => typeof value !== 'string' || !value || value.length > 4096,
    )
  )
    throw new Error('Invalid account input.');
  try {
    if (command === 'enable-client-email') {
      const client = exactObject(
        JSON.parse(await protectedText(env.ID_CLIENT_INPUT_FILE)),
        ['client_id', 'redirect_uri'],
        ['client_id', 'redirect_uri'],
      );
      if (
        Object.values(client).some(
          (value) => typeof value !== 'string' || !value || value.length > 2048,
        )
      )
        throw new Error('Invalid client input');
      return await enableClientEmail(
        config,
        account as unknown as AccountInput,
        client as { client_id: string; redirect_uri: string },
      );
    }
    if (command !== 'create-client' && command !== 'repair-client')
      return await operateIdentity(config, command, account as unknown as AccountInput);
    const client = exactObject(
      capturedClientInput ?? JSON.parse(await protectedText(env.ID_CLIENT_INPUT_FILE)),
      command === 'repair-client'
        ? ['client_id', 'client_name', 'redirect_uris', 'purpose']
        : ['client_name', 'redirect_uris', 'purpose', 'contact_email'],
      command === 'repair-client'
        ? ['client_id', 'client_name', 'redirect_uris', 'purpose']
        : ['client_name', 'redirect_uris'],
    );
    const output = env.ID_CLIENT_OUTPUT_FILE;
    if (!output || !isAbsolute(output)) throw new Error('New protected output required.');
    // Reserve custody before the first durable client mutation; never overwrite.
    const destination = await open(output, 'wx', 0o600);
    try {
      await destination.sync();
      const parent = await open(dirname(output), constants.O_RDONLY);
      try {
        await parent.sync();
      } finally {
        await parent.close();
      }
      const retain = async (value: unknown) => {
        const data = Buffer.from(JSON.stringify(value) + '\n');
        await destination.writeFile(data);
        await destination.sync();
      };
      await operateIdentity(
        config,
        command,
        account as unknown as AccountInput,
        client as unknown as ClientInput,
        async (created) => {
          await retain({
            ...created,
            provisioning: command === 'repair-client' ? 'repair_prepared' : 'creation_confirmed',
          });
          await onCredentialsRetained?.();
        },
      );
      return { clientCredentialsWritten: true };
    } finally {
      await destination.close();
    }
  } finally {
    for (const key of Object.keys(account)) delete account[key];
  }
}
