import { symmetricDecrypt, symmetricEncrypt, parseEnvelope } from 'better-auth/crypto';
import { createIdentity, type IdentityConfiguration } from './config.ts';
import { identitySecrets } from './secrets.ts';

type Row = Record<string, unknown> & { id: string };
// Independently authorized operator, under continuously closed writer/ingress
// exclusion. Interrupted writes retain the configured overlap and explicitly resume.
export async function rewrapIdentityKeys(config: IdentityConfiguration) {
  const context = await createIdentity(config).$context;
  if (!context.checkSchema) throw new Error('Schema validation unavailable.');
  await context.checkSchema();
  const adapter = context.adapter;
  const rows = async (model: string, maximum: number) => {
    const data = await adapter.findMany<Row>({ model, limit: maximum + 1, sortBy: { field: 'id', direction: 'asc' } });
    if (data.length > maximum) throw new Error('Key rotation exceeds its supported profile.');
    return data;
  };
  const accounts = await rows('account', 10_000), clients = await rows('oauthClient', 10_000);
  if (accounts.some((row) => row.providerId !== 'credential' || row.accessToken || row.refreshToken || row.idToken)
    || clients.some((row) => !['none', 'client_secret_post'].includes(String(row.tokenEndpointAuthMethod))
      || (row.subjectType != null && row.subjectType !== 'public'))) {
    throw new Error('Unsupported key-rotation credential profile.');
  }
  const current = identitySecrets(config).secrets[0]!;
  const currentOnly = { keys: new Map([[current.version, current.value]]), currentVersion: current.version };
  const prepared: { id: string; before: string; after: string }[] = [];
  // Validate every existing ciphertext before modifying any key. The library
  // owns envelope parsing, encryption and decryption; no custom crypto format.
  for (const row of await rows('jwks', 1_000)) {
    if (typeof row.privateKey !== 'string') throw new Error('Invalid encrypted signing key.');
    const encrypted = JSON.parse(row.privateKey);
    if (typeof encrypted !== 'string') throw new Error('Encrypted signing key required.');
    const clear = await symmetricDecrypt({ key: context.secretConfig, data: encrypted });
    if (parseEnvelope(encrypted)?.version === current.version) {
      await symmetricDecrypt({ key: currentOnly, data: encrypted });
      continue;
    }
    const after = await symmetricEncrypt({ key: currentOnly, data: clear });
    if (await symmetricDecrypt({ key: currentOnly, data: after }) !== clear) throw new Error('Re-encryption verification failed.');
    prepared.push({ id: row.id, before: row.privateKey, after: JSON.stringify(after) });
  }
  for (const item of prepared) {
    const updated = await adapter.update<Row>({ model: 'jwks', where: [
      { field: 'id', value: item.id }, { field: 'privateKey', value: item.before },
    ], update: { privateKey: item.after } });
    if (updated?.privateKey !== item.after) throw new Error('Signing key changed during rotation.');
  }
  // Actual stored state must be decryptable after all old keys are removed.
  for (const row of await rows('jwks', 1_000)) {
    await symmetricDecrypt({ key: currentOnly, data: JSON.parse(String(row.privateKey)) });
  }
  return { encryptionKeysRewrapped: true };
}
