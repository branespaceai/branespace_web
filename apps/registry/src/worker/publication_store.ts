import type { RegistryEnv } from './env';

export const METADATA_BASE = '/api/registry/v1/tuf/metadata/';
export const TARGET_BASE = '/api/registry/v1/tuf/targets/';
export const MAX_OBJECT = 67_108_864;
export const ROLE_LIMITS = { root: 65_536, timestamp: 16_384, snapshot: 262_144, targets: 8_388_608 };
export type Role = keyof typeof ROLE_LIMITS;
export type ObjectRef = { sha256: string; sizeBytes: number };
export type Target = { length: number; hashes: { sha256: string } };
export type Metadata = { signatures: { keyid: string; sig: string }[]; signed: {
  _type: Role; spec_version: string; version: number; expires: string;
  consistent_snapshot?: boolean;
  keys?: Record<string, { keytype: string; scheme: string; keyval: { public: string } }>;
  roles?: Record<Role, { keyids: string[]; threshold: number }>;
  targets?: Record<string, Target>;
  meta?: Record<string, Target & { version: number }>;
} };
export type PublicationHead = { generation: string; root_sha256: string | null; targets_sha256: string | null;
  snapshot_sha256: string | null; timestamp_sha256: string | null; updated_at: string };

export function checked(condition: unknown, message = 'Publication candidate failed validation.'): asserts condition {
  if (!condition) throw new Error(message);
}
export function sha(value: unknown): string {
  checked(typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)); return value;
}
export function canonical(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') { checked(Number.isSafeInteger(value)); return String(value); }
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  checked(typeof value === 'object' && value !== null);
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical((value as Record<string, unknown>)[key])).join(',') + '}';
}
export const bytes = (value: unknown) => new TextEncoder().encode(canonical(value));
export const hex = (value: ArrayBuffer) => [...new Uint8Array(value)].map(b => b.toString(16).padStart(2, '0')).join('');
export const hash = async (value: Uint8Array) => hex(await crypto.subtle.digest('SHA-256', value));
export function unhex(value: string): Uint8Array {
  checked(/^(?:[0-9a-f]{2})+$/.test(value));
  return Uint8Array.from(value.match(/../g)!.map(pair => parseInt(pair, 16)));
}
export async function bounded(stream: ReadableStream<Uint8Array> | null, maximum: number): Promise<Uint8Array> {
  checked(stream, 'Missing body.');
  const reader = stream.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maximum) { await reader.cancel(); throw new Error('Body is too large.'); }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}
export function objectKey(digest: string): string { return 'registry-v1/sha256/' + sha(digest); }
export async function objectBytes(env: RegistryEnv, digest: string, maximum = MAX_OBJECT): Promise<Uint8Array> {
  const object = await env.PLUGIN_PACKAGES?.get(objectKey(digest));
  checked(object && object.size <= maximum, 'Required immutable object is unavailable.');
  const raw = await bounded(object.body, maximum);
  checked(raw.byteLength === object.size && await hash(raw) === digest, 'Immutable object readback failed.');
  return raw;
}
export async function putObject(env: RegistryEnv, raw: Uint8Array): Promise<ObjectRef> {
  checked(env.PLUGIN_PACKAGES?.put && raw.length > 0 && raw.length <= MAX_OBJECT);
  const digest = await hash(raw);
  await env.PLUGIN_PACKAGES.put(objectKey(digest), raw, { onlyIf: { etagDoesNotMatch: '*' },
    httpMetadata: { contentType: 'application/octet-stream', cacheControl: 'public, max-age=31536000, immutable' } });
  await objectBytes(env, digest, raw.length);
  return { sha256: digest, sizeBytes: raw.length };
}
export function parseMetadata(raw: Uint8Array, role: Role): Metadata {
  checked(raw.length <= ROLE_LIMITS[role]);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  const value = JSON.parse(text) as Metadata;
  // A single canonical encoding excludes duplicate keys and ambiguous numeric values.
  checked(text === canonical(value));
  checked(Object.keys(value).sort().join(',') === 'signatures,signed');
  checked(value.signed._type === role && Number.isSafeInteger(value.signed.version) && value.signed.version > 0);
  const remaining = Date.parse(value.signed.expires) - Date.now();
  const days = { root: 366, targets: 90, snapshot: 7, timestamp: 1 }[role];
  checked(remaining > 0 && remaining <= days * 86400000 + 60000, 'Metadata freshness failed.');
  checked(Array.isArray(value.signatures) && value.signatures.length >= 1 && value.signatures.length <= 16);
  return value;
}
export async function verifyRole(value: Metadata, role: Role, root: Metadata): Promise<void> {
  const authority = root.signed.roles?.[role];
  checked(authority && authority.threshold === 1 && authority.keyids.length === 1);
  const keyid = authority.keyids[0]!; const key = root.signed.keys?.[keyid];
  checked(key?.keytype === 'ed25519' && key.scheme === 'ed25519' && /^[0-9a-f]{64}$/.test(key.keyval.public));
  const signature = value.signatures.find(item => item.keyid === keyid);
  checked(signature && /^[0-9a-f]{128}$/.test(signature.sig));
  const publicKey = await crypto.subtle.importKey('raw', unhex(key.keyval.public), 'Ed25519', false, ['verify']);
  checked(await crypto.subtle.verify('Ed25519', publicKey, unhex(signature.sig), bytes(value.signed)), 'Metadata signature failed.');
}
export async function metadataSet(env: RegistryEnv, refs: Record<Role, string>) {
  checked(Object.keys(refs).sort().join(',') === 'root,snapshot,targets,timestamp');
  checked(refs.root === env.REGISTRY_TUF_ROOT_SHA256, 'Bootstrap root does not match this deployment.');
  const raw = {} as Record<Role, Uint8Array>; const values = {} as Record<Role, Metadata>;
  for (const role of Object.keys(ROLE_LIMITS) as Role[]) {
    raw[role] = await objectBytes(env, sha(refs[role]), ROLE_LIMITS[role]);
    values[role] = parseMetadata(raw[role], role);
  }
  const root = values.root;
  checked(root.signed.version === 1 && root.signed.consistent_snapshot === true);
  checked(Object.keys(root.signed.roles ?? {}).sort().join(',') === 'root,snapshot,targets,timestamp');
  const ids = Object.values(root.signed.roles!).flatMap(role => role.keyids);
  checked(ids.length === 4 && new Set(ids).size === 4);
  for (const role of Object.keys(ROLE_LIMITS) as Role[]) await verifyRole(values[role], role, root);
  checked(Object.keys(values.targets.signed).sort().join(',') === '_type,expires,spec_version,targets,version');
  checked(Object.keys(values.targets.signed.targets ?? {}).length <= 10000);
  for (const [owner, target] of [['timestamp', 'snapshot'], ['snapshot', 'targets']] as const) {
    const meta = values[owner].signed.meta;
    checked(meta && Object.keys(meta).join(',') === target + '.json');
    const ref = meta[target + '.json'];
    checked(ref);
    checked(ref.version === values[target].signed.version && ref.length === raw[target].length
      && Object.keys(ref.hashes).join(',') === 'sha256' && ref.hashes.sha256 === refs[target]);
  }
  return { raw, values };
}
export async function head(env: RegistryEnv): Promise<PublicationHead> {
  checked(env.REGISTRY_DB);
  const value = await env.REGISTRY_DB.prepare('SELECT * FROM registry_publication_head WHERE singleton = 1').first<PublicationHead>();
  checked(value); return value;
}
export async function tufResponse(request: Request, env: RegistryEnv): Promise<Response | undefined> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(METADATA_BASE) && !url.pathname.startsWith(TARGET_BASE)) return;
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
  if (url.search || !env.REGISTRY_DB) return new Response(null, { status: 404 });
  let ref: { sha256: string; size_bytes: number } | null = null;
  let immutable = true;
  if (url.pathname.startsWith(METADATA_BASE)) {
    const name = url.pathname.slice(METADATA_BASE.length);
    const match = /^(?:([1-9][0-9]{0,15})\.)?(root|timestamp|snapshot|targets)\.json$/.exec(name);
    if (!match) return new Response(null, { status: 404 });
    if (match[1]) {
      ref = await env.REGISTRY_DB.prepare('SELECT sha256, size_bytes FROM registry_tuf_metadata WHERE role=? AND version=?')
        .bind(match[2]!, Number(match[1])).first();
    } else {
      const current = await head(env); const digest = current[(match[2] + '_sha256') as keyof PublicationHead];
      if (digest) ref = await env.REGISTRY_DB.prepare('SELECT sha256, size_bytes FROM registry_tuf_metadata WHERE role=? AND sha256=?')
        .bind(match[2]!, digest).first();
      immutable = false;
    }
  } else {
    const match = /^(packages|releases\/[a-zA-Z0-9._-]{1,128})\/([0-9a-f]{64})\.([a-zA-Z0-9._-]{1,160})$/.exec(url.pathname.slice(TARGET_BASE.length));
    if (!match) return new Response(null, { status: 404 });
    ref = await env.REGISTRY_DB.prepare('SELECT sha256, size_bytes FROM registry_tuf_targets WHERE path=? AND sha256=?')
      .bind(match[1]! + '/' + match[3]!, match[2]!).first();
  }
  if (!ref) return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
  const raw = await objectBytes(env, ref.sha256, ref.size_bytes);
  return new Response(request.method === 'HEAD' ? null : raw, { headers: {
    'content-type': url.pathname.endsWith('.bspkg') ? 'application/vnd.branespace.plugin+zip' : 'application/json',
    'content-length': String(raw.length), 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff',
    'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-store', etag: '"sha256:' + ref.sha256 + '"',
  } });
}
