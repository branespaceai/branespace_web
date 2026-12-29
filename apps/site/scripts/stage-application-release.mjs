/** Prepare a reviewed staging map after all bytes are present. Never deploys or signs. */
import { createHash } from 'node:crypto';
import { mkdir, open, realpath, rename, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { isUpdateIndexPath, MAX_DOWNLOAD_PATHS, MAX_UPDATE_BYTES, parseDownloadManifest, parseUpdateIndex } from '../src/worker/downloads.ts';
import { createStagingClient, inspectObject, readDownloadManifest, readPrivateControl, stageObject, STAGING_BUCKET } from './stage-application-object.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const publicFields = ({ path, sha256, size }) => ({ path, sha256, size });
const json = value => JSON.stringify(value, null, 2) + '\n';
const stop = code => Object.assign(new Error(code), { code });

export function publicationPlan(planText, baseText) {
  return buildPlan(planText, baseText, 'staging');
}

export function productionPublicationPlan(planText, baseText) {
  const prepared = buildPlan(planText, baseText, 'production');
  const aptScopes = new Map();
  for (const file of prepared.candidate.files) {
    const parts = file.path.split('/');
    if (parts.length !== 10 || parts[4] !== 'apt' || parts[8] !== 'pool') continue;
    const scope = parts.slice(5, 8).join('/');
    if (aptScopes.has(file.sha256) && aptScopes.get(file.sha256) !== scope) {
      throw stop('same_native_apt_archive_in_different_distribution_or_architecture');
    }
    aptScopes.set(file.sha256, scope);
  }
  return prepared;
}

function buildPlan(planText, baseText, channel) {
  const maxFiles = channel === 'production' ? MAX_DOWNLOAD_PATHS : 256;
  let plan, base, selected;
  try {
    plan = JSON.parse(planText);
    if (!plan || Object.keys(plan).sort().join() !== 'channel,files,schemaVersion' ||
        plan.schemaVersion !== 1 || plan.channel !== channel || !Array.isArray(plan.files) ||
        !plan.files.length || plan.files.length > maxFiles || plan.files.some(file =>
          !file || Object.keys(file).sort().join() !== 'file,path,sha256,size' ||
          typeof file.file !== 'string' || !isAbsolute(file.file) || file.file !== resolve(file.file))) {
      throw stop('invalid_' + channel + '_plan');
    }
    base = parseDownloadManifest(baseText, channel);
    selected = parseDownloadManifest(JSON.stringify({ schemaVersion: 1, files: plan.files.map(publicFields) }), channel);
  } catch { throw stop('invalid_' + channel + '_plan'); }
  const merged = new Map(base);
  for (const [path, file] of selected) {
    const previous = base.get(path);
    // Key rotation requires its own owner-controlled bootstrap change. A batch
    // upload cannot silently rotate that trust input just because it is mutable.
    if (previous && (previous.immutable || path.endsWith('/application-key.asc')) &&
        (previous.sha256 !== file.sha256 || previous.size !== file.size)) {
      throw stop('immutable_download_coordinate_changed');
    }
    merged.set(path, file);
  }
  const candidate = { schemaVersion: 1, files: [...merged.values()].map(publicFields).sort((a, b) => a.path.localeCompare(b.path)) };
  const candidateText = JSON.stringify(candidate);
  try { parseDownloadManifest(candidateText, channel); }
  catch { throw stop('combined_download_map_invalid'); }
  const objects = new Map();
  const ordered = [...selected.values()].sort((a, b) => Number(b.immutable) - Number(a.immutable) || a.path.localeCompare(b.path));
  for (const file of ordered) {
    const source = plan.files.find(item => item.path === file.path);
    const previous = objects.get(file.sha256);
    if (previous && previous.size !== file.size) throw stop('inconsistent_content_address');
    if (!previous) objects.set(file.sha256, { file: source.file, sha256: file.sha256, size: file.size });
  }
  const all = new Map();
  for (const file of merged.values()) {
    if (all.has(file.sha256) && all.get(file.sha256).size !== file.size) throw stop('inconsistent_content_address');
    all.set(file.sha256, { sha256: file.sha256, size: file.size });
  }
  return { candidate, candidateText, objects: [...objects.values()], all: [...all.values()],
    baseSha256: digest(baseText), candidateSha256: digest(candidateText) };
}

async function verifyUpdateIndexes(prepared, client) {
  const downloads = parseDownloadManifest(prepared.candidateText, 'staging');
  for (const file of downloads.values()) {
    if (!isUpdateIndexPath(file.path)) continue;
    const object = await client.send(new GetObjectCommand({ Bucket: STAGING_BUCKET,
      Key: `sha256/${file.sha256}`, ChecksumMode: 'ENABLED' }), { abortSignal: AbortSignal.timeout(15000) });
    const chunks = [];
    let length = 0;
    try {
      if (object.ContentLength !== file.size || !object.Body) throw stop('update_index_unavailable');
      for await (const chunk of object.Body) {
        length += chunk.length;
        if (length > file.size || length > MAX_UPDATE_BYTES) throw stop('update_index_too_large');
        chunks.push(chunk);
      }
      const bytes = Buffer.concat(chunks);
      if (length !== file.size || digest(bytes) !== file.sha256) throw stop('update_index_bytes_differ');
      parseUpdateIndex(new TextDecoder('utf-8', { fatal: true }).decode(bytes), file.path, 'staging', downloads);
    } finally { object.Body?.destroy(); }
  }
}

/** Recheck every mapped object and advisory using the fixed staging store; no writes. */
export async function verifyStoredDownloads(candidateText, suppliedClient) {
  const downloads = parseDownloadManifest(candidateText, 'staging');
  const objects = new Map();
  for (const file of downloads.values()) {
    const previous = objects.get(file.sha256);
    if (previous && previous.size !== file.size) throw stop('inconsistent_content_address');
    objects.set(file.sha256, { sha256: file.sha256, size: file.size });
  }
  const client = suppliedClient ?? await createStagingClient();
  try {
    for (const object of objects.values()) {
      if ((await inspectObject(object, client)).observation !== 'present_verified') throw stop('download_object_absent');
    }
    await verifyUpdateIndexes({ candidateText }, client);
  } finally { if (!suppliedClient) client.destroy(); }
}

async function writeExclusive(path, bytes) {
  const handle = await open(path, 'wx', 0o600);
  try { await handle.writeFile(bytes); await handle.sync(); }
  finally { await handle.close(); }
}

async function syncDirectory(path) {
  const handle = await open(path, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}

async function newWorkspace(path) {
  const absolute = resolve(path), parent = dirname(absolute);
  const facts = await stat(parent);
  if (await realpath(parent) !== parent || !facts.isDirectory() || facts.uid !== process.getuid() || (facts.mode & 0o022)) {
    throw stop('workspace_parent_custody_invalid');
  }
  await mkdir(absolute, { mode: 0o700 }); // Exclusive creation; never reuses an uncertain attempt.
  await mkdir(join(absolute, 'receipts'), { mode: 0o700 });
  await syncDirectory(parent);
  return absolute;
}

/** The supplied SDK client is a loopback-test seam; CLI destinations are fixed. */
export async function stageRelease({ plan, base, workspace }, suppliedClient) {
  const planText = await readPrivateControl(plan), baseText = await readDownloadManifest(base);
  const prepared = publicationPlan(planText, baseText);
  const output = await newWorkspace(workspace);
  let client = suppliedClient;
  try {
    await writeExclusive(join(output, 'plan.json'), planText);
    await writeExclusive(join(output, 'base.json'), baseText);
    await syncDirectory(output);
    // Validate new advisory bytes before any upload. All retained indexes are
    // read and checked below as well, so a later map change cannot orphan offers.
    const downloads = parseDownloadManifest(prepared.candidateText, 'staging');
    for (const file of JSON.parse(planText).files) {
      if (!isUpdateIndexPath(file.path)) continue;
      const raw = await readPrivateControl(file.file);
      if (digest(raw) !== file.sha256 || Buffer.byteLength(raw) !== file.size) throw stop('update_index_bytes_differ');
      parseUpdateIndex(raw, file.path, 'staging', downloads);
    }
    client ??= await createStagingClient();
    for (const object of prepared.objects) {
      await stageObject({ ...object, receipt: join(output, 'receipts', `${object.sha256}.jsonl`) }, client);
    }
    // Include retained mappings, not only new bytes. A missing old object must
    // not be hidden by a newly generated, otherwise plausible release map.
    await verifyStoredDownloads(prepared.candidateText, client);
    const result = { schemaVersion: 1, scope: 'staging-application-map', bucket: STAGING_BUCKET,
      baseSha256: prepared.baseSha256, candidateSha256: prepared.candidateSha256,
      paths: prepared.candidate.files.length, selectedObjects: prepared.objects.length,
      objectsPresentVerified: true, deployed: false, publicationEligible: false };
    await writeExclusive(join(output, 'result.json'), json(result));
    await writeExclusive(join(output, '.downloads.pending'), prepared.candidateText);
    await rename(join(output, '.downloads.pending'), join(output, 'APPLICATION_DOWNLOADS.json'));
    await syncDirectory(output);
    return result;
  } catch (error) {
    // SDK/native errors may contain URLs or local secrets. Never persist them.
    await writeExclusive(join(output, 'stopped.json'), json({ schemaVersion: 1,
      state: 'stopped', deploymentAttempted: false, inspectUploadReceipts: true }));
    throw stop('staging_batch_stopped_inspect_receipts');
  } finally { if (!suppliedClient) client?.destroy(); }
}

async function main() {
  const { values } = parseArgs({ options: { plan: { type: 'string' }, base: { type: 'string' },
    workspace: { type: 'string' }, help: { type: 'boolean' } } });
  if (values.help) {
    console.log('Stage an exact release plan: --plan PRIVATE_JSON --base CURRENT_MAP_JSON --workspace NEW_PRIVATE_DIRECTORY\nVerifies every object before preparing APPLICATION_DOWNLOADS.json. Never signs, deploys or qualifies a release. Requires Node 24.');
    return;
  }
  if (Object.keys(values).sort().join() !== 'base,plan,workspace') throw stop('require_plan_base_workspace');
  console.log(JSON.stringify(await stageRelease(values)));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('Staging preparation stopped. Inspect this attempt and its upload receipts before any explicit retry.'); process.exitCode = 1; });
}
