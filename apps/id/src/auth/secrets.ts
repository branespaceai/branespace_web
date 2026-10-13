import type { BetterAuthOptions } from 'better-auth';

type Key = NonNullable<BetterAuthOptions['secrets']>[number];
export interface IdentitySecrets { secret: string; secrets?: Key[] }
const validSecret = (value: unknown): value is string => typeof value === 'string' && value.length >= 32 && value.length <= 512;

// Explicit ID configuration always supplies a versioned set, so unrelated
// BETTER_AUTH_* environment variables cannot select authentication keys.
export function identitySecrets(config: IdentitySecrets): { secret: string; secrets: Key[] } {
  const keys = config.secrets ?? [{ version: 0, value: config.secret }];
  if (!validSecret(config.secret) || !Array.isArray(keys) || keys.length < 1 || keys.length > 8
    || keys.some((key) => !key || Object.keys(key).sort().join(',') !== 'value,version'
      || !Number.isSafeInteger(key.version) || key.version < 0 || !validSecret(key.value))
    || new Set(keys.map((key) => key.version)).size !== keys.length
    || new Set(keys.map((key) => key.value)).size !== keys.length) throw new Error('Invalid ID secret configuration.');
  return { secret: config.secret, secrets: keys.map((key) => ({ ...key })) };
}

// The entire serialized value remains a secret: protected Node/operator file,
// or encrypted Worker secret binding. No keys belong in ordinary settings.
export function readIdentitySecret(input: string): { secret: string; secrets: Key[] } {
  const text = input.trim();
  if (!text.startsWith('{')) return identitySecrets({ secret: text });
  let value: Record<string, unknown>;
  try { value = JSON.parse(text); } catch { throw new Error('Invalid ID secret configuration.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).some((key) => !['format', 'keys', 'legacy'].includes(key))
    || value.format !== 'braneid-keys-v1' || !Array.isArray(value.keys)
    || (value.legacy !== undefined && !validSecret(value.legacy))) throw new Error('Invalid ID secret configuration.');
  return identitySecrets({ secret: (value.legacy ?? value.keys[0]?.value) as string, secrets: value.keys as Key[] });
}
