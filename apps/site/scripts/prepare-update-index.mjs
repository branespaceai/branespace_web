/** Prepare native advisory offers from exact release records and mapped payloads. No cloud access. */
import { createHash } from 'node:crypto';
import { mkdir, open, realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chocolateyPackageVersion, parseDownloadManifest, parseUpdateIndex } from '../src/worker/downloads.ts';
import { readPrivateControl } from './stage-application-object.mjs';
import { windowsManifest } from './prepare-windows-release.mjs';
import { linuxApplicationPackage, linuxPlan } from './prepare-linux-release.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const stop = code => Object.assign(new Error(code), { code });

export function prepareIndex(recordText, lockText, mapText, options, previousText, nativeText, productionDistributorText) {
  const record = JSON.parse(recordText), lock = JSON.parse(lockText);
  const os = record.envelope?.operating_system, profile = record.envelope?.support_profile;
  const architecture = os?.name === 'linux' && os.architecture === 'aarch64' ? 'arm64' : os?.architecture;
  const channel = productionDistributorText === undefined ? 'staging' : 'production';
  const nativeDesktop = channel === 'production' && lock.schema_id === 'branespace.desktop_release_inputs.v1' &&
    lock.release?.product === 'branespace' && ['linux', 'macos', 'windows'].includes(os?.name) &&
    lock.observed_host?.operating_system === os.name &&
    lock.observed_host.architecture === architecture;
  if (record.schema_id !== 'branespace.web_shell_compatibility.v2' || record.schema_version !== 2 ||
      (!nativeDesktop && lock.schema_id !== 'branespace.release_compatibility_lock.v1') || lock.schema_version !== 1 ||
      record.core?.compatibility_lock_sha256 !== `sha256:${sha(lockText)}` ||
      !['macos', 'windows', 'linux'].includes(os?.name) || !['arm64', 'x86_64'].includes(architecture) ||
      (os.name === 'windows' && os.architecture !== 'x86_64') ||
      architecture !== profile?.architecture || !['stable', 'preview'].includes(options.track) ||
      !/^[1-9][0-9]{0,3}$/.test(options.revision)) throw stop('release_records_differ');
  const version = lock.release?.version, revision = Number(options.revision);
  if (channel === 'production' && options.track !== 'stable') throw stop('protected_native_production_update_required');
  const downloads = parseDownloadManifest(mapText, channel);
  const windowsOwner = options['windows-owner'] ?? 'direct';
  if (!['direct', 'chocolatey'].includes(windowsOwner) ||
      (os.name !== 'windows' && options['windows-owner'] !== undefined)) throw stop('invalid_windows_installation_owner');
  const prefix = `/downloads/windows/${channel}/${version}/x86_64/${revision}/` +
    (windowsOwner === 'chocolatey' ? 'chocolatey/' : '');
  let expectedPath, linuxDistribution, installationOwner = 'direct', packageVersion = null;
  if (options['macos-owner'] !== undefined && (os.name !== 'macos' || !['direct','homebrew'].includes(options['macos-owner']))) {
    throw stop('invalid_macos_installation_owner');
  }
  if (os.name === 'macos') {
    installationOwner = options['macos-owner'] ?? 'direct';
    if (installationOwner === 'homebrew') packageVersion = `${version},${revision}`;
  }
  if (os.name === 'windows') {
    installationOwner = windowsOwner;
    if (windowsOwner === 'chocolatey') packageVersion = chocolateyPackageVersion(version, revision);
  }
  if (os.name === 'linux') {
    const report = JSON.parse(nativeText);
    const plan = linuxPlan(report, '/unused-local-directory', channel);
    const labels = report.package_coordinates;
    if (report.package !== 'branespace' || labels.release_version !== version || labels.revision !== revision ||
        report.architecture !== architecture || report.compatibility_sha256 !== sha(recordText) ||
        options.image !== undefined || options['windows-manifest'] !== undefined) throw stop('linux_repository_release_differs');
    for (const source of plan.files) {
      const mapped = downloads.get(source.path);
      if (!mapped || mapped.sha256 !== source.sha256 || mapped.size !== source.size) throw stop('linux_repository_mapping_differs');
    }
    expectedPath = linuxApplicationPackage(report, plan.files).path;
    installationOwner = report.package_format === 'deb' ? 'apt' : 'dnf';
    packageVersion = installationOwner === 'apt' ? labels.deb_version : `${labels.rpm_version}-${labels.rpm_release}`;
    if (channel === 'production') linuxDistribution = report.apt_distribution ?? report.dnf_distribution;
  } else {
    if (options['linux-repository'] !== undefined) throw stop('exact_release_payload_mapping_required');
    expectedPath = os.name === 'windows' ? prefix + (packageVersion ? `branespace.${packageVersion}.nupkg` : 'payload.json') :
      `/downloads/${version}/macos-${profile.operating_system?.versions?.minimum}/${architecture}/${revision}/` +
        (installationOwner === 'homebrew' ? 'homebrew/Branespace.dmg' : 'Branespace.dmg');
  }
  if (channel === 'production') {
    const supplied = JSON.parse(productionDistributorText);
    const signers = supplied?.signer_sha256;
    if (os.name === 'windows' && (!Array.isArray(signers) || signers.length < 1 || signers.length > 8 ||
        new Set(signers).size !== signers.length || signers.some(pin => typeof pin !== 'string' || !/^[a-f0-9]{64}$/.test(pin)))) {
      throw stop('protected_windows_signer_policy_differs');
    }
    const expected = { schema: 'branespace.application_distribution.v1', origin: 'https://branespace.ai',
      channel, track: options.track, platform: os.name, architecture, installation_owner: installationOwner,
      version, revision, compatibility_sha256: 'sha256:' + sha(recordText),
      ...(os.name === 'windows' ? { signer_sha256: signers } : {}),
      ...(linuxDistribution === undefined ? {} : { linux_distribution: linuxDistribution }) };
    if (!supplied || Object.keys(supplied).sort().join() !== Object.keys(expected).sort().join() ||
        Object.entries(expected).some(([key, value]) => supplied[key] !== value)) throw stop('protected_application_distribution_differs');
  }
  const image = downloads.get(expectedPath);
  if (!image || (os.name === 'macos' && (options.image !== expectedPath || nativeText !== undefined)) ||
      (os.name === 'windows' && options.image !== undefined)) throw stop('exact_release_payload_mapping_required');
  if (os.name === 'windows') {
    const manifest = windowsManifest(nativeText), mappedManifest = downloads.get(prefix + 'payload.json');
    if (!mappedManifest || manifest.version !== version || manifest.architecture !== os.architecture ||
        manifest.compatibility_sha256 !== sha(recordText) || sha(nativeText) !== mappedManifest.sha256 ||
        Buffer.byteLength(nativeText) !== mappedManifest.size) throw stop('windows_manifest_release_differs');
    for (const [name, hash, size] of [
      ['application.zip', manifest.archive_sha256, manifest.archive_bytes],
      ['BranespaceInstaller.exe', manifest.installer_sha256, manifest.installer_bytes],
    ]) {
      const mapped = downloads.get(prefix + name);
      if (!mapped || mapped.sha256 !== hash || mapped.size !== size) throw stop('windows_manifest_payload_differs');
    }
  }
  const scope = linuxDistribution ? installationOwner + '/' + linuxDistribution + '/' : '';
  const path = `/downloads/updates/v1/${options.track}/${os.name}/${scope}${architecture}.json`;
  const index = { schema: 'branespace.application_updates.v1', channel, track: options.track, platform: os.name, architecture,
    ...(linuxDistribution === undefined ? {} : { linux_distribution: linuxDistribution }), releases: [] };
  if (previousText !== undefined) {
    parseUpdateIndex(previousText, path, channel, downloads);
    index.releases = JSON.parse(previousText).releases;
  }
  const candidate = { version, revision, compatibility_sha256: `sha256:${sha(recordText)}`,
    support_profile: profile, installation_owner: installationOwner,
    delivery: { path: image.path, sha256: `sha256:${image.sha256}`, bytes: image.size }, package_version: packageVersion };
  const old = index.releases.find(item => item.installation_owner === installationOwner && item.version === version && item.revision === revision);
  if (old && JSON.stringify(old) !== JSON.stringify(candidate)) throw stop('immutable_offer_changed');
  if (!old) index.releases.push(candidate);
  const text = JSON.stringify(index) + '\n';
  parseUpdateIndex(text, path, channel, downloads);
  return { text, path, sha256: sha(text), size: Buffer.byteLength(text) };
}

async function write(path, text) {
  const handle = await open(path, 'wx', 0o600);
  try { await handle.writeFile(text); await handle.sync(); } finally { await handle.close(); }
}

export async function prepareUpdateIndex(options) {
  const [record, lock, map, previous, manifest, distributor] = await Promise.all([
    readPrivateControl(options.compatibility), readPrivateControl(options.lock), readPrivateControl(options.map),
    options.previous ? readPrivateControl(options.previous) : undefined,
    options['windows-manifest'] ? readPrivateControl(options['windows-manifest']) :
      options['linux-repository'] ? readPrivateControl(options['linux-repository']) : undefined,
    options['production-distribution'] ? readPrivateControl(options['production-distribution']) : undefined,
  ]);
  const channel = distributor === undefined ? 'staging' : 'production';
  const prepared = prepareIndex(record, lock, map, options, previous, manifest, distributor);
  const workspace = resolve(options.workspace), parent = dirname(workspace), info = await stat(parent);
  if (await realpath(parent) !== parent || !info.isDirectory() ||
      info.uid !== process.getuid() || (info.mode & 0o022)) throw stop('workspace_custody_invalid');
  await mkdir(workspace, { mode: 0o700 });
  const file = join(workspace, 'index.json');
  await write(file, prepared.text);
  await write(join(workspace, 'plan.json'), JSON.stringify({ schemaVersion: 1, channel,
    files: [{ file, path: prepared.path, sha256: prepared.sha256, size: prepared.size }] }, null, 2) + '\n');
  for (const path of [workspace, parent]) {
    const directory = await open(path, 'r');
    try { await directory.sync(); } finally { await directory.close(); }
  }
  return { mode: channel === 'staging' ? 'R&D' : 'production-preparation', channel, path: prepared.path, sha256: prepared.sha256,
    uploaded: false, signatureVerified: false, qualified: false };
}

async function main() {
  const { values } = parseArgs({ options: Object.fromEntries(
    ['compatibility', 'lock', 'map', 'image', 'macos-owner', 'windows-manifest', 'windows-owner', 'linux-repository', 'production-distribution', 'track', 'revision', 'workspace', 'previous'].map(key => [key, { type: 'string' }])) });
  if (['compatibility', 'lock', 'map', 'track', 'revision', 'workspace'].some(key => !values[key]) ||
      [values.image, values['windows-manifest'], values['linux-repository']].filter(Boolean).length !== 1) {
    throw stop('explicit_release_inputs_required');
  }
  console.log(JSON.stringify(await prepareUpdateIndex(values)));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('Update index preparation stopped. Inspect the exact release records, mapped native payload and new workspace. Nothing was uploaded.'); process.exitCode = 1; });
}
