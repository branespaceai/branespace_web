import type { RegistryEnv } from './env';
import { commitGeneration } from './publication';
import { bytes, checked, hash, head, hex, metadataSet, putObject, type Metadata, type Role } from './publication_store';

async function sign(value: Metadata['signed'], role: 'timestamp' | 'snapshot', root: Metadata, encoded: string | undefined): Promise<Uint8Array> {
  checked(encoded, 'Registry renewal signing authority is unavailable.');
  const raw = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
  const privateKey = await crypto.subtle.importKey('pkcs8', raw, 'Ed25519', false, ['sign']);
  const keyid = root.signed.roles![role].keyids[0];
  const signature = hex(await crypto.subtle.sign('Ed25519', privateKey, bytes(value)));
  return bytes({ signed: value, signatures: [{ keyid, sig: signature }] });
}
export async function renewMetadata(env: RegistryEnv): Promise<void> {
  if (!env.REGISTRY_TUF_ROOT_SHA256) return;
  const current = await head(env); if (!current.generation) return;
  const refs = Object.fromEntries(['root', 'targets', 'snapshot', 'timestamp'].map(role => [role, current[(role + '_sha256') as keyof typeof current]])) as Record<Role, string>;
  // Normal renewal runs while the current metadata is still valid. After an
  // outage long enough to expire it, an explicit operator publication is required.
  const { raw, values } = await metadataSet(env, refs);
  if (Date.parse(values.timestamp.signed.expires) - Date.now() > 12 * 3600000) return;
  const expiry = (days: number) => new Date(Date.now() + days * 86400000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  if (Date.parse(values.snapshot.signed.expires) - Date.now() < 3.5 * 86400000) {
    raw.snapshot = await sign({ _type: 'snapshot', spec_version: '1.0.31', version: values.snapshot.signed.version + 1,
      expires: expiry(7), meta: { 'targets.json': { version: values.targets.signed.version,
        length: raw.targets.length, hashes: { sha256: refs.targets } } } }, 'snapshot', values.root, env.REGISTRY_TUF_SNAPSHOT_KEY);
    refs.snapshot = (await putObject(env, raw.snapshot)).sha256;
    values.snapshot = JSON.parse(new TextDecoder().decode(raw.snapshot)) as Metadata;
  }
  raw.timestamp = await sign({ _type: 'timestamp', spec_version: '1.0.31', version: values.timestamp.signed.version + 1,
    expires: expiry(1), meta: { 'snapshot.json': { version: values.snapshot.signed.version,
      length: raw.snapshot.length, hashes: { sha256: refs.snapshot } } } }, 'timestamp', values.root, env.REGISTRY_TUF_TIMESTAMP_KEY);
  refs.timestamp = (await putObject(env, raw.timestamp)).sha256;
  const verified = await metadataSet(env, refs);
  await commitGeneration(env, current, refs, verified.raw, verified.values,
    crypto.randomUUID().replaceAll('-', ''), await hash(bytes(refs)), 'renewal', []);
}
