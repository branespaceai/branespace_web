/** Prepare final Windows staging bytes. No signing, upload or release authority. */
import { createHash } from 'node:crypto';
import { open, realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chocolateyPackageVersion, MAX_AUTHENTICODE_BLOCK_BYTES, MAX_SIGNED_WINDOWS_BOOTSTRAP_BYTES, MAX_WINDOWS_BOOTSTRAP_SOURCE_BYTES } from '../src/worker/downloads.ts';
import { productionPublicationPlan, publicationPlan } from './stage-application-release.mjs';
import { readPrivateControl, sourceFacts, verifySource } from './stage-application-object.mjs';

const ORIGIN = 'https://branespace-site-staging.ivansivak.workers.dev';
const stop = code => Object.assign(new Error(code), { code });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const size = (value, maximum) => Number.isSafeInteger(value) && value > 0 && value <= maximum;

/** Windows verifies Authenticode; the production map binds that observation to both byte sequences. */
function verifyBootstrap(unsigned, signed, verification, pins) {
  const keys = 'qualified,schema,signed_bytes,signed_sha256,signer_sha256,timestamped,unsigned_bytes,unsigned_sha256,verified';
  const signatureBlock = /^(?:\r?\n)?# SIG # Begin signature block\r?\n(?:# [A-Za-z0-9+/=]{1,120}\r?\n)+# SIG # End signature block(?:\r?\n)?$(?![\s\S])/;
  if (typeof unsigned !== 'string' || !size(Buffer.byteLength(unsigned), MAX_WINDOWS_BOOTSTRAP_SOURCE_BYTES) ||
      Buffer.byteLength(signed) - Buffer.byteLength(unsigned) > MAX_AUTHENTICODE_BLOCK_BYTES ||
      !unsigned.endsWith('\n') || /[^\x09\x0a\x0d\x20-\x7e]/.test(unsigned) ||
      unsigned.includes('# SIG #') || !signed.startsWith(unsigned) || !signatureBlock.test(signed.slice(unsigned.length)) ||
      !verification || Object.keys(verification).sort().join() !== keys || verification.schema !== 'branespace.windows_bootstrap_signature.v1' ||
      verification.qualified !== false || verification.verified !== true || verification.timestamped !== true ||
      !pins.includes(verification.signer_sha256) || verification.unsigned_sha256 !== sha(unsigned) ||
      verification.unsigned_bytes !== Buffer.byteLength(unsigned) || verification.signed_sha256 !== sha(signed) ||
      verification.signed_bytes !== Buffer.byteLength(signed)) throw stop('windows_bootstrap_signature_differs');
}

/** Match Core's canonical manifest without treating JSON observations as signing proof. */
export function windowsManifest(raw) {
  let value;
  try { value = JSON.parse(raw); } catch { throw stop('invalid_windows_payload_manifest'); }
  const record = { schema: value?.schema, version: value?.version, architecture: value?.architecture,
    compatibility_sha256: value?.compatibility_sha256, archive_sha256: value?.archive_sha256,
    archive_bytes: value?.archive_bytes, installer_sha256: value?.installer_sha256,
    installer_bytes: value?.installer_bytes };
  if (JSON.stringify(record) + '\n' !== raw || record.schema !== 'branespace.windows_download.v1' ||
      typeof record.version !== 'string' ||
      !/^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})(?:(a|b|rc)[1-9][0-9]{0,3})?$/.test(record.version) ||
      !['x86_64', 'arm64'].includes(record.architecture) || !hex(record.compatibility_sha256) ||
      !hex(record.archive_sha256) || !size(record.archive_bytes, 2 * 1024 ** 3) ||
      !hex(record.installer_sha256) || !size(record.installer_bytes, 64 * 1024 ** 2)) {
    throw stop('invalid_windows_payload_manifest');
  }
  return record;
}

export function windowsPlan(report, manifestText, script, catalog, options, packageReport, packageFacts, channel = 'staging') {
  const production = channel === 'production';
  if (!production && channel !== 'staging') throw stop('unknown_download_channel');
  const manifest = windowsManifest(manifestText), pins = options['signer-sha256'];
  if (!Array.isArray(pins) || pins.length < 1 || pins.length > 8 ||
      new Set(pins).size !== pins.length || pins.some(pin => !hex(pin))) throw stop('explicit_signer_pins_required');
  const fields = 'architecture,archive_bytes,archive_sha256,catalog_sha256,catalog_signer_sha256,compatibility_sha256,installer_sha256,installer_signer_sha256,manifest_sha256,qualified,schema,scope,verified,version';
  if (!report || Object.keys(report).sort().join() !== fields ||
      report.schema !== 'branespace.windows_download_observation.v1' ||
      report.qualified !== false || report.verified !== true || report.scope !== 'payload' ||
      report.manifest_sha256 !== sha(manifestText) || report.catalog_sha256 !== catalog?.sha256 ||
      ['version', 'architecture', 'compatibility_sha256', 'archive_sha256', 'archive_bytes', 'installer_sha256']
        .some(key => report[key] !== manifest[key]) ||
      !pins.includes(report.catalog_signer_sha256) || !pins.includes(report.installer_signer_sha256)) {
    throw stop('windows_verification_observation_differs');
  }
  const url = new URL(options['base-url']);
  const chocolatey = options.package !== undefined;
  const revision = url.pathname.split('/').at(chocolatey ? -2 : -1);
  const prefix = `/downloads/windows/${channel}/${manifest.version}/${manifest.architecture}/${revision}` + (chocolatey ? '/chocolatey' : '');
  if (!/^[1-9][0-9]{0,3}$/.test(revision) || url.href !== options['base-url'] ||
      url.href !== (production ? 'https://branespace.ai' : ORIGIN) + prefix) throw stop('explicit_windows_' + channel + '_directory_required');
  const literals = { Channel: channel, BaseUrl: url.href, ExpectedVersion: manifest.version,
    ExpectedArchitecture: manifest.architecture, ExpectedCompatibilitySha256: manifest.compatibility_sha256,
    ExpectedArchiveSha256: manifest.archive_sha256 };
  const expected = Object.entries(literals).map(([key, value]) => [`$${key}`, `'${value}'`]);
  expected.push(['[long]$ExpectedArchiveBytes', String(manifest.archive_bytes)],
    ['$AllowedSignerSha256', `@(${pins.map(pin => `'${pin}'`).join(',')})`]);
  const maximum = production && !chocolatey ? MAX_SIGNED_WINDOWS_BOOTSTRAP_BYTES : MAX_WINDOWS_BOOTSTRAP_SOURCE_BYTES;
  if (typeof script !== 'string' || !size(Buffer.byteLength(script), maximum)) throw stop('invalid_windows_installer_script');
  if (production && !chocolatey) verifyBootstrap(options.unsignedBootstrap, script, options.bootstrapVerification, pins);
  for (const [key, value] of expected) {
    const lines = script.split(/\r?\n/).filter(line => line.startsWith(key + '='));
    if (lines.length !== 1 || lines[0] !== `${key}=${value}`) throw stop('windows_installer_pins_differ');
  }
  if (!catalog || Object.keys(catalog).sort().join() !== 'sha256,size' ||
      !hex(catalog.sha256) || !size(catalog.size, 16 * 1024 ** 2)) throw stop('invalid_windows_catalog_facts');
  const fact = bytes => ({ sha256: sha(bytes), size: Buffer.byteLength(bytes) });
  let packageName;
  if (chocolatey) {
    const packageVersion = chocolateyPackageVersion(manifest.version, Number(revision));
    const fields = 'allowed_signer_sha256,bootstrap_bytes,bootstrap_sha256,compatibility_sha256,manifest_sha256,package_bytes,package_sha256,package_version,qualified,revision,schema,verified,version';
    if (!packageReport || Object.keys(packageReport).sort().join() !== fields ||
        packageReport.schema !== 'branespace.chocolatey_package_observation.v1' ||
        packageReport.qualified !== false || packageReport.verified !== true ||
        packageReport.version !== manifest.version || packageReport.revision !== Number(revision) ||
        packageReport.package_version !== packageVersion || packageReport.compatibility_sha256 !== manifest.compatibility_sha256 ||
        packageReport.manifest_sha256 !== sha(manifestText) || packageReport.bootstrap_sha256 !== sha(script) ||
        packageReport.bootstrap_bytes !== Buffer.byteLength(script) ||
        JSON.stringify(packageReport.allowed_signer_sha256) !== JSON.stringify(pins) ||
        !packageFacts || Object.keys(packageFacts).sort().join() !== 'sha256,size' ||
        !hex(packageFacts.sha256) || !size(packageFacts.size, 16 * 1024 ** 2) ||
        packageReport.package_sha256 !== packageFacts.sha256 || packageReport.package_bytes !== packageFacts.size) {
      throw stop('chocolatey_verification_observation_differs');
    }
    packageName = `branespace.${packageVersion}.nupkg`;
  }
  const selected = [
    ['application.zip', { sha256: manifest.archive_sha256, size: manifest.archive_bytes }],
    ['BranespaceInstaller.exe', { sha256: manifest.installer_sha256, size: manifest.installer_bytes }],
    ['payload.json', fact(manifestText)], ['payload.cat', catalog],
    chocolatey ? [packageName, packageFacts] : ['install.ps1', fact(script)],
  ];
  const plan = { schemaVersion: 1, channel, files: selected.map(([name, facts]) => ({
    path: `${prefix}/${name}`, file: name === 'install.ps1' ? options.installer : name === packageName ? options.package : join(options.payload, name), ...facts,
  })) };
  (production ? productionPublicationPlan : publicationPlan)(JSON.stringify(plan), JSON.stringify({ schemaVersion: 1, files: [] }));
  return plan;
}

async function ownedDirectory(path) {
  const info = await stat(path);
  if (await realpath(path) !== path || !info.isDirectory() ||
      info.uid !== process.getuid() || (info.mode & 0o022)) throw stop('windows_preparation_directory_custody_invalid');
}

export async function prepareWindowsPlan(options) {
  const chocolatey = options.package !== undefined;
  if (chocolatey !== (options['package-verification'] !== undefined)) throw stop('require_chocolatey_preparation_inputs');
  const selected = { ...options, payload: resolve(options.payload), installer: resolve(options.installer),
    ...(chocolatey ? { package: resolve(options.package) } : {}) };
  await ownedDirectory(selected.payload);
  const report = JSON.parse(await readPrivateControl(options.verification));
  const manifest = await readPrivateControl(join(selected.payload, 'payload.json'));
  const script = await readPrivateControl(selected.installer);
  const catalog = await sourceFacts(join(selected.payload, 'payload.cat'), 16 * 1024 ** 2);
  const packageReport = chocolatey ? JSON.parse(await readPrivateControl(options['package-verification'])) : undefined;
  const packageFacts = chocolatey ? await sourceFacts(selected.package, 16 * 1024 ** 2) : undefined;
  const plan = windowsPlan(report, manifest, script, catalog, selected, packageReport, packageFacts);
  for (const file of plan.files) await verifySource(file);
  const output = resolve(options.output), parent = dirname(output);
  await ownedDirectory(parent);
  const bytes = JSON.stringify(plan, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > 65536) throw stop('upload_plan_control_file_too_large');
  const file = await open(output, 'wx', 0o600);
  try { await file.writeFile(bytes); await file.sync(); } finally { await file.close(); }
  const namespace = await open(parent, 'r');
  try { await namespace.sync(); } finally { await namespace.close(); }
  return { schemaVersion: 1, channel: 'staging', paths: 5, sourceBytesVerified: true,
    installerPinsVerified: true, ...(chocolatey ? { packageVerificationObserved: true } : {}),
    signaturesVerified: false, uploaded: false, publicationEligible: false };
}

async function main() {
  const { values } = parseArgs({ options: {
    verification: { type: 'string' }, payload: { type: 'string' }, installer: { type: 'string' },
    'base-url': { type: 'string' }, 'signer-sha256': { type: 'string', multiple: true },
    package: { type: 'string' }, 'package-verification': { type: 'string' },
    output: { type: 'string' }, help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log('Prepare Windows staging inputs: --verification PRIVATE_NATIVE_OBSERVATION_JSON --payload PRIVATE_PAYLOAD_DIRECTORY --installer PRIVATE_INSTALL_PS1 --base-url EXACT_STAGING_RELEASE_DIRECTORY --signer-sha256 OWNER_SELECTED_CERTIFICATE_PIN --output NEW_PRIVATE_PLAN_JSON\nFor Chocolatey add --package PRIVATE_SIGNED_NUPKG --package-verification PRIVATE_NATIVE_PACKAGE_OBSERVATION_JSON, use its /chocolatey base URL and embedded tools/branespace.ps1 as --installer. Checks bytes and literal pins on a POSIX publishing host with Node 24. Native signing and qualification remain separate. Never signs, uploads or deploys.');
    return;
  }
  const expected = 'base-url,installer,output,' + (values.package !== undefined ? 'package,package-verification,' : '') +
    'payload,signer-sha256,verification';
  if (Object.keys(values).sort().join() !== expected) {
    throw stop('require_windows_preparation_inputs');
  }
  console.log(JSON.stringify(await prepareWindowsPlan(values)));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    console.error('Windows upload-plan preparation failed. Inspect the native observation, final payload, installer pins and output custody. Nothing was uploaded.');
    process.exitCode = 1;
  });
}
