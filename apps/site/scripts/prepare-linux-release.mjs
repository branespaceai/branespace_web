/** Translate Core's R&D Linux repository inventory into explicit staging inputs.
 * Local byte verification only: no signing, release admission, credentials or network.
 */
import { open, realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { publicationPlan } from './stage-application-release.mjs';
import { readPrivateControl, verifySource } from './stage-application-object.mjs';

const fail = code => Object.assign(new Error(code), { code });
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export function linuxPlan(report, publicRoot) {
  if (!report || report.mode !== 'R&D' || report.channel !== 'staging' ||
      report.package !== 'branespace-rd' || !['deb', 'rpm'].includes(report.package_format) ||
      !['arm64', 'x86_64'].includes(report.architecture) || report.archive_payload_verified !== true ||
      report.release_admission_executed !== true || report.release_qualified !== false ||
      report.publication_eligible !== false || report.uploaded !== false ||
      !hex(report.application_sha256) || !hex(report.input_package_sha256) ||
      typeof report.fingerprint !== 'string' || !/^(?:[A-F0-9]{40}|[A-F0-9]{64})$/.test(report.fingerprint) ||
      !Array.isArray(report.objects) || !report.objects.length || report.objects.length > 256) {
    throw fail('unsupported_linux_preparation_record');
  }
  const manager = report.package_format === 'deb' ? 'apt' : 'dnf';
  const prefix = `staging/${manager}/${report.architecture}/`;
  const files = report.objects.map(object => {
    if (!object || Object.keys(object).sort().join() !== 'path,role,sha256,size' ||
        typeof object.path !== 'string' ||
        (object.path !== 'staging/application-key.asc' && !object.path.startsWith(prefix)) ||
        !['immutable', 'index-alias', 'catalog'].includes(object.role)) {
      throw fail('invalid_linux_preparation_inventory');
    }
    return { path: `/downloads/linux/${object.path}`, file: join(publicRoot, object.path),
      sha256: object.sha256, size: object.size };
  });
  const plan = { schemaVersion: 1, channel: 'staging', files };
  // The delivery handler owns URL admission. No independent permissive regex or
  // caller-supplied storage key may turn a relative inventory path into egress.
  publicationPlan(JSON.stringify(plan), JSON.stringify({ schemaVersion: 1, files: [] }));
  const names = new Set(report.objects.map(object => object.path));
  const catalogs = manager === 'apt' ? ['dists/staging/InRelease'] : ['repodata/repomd.xml', 'repodata/repomd.xml.asc'];
  const packages = report.objects.filter(object => object.path.startsWith(prefix + (manager === 'apt' ? 'pool/' : 'packages/')));
  if (!names.has('staging/application-key.asc') || catalogs.some(path => !names.has(prefix + path)) || packages.length !== 1 ||
      (manager === 'apt' && packages[0].sha256 !== report.input_package_sha256)) {
    throw fail('incomplete_linux_preparation_inventory');
  }
  // These fields describe a preparation result, not cryptographic authority.
  // The operator still owns signature/expiry checks and approval of the release.
  return plan;
}

async function ownedDirectory(path) {
  const absolute = resolve(path);
  const facts = await stat(absolute);
  if (await realpath(absolute) !== absolute || !facts.isDirectory() ||
      facts.uid !== process.getuid() || (facts.mode & 0o022)) throw fail('public_directory_custody_invalid');
  return absolute;
}

export async function prepareLinuxPlan({ repository, public: directory, output }) {
  const report = JSON.parse(await readPrivateControl(repository));
  const root = await ownedDirectory(directory);
  const plan = linuxPlan(report, root);
  const bytes = JSON.stringify(plan, null, 2) + '\n';
  if (Buffer.byteLength(bytes, 'utf8') > 65536) throw fail('upload_plan_control_file_too_large');
  for (const file of plan.files) await verifySource(file);
  const destination = resolve(output), parent = dirname(destination);
  await ownedDirectory(parent);
  const file = await open(destination, 'wx', 0o600);
  try { await file.writeFile(bytes); await file.sync(); } finally { await file.close(); }
  const namespace = await open(parent, 'r');
  try { await namespace.sync(); } finally { await namespace.close(); }
  return { schemaVersion: 1, channel: 'staging', paths: plan.files.length,
    sourceBytesVerified: true, signaturesVerified: false, uploaded: false, publicationEligible: false };
}

async function main() {
  const { values } = parseArgs({ options: { repository: { type: 'string' }, public: { type: 'string' },
    output: { type: 'string' }, help: { type: 'boolean' } } });
  if (values.help) {
    console.log('Prepare local staging inputs: --repository PRIVATE_REPOSITORY_JSON --public CANONICAL_PUBLIC_DIRECTORY --output NEW_PRIVATE_PLAN_JSON\nConsumes Core R&D Linux preparation output, verifies every selected file, and never uploads or signs. Requires Node 24.');
    return;
  }
  if (Object.keys(values).sort().join() !== 'output,public,repository') throw fail('require_repository_public_output');
  console.log(JSON.stringify(await prepareLinuxPlan(values)));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('Linux upload-plan preparation failed. Inspect the selected inventory, file bytes and output custody. Nothing was uploaded.'); process.exitCode = 1; });
}
