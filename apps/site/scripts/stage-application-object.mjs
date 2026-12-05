/** Immutable native object storage. The standalone CLI remains staging-only. */
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open, realpath, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { MAX_DOWNLOAD_MANIFEST_BYTES, MAX_SIGNED_WINDOWS_BOOTSTRAP_BYTES } from '../src/worker/downloads.ts';

export const STAGING_BUCKET = 'branespace-app-releases-staging';
export const PRODUCTION_BUCKET = 'branespace-app-releases';
export const APPLICATION_ACCOUNT = 'ac41b93d510977ab50ab06e6d28535ce';
const ENDPOINT = 'https://' + APPLICATION_ACCOUNT + '.r2.cloudflarestorage.com';
const PROFILE = 'branespace-releases-staging';
const PRODUCTION_PROFILE = 'branespace-releases-production';
const CHUNK = 65536;
const SCOPE = 'staging-application-object';

class UploadError extends Error {
  constructor(code) { super(code); this.code = code; }
}
function fail(code) { return new UploadError(code); }

function selection(sha256, size, bucket = STAGING_BUCKET) {
  if (!/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(size) || size < 1 || size > 2 * 1024 ** 3) {
    throw fail('invalid_object_selection');
  }
  return { bucket, key: `sha256/${sha256}`, sha256, size };
}

function unchanged(before, after) {
  return ['dev', 'ino', 'uid', 'mode', 'nlink', 'size', 'mtimeNs', 'ctimeNs'].every(key => before[key] === after[key]);
}

async function ownedFile(path, privateFile = false) {
  if (typeof process.getuid !== 'function') throw fail('posix_publishing_host_required');
  const absolute = resolve(path);
  if (await realpath(absolute) !== absolute) throw fail('indirect_input_path');
  const handle = await open(absolute, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await handle.stat({ bigint: true });
    const writable = privateFile ? 0o077n : 0o022n;
    if (!info.isFile() || info.nlink !== 1n || info.uid !== BigInt(process.getuid()) || (info.mode & writable)) {
      throw fail('input_custody_invalid');
    }
    return { handle, info };
  } catch (error) { await handle.close(); throw error; }
}

async function readControlBytes(handle, before, maximum = 65536n) {
  if (before.size < 1n || before.size > maximum) throw fail('control_file_size_invalid');
  const buffer = Buffer.alloc(Number(before.size) + 1);
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
    if (!bytesRead) break;
    offset += bytesRead;
  }
  if (offset !== Number(before.size) || !unchanged(before, await handle.stat({ bigint: true }))) {
    throw fail('control_file_changed');
  }
  return buffer.subarray(0, offset);
}

async function readControl(handle, before) {
  return (await readControlBytes(handle, before)).toString('utf8');
}

/** Bounded immutable read of small release metadata from the native operation. */
export async function readReleaseMetadata(path) {
  const input = await ownedFile(path);
  try { return await readControlBytes(input.handle, input.info); }
  finally { await input.handle.close(); }
}

/** Local owner-held publication controls; never loads ambient configuration. */
export async function readPrivateControl(path) {
  const input = await ownedFile(path, true);
  try { return await readControl(input.handle, input.info); }
  finally { await input.handle.close(); }
}

async function readPrivateText(path, maximum) {
  const input = await ownedFile(path, true);
  try { return (await readControlBytes(input.handle, input.info, BigInt(maximum))).toString('utf8'); }
  finally { await input.handle.close(); }
}

export const readSignedWindowsBootstrap = path => readPrivateText(path, MAX_SIGNED_WINDOWS_BOOTSTRAP_BYTES);
export const readDownloadManifest = path => readPrivateText(path, MAX_DOWNLOAD_MANIFEST_BYTES);

async function inputDigest(handle, before) {
  const hash = createHash('sha256');
  const buffer = Buffer.alloc(CHUNK), size = Number(before.size);
  let position = 0;
  while (position < size) {
    const { bytesRead } = await handle.read(buffer, 0, Math.min(CHUNK, size - position), position);
    if (!bytesRead) throw fail('input_changed');
    hash.update(buffer.subarray(0, bytesRead));
    position += bytesRead;
  }
  if (!unchanged(before, await handle.stat({ bigint: true }))) throw fail('input_changed');
  return hash.digest('hex');
}

async function verifyInput(handle, before, facts) {
  if (before.size !== BigInt(facts.size)) throw fail('input_size_mismatch');
  if (await inputDigest(handle, before) !== facts.sha256) throw fail('input_checksum_mismatch');
}

/** Hash final public bytes with bounded memory and the uploader's input custody. */
export async function sourceFacts(file, maximum) {
  if (!Number.isSafeInteger(maximum) || maximum < 1 || maximum > 2 * 1024 ** 3) {
    throw fail('invalid_object_selection');
  }
  const input = await ownedFile(file);
  try {
    if (input.info.size < 1n || input.info.size > BigInt(maximum)) throw fail('input_size_mismatch');
    return { sha256: await inputDigest(input.handle, input.info), size: Number(input.info.size) };
  } finally { await input.handle.close(); }
}

/** Inspect the same unchanging descriptor whose digest matches the explicitly selected local artifact. */
export async function verifySource({ file, sha256, size }, inspect) {
  const facts = selection(sha256, size);
  const input = await ownedFile(file);
  try {
    await verifyInput(input.handle, input.info, facts);
    if (inspect) {
      const result = await inspect(input.handle, size);
      if (!unchanged(input.info, await input.handle.stat({ bigint: true }))) throw fail('input_changed');
      return result;
    }
  }
  finally { await input.handle.close(); }
}

async function journal(path, facts, scope) {
  const parent = dirname(resolve(path));
  const info = await stat(parent);
  if (await realpath(parent) !== parent || info.uid !== process.getuid() || (info.mode & 0o022)) {
    throw fail('receipt_directory_custody_invalid');
  }
  const handle = await open(resolve(path), 'wx', 0o600);
  let namespaceFlushed = false;
  return {
    async note(phase, detail = {}) {
      await handle.writeFile(JSON.stringify({ schemaVersion: 1, scope, ...facts,
        at: new Date().toISOString(), phase, ...detail }) + '\n');
      await handle.sync();
      if (!namespaceFlushed) {
        const directory = await open(parent, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
        try { await directory.sync(); } finally { await directory.close(); }
        namespaceFlushed = true;
      }
    },
    close: () => handle.close(),
  };
}

export async function createStagingClient() {
  return createClient(join(homedir(), '.aws/credentials'), PROFILE);
}

export function createProductionClient(credentialsFile) {
  return createClient(credentialsFile, PRODUCTION_PROFILE);
}

function createClient(credentialsFile, profile) {
  // A specific local profile; no environment/default/instance-role fallback.
  return new S3Client({ endpoint: ENDPOINT, region: 'auto', forcePathStyle: true,
    credentials: () => readCredentials(credentialsFile, profile),
    maxAttempts: 1, followRegionRedirects: false,
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

export async function readStagingCredentials(filepath) {
  return readCredentials(filepath, PROFILE);
}

async function readCredentials(filepath, profile) {
  const secret = await ownedFile(filepath, true);
  try {
    const text = await readControl(secret.handle, secret.info);
    let selected = false;
    let found = false;
    const fields = new Map();
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || line.startsWith(';')) continue;
      const section = /^\[([^\]]+)\]$/.exec(line);
      if (section) {
        selected = section[1] === profile;
        if (selected && found) throw fail('repeated_staging_credential_profile');
        found ||= selected;
      } else if (selected) {
        const field = /^(aws_access_key_id|aws_secret_access_key)\s*=\s*([a-fA-F0-9]+)$/.exec(line);
        if (!field || fields.has(field[1])) throw fail('invalid_static_staging_credentials');
        fields.set(field[1], field[2]);
      }
    }
    // R2's permanent access ID is a token ID; its secret is the token's SHA-256.
    // Explicitly refuse role/process/session configuration and any other profile.
    const accessKeyId = fields.get('aws_access_key_id');
    const secretAccessKey = fields.get('aws_secret_access_key');
    if (accessKeyId?.length !== 32 || secretAccessKey?.length !== 64) throw fail('invalid_static_staging_credentials');
    return { accessKeyId, secretAccessKey };
  } finally { await secret.handle.close(); }
}

async function head(client, facts) {
  try {
    return await client.send(new HeadObjectCommand({ Bucket: facts.bucket, Key: facts.key,
      ChecksumMode: 'ENABLED' }), { abortSignal: AbortSignal.timeout(60000) });
  } catch (error) {
    if (error.$metadata?.httpStatusCode === 404) return null;
    throw error;
  }
}

function verifyStored(object, facts) {
  if (!object || object.ContentLength !== facts.size ||
      object.ChecksumSHA256 !== Buffer.from(facts.sha256, 'hex').toString('base64')) {
    throw fail('stored_object_not_verified');
  }
}

/** Read-only presence evidence, not release or publication authority. */
export async function inspectObject({ sha256, size }, suppliedClient) {
  const facts = selection(sha256, size);
  const client = suppliedClient ?? await createStagingClient();
  try {
    const object = await head(client, facts);
    if (object) verifyStored(object, facts);
    return { ...facts, observation: object ? 'present_verified' : 'absent_at_observation', publicationEligible: false };
  } finally { if (!suppliedClient) client.destroy(); }
}

/** A supplied client is a test seam. The CLI always uses the fixed staging client. */
export async function stageObject({ file, sha256, size, receipt }, suppliedClient) {
  return writeObject({ file, sha256, size, receipt }, STAGING_BUCKET, SCOPE, suppliedClient);
}

export function storeProductionObject(object, client) {
  if (!client) throw fail('production_store_client_required');
  return writeObject(object, PRODUCTION_BUCKET, 'production-application-object', client);
}

async function writeObject({ file, sha256, size, receipt }, bucket, scope, suppliedClient) {
  const facts = selection(sha256, size, bucket);
  const input = await ownedFile(file);
  let record;
  let client = suppliedClient;
  let stream;
  try {
    await verifyInput(input.handle, input.info, facts);
    record = await journal(receipt, facts, scope);
    await record.note('input_verified');
    client ??= await createStagingClient();
    const existing = await head(client, facts);
    if (existing) {
      verifyStored(existing, facts);
      if (!unchanged(input.info, await input.handle.stat({ bigint: true }))) throw fail('input_changed');
      await record.note('present_verified', { writeOutcome: 'not_attempted' });
      return { ...facts, present: true, writeOutcome: 'not_attempted', publicationEligible: false };
    }
    if (!unchanged(input.info, await input.handle.stat({ bigint: true }))) throw fail('input_changed');
    await record.note('put_intent');
    stream = input.handle.createReadStream({ start: 0, end: size - 1, highWaterMark: CHUNK, autoClose: false });
    let writeOutcome = 'acknowledged';
    try {
      await client.send(new PutObjectCommand({ Bucket: facts.bucket, Key: facts.key, Body: stream,
        ContentLength: size, ContentType: 'application/octet-stream',
        ChecksumSHA256: Buffer.from(sha256, 'hex').toString('base64'), IfNoneMatch: '*',
      }), { abortSignal: AbortSignal.timeout(480000) });
    } catch (error) {
      if (error.$metadata?.httpStatusCode === 412) {
        writeOutcome = 'conditional_refusal';
      } else {
        await record.note('put_outcome_unknown');
        throw fail('put_outcome_unknown_inspect_receipt');
      }
    }
    await record.note('put_returned', { writeOutcome });
    const stored = await head(client, facts);
    verifyStored(stored, facts);
    if (!unchanged(input.info, await input.handle.stat({ bigint: true }))) {
      await record.note('source_changed', { writeOutcome, remotePresentVerified: true });
      throw fail('input_changed_after_upload');
    }
    await record.note('present_verified', { writeOutcome });
    return { ...facts, present: true, writeOutcome, publicationEligible: false };
  } catch (error) {
    // Never write SDK exception messages, credentials, signed headers or URLs to receipts.
    if (record && error.code !== 'put_outcome_unknown_inspect_receipt') await record.note('stopped');
    throw error instanceof UploadError ? error : fail('upload_stopped_inspect_receipt');
  } finally {
    stream?.destroy();
    await record?.close();
    await input.handle.close();
    if (!suppliedClient) client?.destroy();
  }
}

export async function inspectReceipt(path, suppliedClient) {
  return inspectScopedReceipt(path, STAGING_BUCKET, SCOPE, suppliedClient);
}

export function inspectProductionReceipt(path, client) {
  if (!client) throw fail('production_store_client_required');
  return inspectScopedReceipt(path, PRODUCTION_BUCKET, 'production-application-object', client);
}

async function inspectScopedReceipt(path, bucket, scope, suppliedClient) {
  const input = await ownedFile(path, true);
  let records;
  try {
    const text = await readControl(input.handle, input.info);
    if (!text.endsWith('\n')) throw fail('incomplete_upload_receipt');
    records = text.trimEnd().split('\n').map(line => JSON.parse(line));
  } finally { await input.handle.close(); }
  const first = records[0];
  const facts = selection(first.sha256, first.size, bucket);
  if (records.some(item => item.schemaVersion !== 1 || item.scope !== scope ||
      Object.entries(facts).some(([key, value]) => item[key] !== value))) throw fail('invalid_upload_receipt');
  const client = suppliedClient ?? await createStagingClient();
  try {
    const object = await head(client, facts);
    if (object) verifyStored(object, facts);
    // Absence does not prove a timed-out request cannot still finish. No write or retry.
    return { ...facts, observation: object ? 'present_verified' : 'absent_at_observation',
      lastRecordedPhase: records.at(-1).phase, publicationEligible: false };
  } finally { if (!suppliedClient) client.destroy(); }
}

async function main() {
  const { values } = parseArgs({ options: {
    file: { type: 'string' }, sha256: { type: 'string' }, size: { type: 'string' },
    receipt: { type: 'string' }, inspect: { type: 'string' }, help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log('Stage private application bytes: --file PATH --sha256 HEX --size BYTES --receipt NEW_JSONL\nInspect without writing: --inspect JSONL\nUses only the private branespace-releases-staging credential profile. Does not publish a download or qualify a release.');
  } else if (values.inspect) {
    if (Object.keys(values).length !== 1) throw fail('inspect_takes_only_a_receipt');
    console.log(JSON.stringify(await inspectReceipt(values.inspect)));
  } else {
    if (Object.keys(values).sort().join() !== 'file,receipt,sha256,size') throw fail('require_file_sha256_size_receipt');
    console.log(JSON.stringify(await stageObject({ ...values, size: Number(values.size) })));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error instanceof UploadError ? error.code : 'upload_stopped_inspect_receipt'); process.exitCode = 1; });
}
