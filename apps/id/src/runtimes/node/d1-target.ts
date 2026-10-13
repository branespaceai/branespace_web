import { isAbsolute } from 'node:path';
import { validateIssuer } from '../../auth/config.ts';
import { exactObject } from './operator-files.ts';

interface CommonTarget { issuer: string; database_id: string; secret_file: string; core_resource?: string }
export type D1Target = CommonTarget & (
  { mode: 'local'; persistence_path: string } |
  { mode: 'remote'; account_id: string; api_token_file: string }
);

export function d1Target(value: unknown): D1Target {
  const common = ['mode', 'issuer', 'database_id', 'secret_file', 'core_resource'];
  const initial = exactObject(value, [...common, 'persistence_path', 'account_id', 'api_token_file'], common.filter((key) => key !== 'core_resource'));
  const remote = initial.mode === 'remote';
  if (!remote && initial.mode !== 'local') throw new Error('Explicit D1 mode required.');
  const specific = remote ? ['account_id', 'api_token_file'] : ['persistence_path'];
  const target = exactObject(initial, [...common, ...specific], [...common.filter((key) => key !== 'core_resource'), ...specific]);
  if (Object.values(target).some((item) => typeof item !== 'string' || !item || item.length > 4096)) throw new Error('Invalid D1 target.');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(target.database_id as string)) throw new Error('Exact D1 identity required.');
  if (validateIssuer(target.issuer as string) !== target.issuer) throw new Error('Exact issuer origin required.');
  for (const key of remote ? ['secret_file', 'api_token_file'] : ['secret_file', 'persistence_path']) {
    if (!isAbsolute(target[key] as string)) throw new Error('Absolute path required.');
  }
  if (remote && (!/^[0-9a-f]{32}$/.test(target.account_id as string) || !String(target.issuer).startsWith('https:'))) throw new Error('Explicit HTTPS remote target required.');
  return target as unknown as D1Target;
}
