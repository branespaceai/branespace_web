/** Translate Core's R&D Linux repository inventory into explicit staging inputs.
 * Local byte verification only: no signing, release admission, credentials or network.
 */
import { createHash } from 'node:crypto';
import { open, realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { productionPublicationPlan, publicationPlan } from './stage-application-release.mjs';
import { readPrivateControl, verifySource } from './stage-application-object.mjs';
import { isProductionLinuxDistribution } from '../src/worker/downloads.ts';

const ORIGIN = 'https://branespace-site-staging.ivansivak.workers.dev';
const fail = code => Object.assign(new Error(code), { code });
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const aptComponent = '(?:0|[1-9][0-9]{0,3})';
const stableAptVersion = new RegExp('^(' + [aptComponent, aptComponent, aptComponent].join('\\.') + ')-([1-9][0-9]{0,3})$');

export function validInstallerRevisions(revisions) {
  return Boolean(revisions && Object.keys(revisions).sort().join() === 'apt,bootstrap,dnf' &&
    Object.values(revisions).every(value => Number.isInteger(value) && value >= 1 && value <= 9999));
}

/** The native predecessor belongs to the same stable upstream release and has a numeric package revision. */
export function compareAptRevisions(left, right) {
  const a = typeof left === 'string' && stableAptVersion.exec(left);
  const b = typeof right === 'string' && stableAptVersion.exec(right);
  if (!a || !b) throw fail('invalid_apt_package_version');
  if (a[1] !== b[1]) throw fail('apt_upstream_version_differs');
  return Number(a[2]) - Number(b[2]);
}

function selectedPackage(report) {
  const record = report.package_coordinates;
  let expected;
  if (report.package === 'branespace-rd') {
    expected = { name: 'branespace-rd', release_version: null, revision: null,
      deb_version: '0.0.0~rd1', rpm_version: '0.0.0', rpm_release: '0.rd1' };
    // Older disposable inventories did not carry the native-label record.
    if (record === undefined) return true;
  } else if (report.package === 'branespace' && record && typeof record.release_version === 'string') {
    const version = /^((?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3}))((?:a|b|rc)[1-9][0-9]{0,3})?$/.exec(record.release_version);
    if (!version || !Number.isInteger(record.revision) || record.revision < 1 || record.revision > 9999) return false;
    const native = version[1] + (version[2] ? '~' + version[2] : '');
    expected = { name: 'branespace', release_version: record.release_version, revision: record.revision,
      deb_version: `${native}-${record.revision}`, rpm_version: native, rpm_release: String(record.revision) };
  }
  return Boolean(expected && record && Object.keys(record).sort().join() === Object.keys(expected).sort().join() &&
    Object.entries(expected).every(([key, value]) => record[key] === value));
}

export function linuxApplicationPackage(report, files) {
  const candidates = files.filter(file => file.path.endsWith('.' + report.package_format) &&
    (report.package_format === 'deb' ? file.sha256 === report.input_package_sha256 :
      report.dnf_predecessor ? file.sha256 === report.signed_application_sha256 :
        file.sha256 !== report.transaction_helper?.signed_package_sha256));
  if (candidates.length !== 1) throw fail('ambiguous_native_application_package');
  return candidates[0];
}

export function linuxPlan(report, publicRoot, channel = 'staging') {
  const production = channel === 'production';
  const enterprise = report?.dnf_distribution !== undefined;
  if ((!production && channel !== 'staging') || !report ||
      report.mode !== (production ? 'production-signing' : 'R&D') || report.channel !== channel ||
      (production && (report.package !== 'branespace' || !/^\d+\.\d+\.\d+$/.test(report.package_coordinates?.release_version) ||
        !hex(report.compatibility_sha256) || !hex(report.package_format === 'deb' ? report.apt_hook_sha256 :
          enterprise ? report.dnf4_library_sha256 : report.dnf_plugin_sha256))) ||
      !selectedPackage(report) || !['deb', 'rpm'].includes(report.package_format) ||
      !['arm64', 'x86_64'].includes(report.architecture) || report.archive_payload_verified !== true ||
      report.release_admission_executed !== true || report.release_qualified !== false ||
      report.publication_eligible !== false || report.uploaded !== false ||
      !hex(report.application_sha256) || !hex(report.input_package_sha256) ||
      typeof report.fingerprint !== 'string' || !/^(?:[A-F0-9]{40}|[A-F0-9]{64})$/.test(report.fingerprint) ||
      !Array.isArray(report.objects) || !report.objects.length || report.objects.length > 256) {
    throw fail('unsupported_linux_preparation_record');
  }
  const manager = report.package_format === 'deb' ? 'apt' : 'dnf';
  const scoped = production && manager === 'apt';
  if (scoped ? !isProductionLinuxDistribution('apt', report.apt_distribution, report.architecture) : report.apt_distribution !== undefined) {
    throw fail('unexpected_apt_distribution');
  }
  if (report.dnf_distribution !== undefined && (!production || manager !== 'dnf' ||
      !isProductionLinuxDistribution('dnf', report.dnf_distribution, report.architecture))) throw fail('unexpected_dnf_distribution');
  if (enterprise ? report.dnf_plugin_sha256 !== undefined : report.transaction_helper !== undefined ||
      report.dnf4_library_sha256 !== undefined) throw fail('unexpected_dnf_transaction_selection');
  const selectedDistribution = report.apt_distribution ?? report.dnf_distribution;
  const distribution = selectedDistribution ? selectedDistribution + '/' : '';
  const prefix = `${channel}/${manager}/${distribution}${report.architecture}/`;
  const files = report.objects.map(object => {
    if (!object || Object.keys(object).sort().join() !== 'path,role,sha256,size' ||
        typeof object.path !== 'string' ||
        (object.path !== channel + '/application-key.asc' && !object.path.startsWith(prefix)) ||
        !['immutable', 'index-alias', 'catalog'].includes(object.role)) {
      throw fail('invalid_linux_preparation_inventory');
    }
    return { path: `/downloads/linux/${object.path}`, file: join(publicRoot, object.path),
      sha256: object.sha256, size: object.size };
  });
  const plan = { schemaVersion: 1, channel, files };
  // The delivery handler owns URL admission. No independent permissive regex or
  // caller-supplied storage key may turn a relative inventory path into egress.
  (production ? productionPublicationPlan : publicationPlan)(JSON.stringify(plan), JSON.stringify({ schemaVersion: 1, files: [] }));
  const names = new Set(report.objects.map(object => object.path));
  const catalogs = manager === 'apt' ? ['dists/' + channel + '/InRelease'] : ['repodata/repomd.xml', 'repodata/repomd.xml.asc'];
  const packages = report.objects.filter(object => object.path.startsWith(prefix + (manager === 'apt' ? 'pool/' : 'packages/')));
  const previousDnf = report.dnf_predecessor;
  if (previousDnf !== undefined && (!enterprise || !previousDnf || Object.keys(previousDnf).sort().join() !== 'repomd,revision' ||
      !Number.isInteger(previousDnf.revision) || previousDnf.revision < 1 || previousDnf.revision >= report.package_coordinates.revision ||
      typeof previousDnf.repomd !== 'string' || Buffer.byteLength(previousDnf.repomd) > 65536 ||
      !hex(report.signed_application_sha256) || report.signed_application_sha256 === report.transaction_helper?.signed_package_sha256 ||
      !packages.some(file => file.sha256 === report.signed_application_sha256))) throw fail('invalid_dnf_predecessor');
  if (previousDnf === undefined && report.signed_application_sha256 !== undefined) throw fail('unexpected_dnf_signed_application');
  const prior = report.apt_predecessor;
  if (prior !== undefined && (!scoped || !prior || Object.keys(prior).sort().join() !== 'sha256,size,version' ||
      !hex(prior.sha256) || prior.sha256 === report.input_package_sha256 ||
      !Number.isSafeInteger(prior.size) || prior.size < 1 ||
      compareAptRevisions(prior.version, report.package_coordinates.deb_version) >= 0 ||
      !packages.some(file => file.sha256 === prior.sha256 && file.size === prior.size))) {
    throw fail('invalid_apt_predecessor');
  }
  if (!names.has(channel + '/application-key.asc') || catalogs.some(path => !names.has(prefix + path)) ||
      (prior ? packages.length < 2 : previousDnf ? packages.length < 4 || packages.length % 2 !== 0 : packages.length !== (enterprise ? 2 : 1)) ||
      (manager === 'apt' && !packages.some(file => file.sha256 === report.input_package_sha256))) {
    throw fail('incomplete_linux_preparation_inventory');
  }
  if (enterprise) {
    const helper = report.transaction_helper;
    if (!helper || Object.keys(helper).sort().join() !== 'architecture,input_package_sha256,name,release,signed_bytes,signed_package_sha256,version' ||
        helper.name !== 'branespace-dnf4-transaction' || helper.architecture !== (report.architecture === 'arm64' ? 'aarch64' : 'x86_64') ||
        helper.version !== report.package_coordinates.rpm_version || helper.release !== report.package_coordinates.rpm_release ||
        !hex(helper.input_package_sha256) || helper.input_package_sha256 === report.input_package_sha256 ||
        !hex(helper.signed_package_sha256) || !Number.isSafeInteger(helper.signed_bytes) || helper.signed_bytes < 1 ||
        !packages.some(file => file.sha256 === helper.signed_package_sha256 && file.size === helper.signed_bytes) ||
        !packages.every(file => file.role === 'immutable') || !report.objects.some(file => /-primary\.xml\.(gz|zst)$/.test(file.path))) {
      throw fail('invalid_enterprise_transaction_helper');
    }
    linuxApplicationPackage(report, files);
  }
  if (scoped) {
    const dist = prefix + 'dists/production/';
    const index = dist + 'main/binary-' + (report.architecture === 'arm64' ? 'arm64' : 'amd64') + '/';
    const objects = new Map(report.objects.map(object => [object.path, object]));
    if (objects.get(dist + 'InRelease')?.role !== 'catalog' || objects.get(dist + 'Release')?.role !== 'catalog' ||
        packages.some(file => file.role !== 'immutable') || objects.get(channel + '/application-key.asc')?.role !== 'immutable') {
      throw fail('incomplete_signed_distribution_catalog');
    }
    for (const filename of ['Packages', 'Packages.gz']) {
      const entry = objects.get(index + filename);
      const immutable = entry && objects.get(index + 'by-hash/SHA256/' + entry.sha256);
      if (entry?.role !== 'index-alias' || immutable?.role !== 'immutable' ||
          immutable.sha256 !== entry.sha256 || immutable.size !== entry.size) throw fail('incomplete_distribution_package_index');
    }
  }
  // These fields describe a preparation result, not cryptographic authority.
  // The operator still owns signature/expiry checks and approval of the release.
  return plan;
}

export function linuxInstallerPlan(report, script, { installer, 'installer-url': installerUrl, revisions }, plan) {
  if (!selectedPackage(report) || report.package !== 'branespace' || typeof script !== 'string') {
    throw fail('explicit_linux_release_required_for_installer');
  }
  const labels = report.package_coordinates;
  const url = new URL(installerUrl);
  const production = plan.channel === 'production';
  const origin = production ? 'https://branespace.ai' : ORIGIN;
  const prefix = `/downloads/linux/${plan.channel}/install/${labels.release_version}/${report.architecture}/`;
  const path = prefix + (revisions ? revisions.bootstrap + '/' : '') + 'install.sh';
  if (revisions && (!production || !validInstallerRevisions(revisions) ||
      labels.revision !== revisions[report.package_format === 'deb' ? 'apt' : 'dnf'])) throw fail('linux_installer_revision_differs');
  if (url.href !== installerUrl || url.href !== origin + path) throw fail('explicit_' + plan.channel + '_installer_url_required');
  const pins = { CHANNEL: plan.channel, BASE_URL: origin + '/downloads/linux/' + plan.channel,
    REPOSITORY_HOST: new URL(origin).hostname, KEY_FINGERPRINT: report.fingerprint,
    ARCHITECTURE: report.architecture, RELEASE_VERSION: labels.release_version,
    DEB_VERSION: revisions ? labels.rpm_version + '-' + revisions.apt : labels.deb_version, RPM_VERSION: labels.rpm_version,
    RPM_RELEASE: revisions ? String(revisions.dnf) : labels.rpm_release, PACKAGE: labels.name };
  for (const [name, value] of Object.entries(pins)) {
    // Core uses shlex.quote for these closed, literal values. Tildes in native
    // prerelease versions require single quotes; never evaluate shell input.
    const literal = /^[\w@%+=:,./-]+$/.test(value) ? value : `'${value}'`;
    const matches = [...script.matchAll(new RegExp(`^ *readonly ${name}=([^\\r\\n]+)$`, 'gm'))];
    if (matches.length !== 1 || matches[0][1] !== literal) throw fail('installer_pin_differs_from_selected_repository');
  }
  const immutable = { path, file: installer, sha256: createHash('sha256').update(script).digest('hex'),
    size: Buffer.byteLength(script, 'utf8') };
  const files = [...plan.files, immutable];
  if (revisions) files.push({ ...immutable, path: prefix + 'current/install.sh' });
  const result = { ...plan, files };
  (production ? productionPublicationPlan : publicationPlan)(JSON.stringify(result), JSON.stringify({ schemaVersion: 1, files: [] }));
  return result;
}

async function ownedDirectory(path) {
  const absolute = resolve(path);
  const facts = await stat(absolute);
  if (await realpath(absolute) !== absolute || !facts.isDirectory() ||
      facts.uid !== process.getuid() || (facts.mode & 0o022)) throw fail('public_directory_custody_invalid');
  return absolute;
}

export async function prepareLinuxPlan(options) {
  const { repository, public: directory, output } = options;
  const hasInstaller = options.installer !== undefined;
  if (hasInstaller !== (options['installer-url'] !== undefined)) throw fail('require_installer_and_url_together');
  const report = JSON.parse(await readPrivateControl(repository));
  const root = await ownedDirectory(directory);
  let plan = linuxPlan(report, root);
  if (hasInstaller) {
    const installer = resolve(options.installer);
    const script = await readPrivateControl(installer);
    plan = linuxInstallerPlan(report, script, { ...options, installer }, plan);
  }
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
    sourceBytesVerified: true, ...(hasInstaller ? { installerPinsVerified: true } : {}),
    signaturesVerified: false, uploaded: false, publicationEligible: false };
}

async function main() {
  const { values } = parseArgs({ options: { repository: { type: 'string' }, public: { type: 'string' },
    output: { type: 'string' }, installer: { type: 'string' }, 'installer-url': { type: 'string' }, help: { type: 'boolean' } } });
  if (values.help) {
    console.log('Prepare local staging inputs: --repository PRIVATE_REPOSITORY_JSON --public CANONICAL_PUBLIC_DIRECTORY --output NEW_PRIVATE_PLAN_JSON [--installer PRIVATE_INSTALL_SH --installer-url EXACT_STAGING_INSTALLER_URL]\nConsumes Core R&D Linux preparation output, verifies every selected file, and never uploads or signs. Requires Node 24.');
    return;
  }
  if (!['output,public,repository', 'installer,installer-url,output,public,repository'].includes(Object.keys(values).sort().join())) throw fail('require_repository_public_output_and_optional_installer_pair');
  console.log(JSON.stringify(await prepareLinuxPlan(values)));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('Linux upload-plan preparation failed. Inspect the selected inventory, file bytes and output custody. Nothing was uploaded.'); process.exitCode = 1; });
}
