/** Prepare exact Mac staging inputs. No signing, credentials, upload or release authority. */
import { createHash } from 'node:crypto';
import { open, realpath, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { productionPublicationPlan, publicationPlan } from './stage-application-release.mjs';
import { readPrivateControl, verifySource } from './stage-application-object.mjs';

const ORIGIN = 'https://branespace-site-staging.ivansivak.workers.dev';
const stop = code => Object.assign(new Error(code), { code });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const facts = value => value && Object.keys(value).sort().join() === 'sha256,size' &&
  typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.sha256) &&
  Number.isSafeInteger(value.size) && value.size > 0 && value.size <= 2 * 1024 ** 3;

/** These are preparation facts, not cryptographic proof of Apple acceptance. */
export function macosImage(report, image, imageUrl, channel, owner) {
  const production = channel === 'production';
  if (!production && channel !== 'staging') throw stop('unknown_download_channel');
  if (!report || report.state !== 'stapled_verified' || report.status !== 'Accepted' ||
      report.release_qualified !== false || report.publication_eligible !== false ||
      typeof report.id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(report.id) ||
      typeof report.team_id !== 'string' || !/^[A-Z0-9]{10}$/.test(report.team_id) ||
      !Number.isSafeInteger(report.issue_count) || report.issue_count < 0 ||
      !facts(report.image) || !facts(report.submitted_image) ||
      report.submitted_image_sha256 !== report.submitted_image.sha256) {
    throw stop('unsupported_macos_preparation_record');
  }
  const url = new URL(imageUrl);
  if (url.origin !== (production ? 'https://branespace.ai' : ORIGIN) || url.href !== imageUrl || url.search || url.hash ||
      url.username || url.password || !url.pathname.endsWith('/Branespace.dmg') ||
      !['direct', 'homebrew'].includes(owner) || url.pathname.includes('/homebrew/') !== (owner === 'homebrew')) {
    throw stop('explicit_staging_image_url_required');
  }
  const file = { path: url.pathname, file: image, ...report.image };
  const mapped = { schemaVersion: 1, channel, files: [file] };
  (production ? productionPublicationPlan : publicationPlan)(JSON.stringify(mapped), JSON.stringify({ schemaVersion: 1, files: [] }));
  return file;
}

export function macosPlan(report, script, { image, installer, 'image-url': imageUrl }, channel = 'staging') {
  if (typeof script !== 'string') throw stop('unsupported_macos_preparation_record');
  const selected = macosImage(report, image, imageUrl, channel, 'direct');
  const scriptPath = selected.path.slice(0, -'Branespace.dmg'.length) + 'install.sh';
  const plan = { schemaVersion: 1, channel, files: [
    selected,
    { path: scriptPath, file: installer, sha256: sha(script), size: Buffer.byteLength(script, 'utf8') },
  ] };
  // The Site handler owns URL/version admission; this tool cannot widen its grammar.
  (channel === 'production' ? productionPublicationPlan : publicationPlan)(JSON.stringify(plan), JSON.stringify({ schemaVersion: 1, files: [] }));
  const parts = selected.path.split('/');
  const pins = { RELEASE_VERSION: parts[2], OS_VERSION: parts[3].slice('macos-'.length),
    ARCHITECTURE: parts[4], BUNDLE_BUILD: parts[5], IMAGE_SHA256: report.image.sha256,
    IMAGE_SIZE: String(report.image.size), IMAGE_URL: imageUrl, TEAM_ID: report.team_id };
  for (const [name, value] of Object.entries(pins)) {
    // Both the interactive template and its shared-package variant use literal
    // readonly pins. The package variant repeats those same pins for elevation.
    const selected = [...script.matchAll(new RegExp(`^ *readonly ${name}=([^\\r\\n]+)$`, 'gm'))];
    if (selected.length < 1 || selected.length > 2 || selected.some(match => match[1] !== value)) {
      throw stop('installer_pin_differs_from_selected_release');
    }
  }
  return plan;
}

export async function prepareMacOSPlan(options) {
  const report = JSON.parse(await readPrivateControl(options.notarization));
  const script = await readPrivateControl(options.installer);
  const selected = { ...options, image: resolve(options.image), installer: resolve(options.installer) };
  const plan = macosPlan(report, script, selected);
  for (const file of plan.files) await verifySource(file);
  const output = resolve(options.output), parent = dirname(output);
  const info = await stat(parent);
  if (await realpath(parent) !== parent || !info.isDirectory() ||
      info.uid !== process.getuid() || (info.mode & 0o022)) throw stop('output_directory_custody_invalid');
  const bytes = JSON.stringify(plan, null, 2) + '\n';
  if (Buffer.byteLength(bytes, 'utf8') > 65536) throw stop('upload_plan_control_file_too_large');
  const file = await open(output, 'wx', 0o600);
  try { await file.writeFile(bytes); await file.sync(); } finally { await file.close(); }
  const namespace = await open(parent, 'r');
  try { await namespace.sync(); } finally { await namespace.close(); }
  return { schemaVersion: 1, channel: 'staging', paths: 2, sourceBytesVerified: true,
    installerPinsVerified: true, signaturesVerified: false, uploaded: false, publicationEligible: false };
}

async function main() {
  const { values } = parseArgs({ options: { notarization: { type: 'string' }, image: { type: 'string' },
    installer: { type: 'string' }, 'image-url': { type: 'string' }, output: { type: 'string' }, help: { type: 'boolean' } } });
  if (values.help) {
    console.log('Prepare local Mac staging inputs: --notarization PRIVATE_FINISHED_RESULT_JSON --image FINAL_DMG --installer PRIVATE_INSTALL_SH --image-url EXACT_STAGING_IMAGE_URL --output NEW_PRIVATE_PLAN_JSON\nChecks final bytes and literal installer pins. Never signs, uploads, deploys or qualifies a release. Requires Node 24.');
    return;
  }
  if (Object.keys(values).sort().join() !== 'image,image-url,installer,notarization,output') {
    throw stop('require_notarization_image_installer_url_output');
  }
  console.log(JSON.stringify(await prepareMacOSPlan(values)));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    console.error('Mac upload-plan preparation failed. Inspect the final notarization result, image, installer pins and output custody. Nothing was uploaded.');
    process.exitCode = 1;
  });
}
