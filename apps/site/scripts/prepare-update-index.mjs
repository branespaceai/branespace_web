/** Prepare a direct native advisory index from exact release records. No cloud access. */
import { createHash } from 'node:crypto';
import { mkdir, open, realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parseDownloadManifest, parseUpdateIndex } from '../src/worker/downloads.ts';
import { readPrivateControl } from './stage-application-object.mjs';
import { windowsManifest } from './prepare-windows-release.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const stop = code => Object.assign(new Error(code), { code });

export function prepareIndex(recordText, lockText, mapText, options, previousText, manifestText) {
  const record = JSON.parse(recordText), lock = JSON.parse(lockText);
  const os = record.envelope?.operating_system, profile = record.envelope?.support_profile;
  if (record.schema_id !== 'branespace.web_shell_compatibility.v2' || record.schema_version !== 2 ||
      lock.schema_id !== 'branespace.release_compatibility_lock.v1' || lock.schema_version !== 1 ||
      record.core?.compatibility_lock_sha256 !== `sha256:${sha(lockText)}` ||
      !['macos', 'windows'].includes(os?.name) || !['arm64', 'x86_64'].includes(os.architecture) ||
      (os.name === 'windows' && os.architecture !== 'x86_64') ||
      os.architecture !== profile?.architecture || !['stable', 'preview'].includes(options.track) ||
      !/^[1-9][0-9]{0,3}$/.test(options.revision)) throw stop('release_records_differ');
  const version = lock.release?.version, revision = Number(options.revision);
  const downloads = parseDownloadManifest(mapText, 'staging');
  const prefix = `/downloads/windows/staging/${version}/x86_64/${revision}/`;
  const expectedPath = os.name === 'windows' ? prefix + 'payload.json' :
    `/downloads/${version}/macos-${profile.operating_system?.versions?.minimum}/${os.architecture}/${revision}/Branespace.dmg`;
  const image = downloads.get(expectedPath);
  if (!image || (os.name === 'macos' && (options.image !== expectedPath || manifestText !== undefined)) ||
      (os.name === 'windows' && options.image !== undefined)) throw stop('exact_release_payload_mapping_required');
  if (os.name === 'windows') {
    const manifest = windowsManifest(manifestText);
    if (manifest.version !== version || manifest.architecture !== os.architecture ||
        manifest.compatibility_sha256 !== sha(recordText) || sha(manifestText) !== image.sha256 ||
        Buffer.byteLength(manifestText) !== image.size) throw stop('windows_manifest_release_differs');
    for (const [name, hash, size] of [
      ['application.zip', manifest.archive_sha256, manifest.archive_bytes],
      ['BranespaceInstaller.exe', manifest.installer_sha256, manifest.installer_bytes],
    ]) {
      const mapped = downloads.get(prefix + name);
      if (!mapped || mapped.sha256 !== hash || mapped.size !== size) throw stop('windows_manifest_payload_differs');
    }
  }
  const path = `/downloads/updates/v1/${options.track}/${os.name}/${os.architecture}.json`;
  const index = { schema: 'branespace.application_updates.v1', channel: 'staging',
    track: options.track, platform: os.name, architecture: os.architecture, releases: [] };
  if (previousText !== undefined) {
    parseUpdateIndex(previousText, path, 'staging', downloads);
    index.releases = JSON.parse(previousText).releases;
  }
  const candidate = { version, revision, compatibility_sha256: `sha256:${sha(recordText)}`,
    support_profile: profile, installation_owner: 'direct',
    delivery: { path: image.path, sha256: `sha256:${image.sha256}`, bytes: image.size }, package_version: null };
  const old = index.releases.find(item => item.version === version && item.revision === revision);
  if (old && JSON.stringify(old) !== JSON.stringify(candidate)) throw stop('immutable_offer_changed');
  if (!old) index.releases.push(candidate);
  const text = JSON.stringify(index) + '\n';
  parseUpdateIndex(text, path, 'staging', downloads);
  return { text, path, sha256: sha(text), size: Buffer.byteLength(text) };
}

async function write(path, text) {
  const handle = await open(path, 'wx', 0o600);
  try { await handle.writeFile(text); await handle.sync(); } finally { await handle.close(); }
}

export async function prepareUpdateIndex(options) {
  const [record, lock, map, previous, manifest] = await Promise.all([
    readPrivateControl(options.compatibility), readPrivateControl(options.lock), readPrivateControl(options.map),
    options.previous ? readPrivateControl(options.previous) : undefined,
    options['windows-manifest'] ? readPrivateControl(options['windows-manifest']) : undefined,
  ]);
  const prepared = prepareIndex(record, lock, map, options, previous, manifest);
  const workspace = resolve(options.workspace), parent = dirname(workspace), info = await stat(parent);
  if (await realpath(parent) !== parent || !info.isDirectory() ||
      info.uid !== process.getuid() || (info.mode & 0o022)) throw stop('workspace_custody_invalid');
  await mkdir(workspace, { mode: 0o700 });
  const file = join(workspace, 'index.json');
  await write(file, prepared.text);
  await write(join(workspace, 'plan.json'), JSON.stringify({ schemaVersion: 1, channel: 'staging',
    files: [{ file, path: prepared.path, sha256: prepared.sha256, size: prepared.size }] }, null, 2) + '\n');
  for (const path of [workspace, parent]) {
    const directory = await open(path, 'r');
    try { await directory.sync(); } finally { await directory.close(); }
  }
  return { mode: 'R&D', channel: 'staging', path: prepared.path, sha256: prepared.sha256,
    uploaded: false, signatureVerified: false, qualified: false };
}

async function main() {
  const { values } = parseArgs({ options: Object.fromEntries(
    ['compatibility', 'lock', 'map', 'image', 'windows-manifest', 'track', 'revision', 'workspace', 'previous'].map(key => [key, { type: 'string' }])) });
  if (['compatibility', 'lock', 'map', 'track', 'revision', 'workspace'].some(key => !values[key]) ||
      Boolean(values.image) === Boolean(values['windows-manifest'])) {
    throw stop('explicit_release_inputs_required');
  }
  console.log(JSON.stringify(await prepareUpdateIndex(values)));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('Update index preparation stopped. Inspect the exact release records, mapped native payload and new workspace. Nothing was uploaded.'); process.exitCode = 1; });
}
