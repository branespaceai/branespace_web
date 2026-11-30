/** Materialize public file coordinates from the existing, independently inspected native observations. */
import { isAbsolute, join, resolve } from 'node:path';
import { linuxInstallerPlan, linuxPlan } from '../../apps/site/scripts/prepare-linux-release.mjs';
import { macosPlan } from '../../apps/site/scripts/prepare-macos-release.mjs';
import { windowsPlan } from '../../apps/site/scripts/prepare-windows-release.mjs';
import { readPrivateControl, sourceFacts, verifySource } from '../../apps/site/scripts/stage-application-object.mjs';

function fields(row, expected) {
  if (!row || Object.keys(row).sort().join() !== expected) throw Error('unexpected_native_input_fields');
}
function source(path) {
  if (typeof path !== 'string' || !isAbsolute(path) || resolve(path) !== path) throw Error('absolute_native_path_required');
  return path;
}
async function record(path) { return JSON.parse(await readPrivateControl(source(path))); }

async function platformPlan(row, version, revision) {
  const origin = 'https://branespace.ai';
  const installer = source(row.installer);
  const script = await readPrivateControl(installer);
  if (row.platform === 'macos') {
    fields(row, 'image,imageUrl,installer,notarization,platform,teamId');
    const report = await record(row.notarization);
    if (report.team_id !== row.teamId || !/^[A-Z0-9]{10}$/.test(row.teamId)) throw Error('expected_apple_team_differs');
    const result = macosPlan(report, script, { image: source(row.image), installer, 'image-url': row.imageUrl }, 'production');
    const parts = result.files[0].path.split('/');
    if (parts[2] !== version || parts[5] !== revision) throw Error('macos_release_differs');
    return result;
  }
  if (row.platform === 'linux') {
    fields(row, 'fingerprint,installer,platform,public,repository');
    const report = await record(row.repository);
    if (report.fingerprint !== row.fingerprint || report.package_coordinates?.release_version !== version ||
        report.package_coordinates?.revision !== Number(revision)) throw Error('linux_signer_or_release_differs');
    const selected = linuxPlan(report, source(row.public), 'production');
    const url = origin + '/downloads/linux/production/install/' + version + '/' + report.architecture + '/install.sh';
    return linuxInstallerPlan(report, script, { installer, 'installer-url': url }, selected);
  }
  if (row.platform === 'windows') {
    fields(row, 'installer,payload,platform,signerSha256,verification');
    const payload = source(row.payload);
    const report = await record(row.verification);
    const manifest = await readPrivateControl(join(payload, 'payload.json'));
    const catalog = await sourceFacts(join(payload, 'payload.cat'), 16 * 1024 ** 2);
    const options = { payload, installer, 'signer-sha256': row.signerSha256,
      'base-url': origin + '/downloads/windows/production/' + version + '/x86_64/' + revision };
    return windowsPlan(report, manifest, script, catalog, options, undefined, undefined, 'production');
  }
  throw Error('unsupported_native_platform');
}

export async function nativeFilePlan(raw, release) {
  const doc = JSON.parse(raw);
  fields(doc, 'platforms,schemaVersion');
  if (doc.schemaVersion !== 1 || !Array.isArray(doc.platforms) || !doc.platforms.length || doc.platforms.length > 16) {
    throw Error('bounded_native_inputs_required');
  }
  const [version, revision] = release.split('/');
  const files = new Map();
  for (const row of doc.platforms) {
    const plan = await platformPlan(row, version, revision);
    for (const file of plan.files) {
      await verifySource(file);
      const previous = files.get(file.path);
      if (previous && (file.sha256 !== previous.sha256 || file.size !== previous.size)) {
        throw Error('native_sources_disagree_on_download');
      }
      files.set(file.path, file);
    }
  }
  return { schemaVersion: 1, channel: 'production', files: [...files.values()] };
}
