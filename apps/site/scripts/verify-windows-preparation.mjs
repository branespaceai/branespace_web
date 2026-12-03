/** Inert final-byte preparation. No Windows execution, signing or remote services. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, chmod, link, mkdir, mkdtemp, readFile, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { prepareWindowsPlan, windowsManifest } from './prepare-windows-release.mjs';
import { publicationPlan } from './stage-application-release.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const absent = path => assert.rejects(access(path), { code: 'ENOENT' });
const origin = 'https://branespace-site-staging.ivansivak.workers.dev';

async function fixture(chocolatey = false, architecture = 'x86_64') {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'brane-windows-plan-'));
  const payload = join(root, 'payload');
  await mkdir(payload, { mode: 0o700 });
  const archive = Buffer.from('inert archive'), installer = Buffer.from('inert native installer');
  const manifest = { schema: 'branespace.windows_download.v1', version: '0.1.0rc1', architecture,
    compatibility_sha256: 'c'.repeat(64), archive_sha256: sha(archive), archive_bytes: archive.length,
    installer_sha256: sha(installer), installer_bytes: installer.length };
  const signer = 'a'.repeat(64);
  const report = { schema: 'branespace.windows_download_observation.v1', qualified: false, verified: true,
    scope: 'payload', version: manifest.version, architecture: manifest.architecture,
    compatibility_sha256: manifest.compatibility_sha256, archive_sha256: manifest.archive_sha256,
    archive_bytes: manifest.archive_bytes, installer_sha256: manifest.installer_sha256,
    catalog_signer_sha256: signer, installer_signer_sha256: signer,
    manifest_sha256: sha(JSON.stringify(manifest) + '\n'), catalog_sha256: sha('inert catalog; no signature') };
  const base = `${origin}/downloads/windows/staging/0.1.0rc1/${architecture}/7` + (chocolatey ? '/chocolatey' : '');
  const literals = { Channel: 'staging', BaseUrl: base, ExpectedVersion: manifest.version,
    ExpectedArchitecture: manifest.architecture, ExpectedCompatibilitySha256: manifest.compatibility_sha256,
    ExpectedArchiveSha256: manifest.archive_sha256 };
  const script = '# Inert preparation fixture; Unicode: ✓\n' +
    Object.entries(literals).map(([key, value]) => `$${key}='${value}'\n`).join('') +
    `[long]$ExpectedArchiveBytes=${archive.length}\n$AllowedSignerSha256=@('${signer}')\n`;
  const options = { verification: join(root, 'verification.json'), payload, installer: join(root, 'install.ps1'),
    'base-url': base, 'signer-sha256': [signer], output: join(root, 'plan.json') };
  const packageBytes = 'Inert signed-package stand-in; no native signature.';
  const packageReport = { schema: 'branespace.chocolatey_package_observation.v1', qualified: false, verified: true,
    version: manifest.version, revision: 7, package_version: '0.1.0-rc0001r0007',
    compatibility_sha256: manifest.compatibility_sha256, manifest_sha256: report.manifest_sha256,
    bootstrap_sha256: sha(script), bootstrap_bytes: Buffer.byteLength(script),
    package_sha256: sha(packageBytes), package_bytes: Buffer.byteLength(packageBytes), allowed_signer_sha256: [signer] };
  if (chocolatey) {
    options.package = join(root, 'branespace.0.1.0-rc0001r0007.nupkg');
    options['package-verification'] = join(root, 'package-verification.json');
    await writeFile(options.package, packageBytes, { mode: 0o600 });
  }
  const save = async () => {
    if (chocolatey) await writeFile(options['package-verification'], JSON.stringify(packageReport), { mode: 0o600 });
    await writeFile(options.verification, JSON.stringify(report), { mode: 0o600 });
    await writeFile(join(payload, 'payload.json'), JSON.stringify(manifest) + '\n', { mode: 0o600 });
  };
  await save();
  await writeFile(join(payload, 'application.zip'), archive, { mode: 0o600 });
  await writeFile(join(payload, 'BranespaceInstaller.exe'), installer, { mode: 0o600 });
  await writeFile(join(payload, 'payload.cat'), 'inert catalog; no signature', { mode: 0o600 });
  await writeFile(options.installer, script, { mode: 0o600 });
  return { root, options, report, manifest, script, packageReport, save,
    run: () => prepareWindowsPlan(options), close: () => rm(root, { recursive: true, force: true }) };
}

test('all five final Windows files feed the existing immutable batch planner', async () => {
  const f = await fixture();
  try {
    assert.deepEqual(await f.run(), { schemaVersion: 1, channel: 'staging', paths: 5,
      sourceBytesVerified: true, installerPinsVerified: true, signaturesVerified: false,
      uploaded: false, publicationEligible: false });
    const raw = await readFile(f.options.output, 'utf8');
    const plan = JSON.parse(raw);
    const prepared = publicationPlan(raw, JSON.stringify({ schemaVersion: 1, files: [] }));
    assert.equal(prepared.candidate.files.length, 5);
    assert.equal(prepared.objects.length, 5);
    assert.equal((await stat(f.options.output)).mode & 0o777, 0o600);
    for (const file of plan.files) {
      const bytes = await readFile(file.file);
      assert.equal(file.size, bytes.length);
      assert.equal(file.sha256, sha(bytes));
      assert.ok(file.path.startsWith('/downloads/windows/staging/0.1.0rc1/x86_64/7/'));
    }
    const changed = structuredClone(plan);
    changed.files[0].sha256 = 'd'.repeat(64);
    assert.throws(() => publicationPlan(JSON.stringify(changed), prepared.candidateText),
      { code: 'immutable_download_coordinate_changed' });
  } finally { await f.close(); }
});

for (const [name, change] of [
  ['partial native verification', f => { f.report.scope = 'installer'; }],
  ['failed native verification', f => { f.report.verified = false; }],
  ['different catalog signer', f => { f.report.catalog_signer_sha256 = 'b'.repeat(64); }],
  ['different installer signer', f => { f.report.installer_signer_sha256 = 'b'.repeat(64); }],
  ['different release', f => { f.report.version = '0.2.0'; }],
  ['different archive', f => { f.report.archive_sha256 = 'b'.repeat(64); }],
  ['different catalog bytes', f => { f.report.catalog_sha256 = 'b'.repeat(64); }],
  ['different manifest bytes', f => { f.report.manifest_sha256 = 'b'.repeat(64); }],
  ['qualification claim', f => { f.report.qualified = true; }],
  ['extra report fields', f => { f.report.command = 'not admitted'; }],
]) test(`${name} cannot produce an upload plan`, async () => {
  const f = await fixture();
  try {
    change(f); await f.save();
    await assert.rejects(f.run(), { code: 'windows_verification_observation_differs' });
    await absent(f.options.output);
  } finally { await f.close(); }
});

test('Windows Arm64 direct files require matching manifest, observation and directory', async () => {
  const f = await fixture(false, 'arm64');
  try {
    const swapped = f.options['base-url'].replace('/arm64/', '/x86_64/');
    await assert.rejects(prepareWindowsPlan({ ...f.options, 'base-url': swapped }),
      { code: 'explicit_windows_staging_directory_required' });
    await absent(f.options.output);
    await f.run();
    const plan = JSON.parse(await readFile(f.options.output, 'utf8'));
    assert.equal(plan.files.length, 5);
    assert.ok(plan.files.every(file => file.path.startsWith('/downloads/windows/staging/0.1.0rc1/arm64/7/')));
  } finally { await f.close(); }
});

test('manifest canonical spelling, closed fields and native byte bounds are enforced', () => {
  const value = { schema: 'branespace.windows_download.v1', version: '0.1.0rc1', architecture: 'x86_64',
    compatibility_sha256: 'a'.repeat(64), archive_sha256: 'b'.repeat(64), archive_bytes: 1,
    installer_sha256: 'c'.repeat(64), installer_bytes: 1 };
  const raw = JSON.stringify(value) + '\n';
  assert.deepEqual(windowsManifest(raw), value);
  for (const invalid of [raw.trimEnd(), raw.replace('"archive_bytes":1', '"archive_bytes":1,"archive_bytes":1'),
    JSON.stringify({ ...value, extra: true }) + '\n', JSON.stringify(value, null, 2) + '\n',
    ...[{ version: '01.0.0' }, { architecture: 'ia32' }, { archive_bytes: 2 * 1024 ** 3 + 1 },
      { installer_bytes: 64 * 1024 ** 2 + 1 }].map(change => JSON.stringify({ ...value, ...change }) + '\n')]) {
    assert.throws(() => windowsManifest(invalid), { code: 'invalid_windows_payload_manifest' });
  }
});

test('wrong origin, channel, release or noncanonical directory cannot select uploads', async () => {
  const f = await fixture();
  try {
    for (const base of [f.options['base-url'].replace(origin, 'https://elsewhere.invalid'),
      f.options['base-url'].replace('/staging/', '/production/'),
      f.options['base-url'].replace('0.1.0rc1', '0.2.0'), f.options['base-url'] + '/',
      f.options['base-url'] + '?token=private', f.options['base-url'] + '#x',
      f.options['base-url'].replace('/7', '/07')]) {
      await assert.rejects(prepareWindowsPlan({ ...f.options, 'base-url': base }),
        { code: 'explicit_windows_staging_directory_required' });
      await absent(f.options.output);
    }
  } finally { await f.close(); }
});

test('script pins and explicit signer list must match the native observation', async () => {
  const f = await fixture();
  try {
    for (const pins of [[], ['not a pin'], ['a'.repeat(64), 'a'.repeat(64)]]) {
      await assert.rejects(prepareWindowsPlan({ ...f.options, 'signer-sha256': pins }),
        { code: 'explicit_signer_pins_required' });
    }
    for (const script of [f.script.replace("$Channel='staging'", "$Channel='production'"),
      f.script + "$Channel='staging'\n", f.script.replace("$AllowedSignerSha256=@('", "$AllowedSignerSha256=@('b")]) {
      await writeFile(f.options.installer, script);
      await assert.rejects(f.run(), { code: 'windows_installer_pins_differ' });
      await absent(f.options.output);
    }
  } finally { await f.close(); }
});

for (const name of ['application.zip', 'BranespaceInstaller.exe']) {
  test(`changed ${name} stops preparation before the map is created`, async () => {
    const f = await fixture();
    try {
      const path = join(f.options.payload, name), original = await readFile(path);
      await writeFile(path, Buffer.alloc(original.length, 88));
      await assert.rejects(f.run(), { code: 'input_checksum_mismatch' });
      await absent(f.options.output);
    } finally { await f.close(); }
  });
}

test('catalog bounds, links and writable files retain the uploader custody checks', async () => {
  const f = await fixture();
  try {
    const catalog = join(f.options.payload, 'payload.cat'), saved = join(f.root, 'catalog.saved');
    await writeFile(catalog, '');
    await assert.rejects(f.run(), { code: 'input_size_mismatch' });
    await writeFile(saved, 'inert catalog', { mode: 0o600 });
    await rm(catalog); await symlink(saved, catalog);
    await assert.rejects(f.run(), { code: 'indirect_input_path' });
    await rm(catalog); await link(saved, catalog);
    await assert.rejects(f.run(), { code: 'input_custody_invalid' });
    await rm(catalog); await writeFile(catalog, 'catalog', { mode: 0o666 }); await chmod(catalog, 0o666);
    await assert.rejects(f.run(), { code: 'input_custody_invalid' });
    await absent(f.options.output);
  } finally { await f.close(); }
});

test('an existing plan remains unchanged and missing inputs cannot create another', async () => {
  const f = await fixture();
  try {
    await f.run(); const original = await readFile(f.options.output, 'utf8');
    await assert.rejects(f.run(), { code: 'EEXIST' });
    assert.equal(await readFile(f.options.output, 'utf8'), original);
    await rm(join(f.options.payload, 'payload.cat'));
    const output = join(f.root, 'second-plan.json');
    await assert.rejects(prepareWindowsPlan({ ...f.options, output }), { code: 'ENOENT' });
    await absent(output);
  } finally { await f.close(); }
});


test('Chocolatey preparation maps the signed recipe and four adjacent payloads without a direct bootstrap', async () => {
  const f = await fixture(true);
  try {
    const result = await f.run(), raw = await readFile(f.options.output, 'utf8');
    assert.equal(result.packageVerificationObserved, true); assert.equal(result.signaturesVerified, false);
    assert.equal(result.publicationEligible, false); assert.equal(result.uploaded, false);
    const plan = JSON.parse(raw), prepared = publicationPlan(raw, JSON.stringify({ schemaVersion: 1, files: [] }));
    assert.equal(prepared.objects.length, 5);
    assert.deepEqual(plan.files.map(file => file.path.split('/').at(-1)),
      ['application.zip', 'BranespaceInstaller.exe', 'payload.json', 'payload.cat', 'branespace.0.1.0-rc0001r0007.nupkg']);
    for (const file of plan.files) {
      const bytes = await readFile(file.file);
      assert.equal(file.sha256, sha(bytes)); assert.equal(file.size, bytes.length);
      assert.match(file.path, /\/7\/chocolatey\//);
    }
    assert.equal((await stat(f.options.output)).mode & 0o777, 0o600);
  } finally { await f.close(); }
});

for (const [name, change] of [
  ['failed verification', value => { value.verified = false; }],
  ['qualification claim', value => { value.qualified = true; }],
  ['changed signer policy', value => { value.allowed_signer_sha256 = ['b'.repeat(64)]; }],
  ['changed signed manifest', value => { value.manifest_sha256 = 'b'.repeat(64); }],
  ['changed embedded bootstrap', value => { value.bootstrap_sha256 = 'b'.repeat(64); }],
  ['changed bootstrap size', value => { value.bootstrap_bytes++; }],
  ['changed package digest', value => { value.package_sha256 = 'b'.repeat(64); }],
  ['changed package size', value => { value.package_bytes++; }],
  ['different revision', value => { value.revision = 8; }],
  ['different package label', value => { value.package_version = '0.1.0-rc0001r0008'; }],
  ['different compatibility', value => { value.compatibility_sha256 = 'b'.repeat(64); }],
  ['additional authority', value => { value.command = 'not admitted'; }],
]) test(`Chocolatey ${name} cannot create a plan`, async () => {
  const f = await fixture(true);
  try {
    change(f.packageReport); await f.save();
    await assert.rejects(f.run(), { code: 'chocolatey_verification_observation_differs' });
    await absent(f.options.output);
  } finally { await f.close(); }
});

test('Chocolatey rejects substituted bytes, a direct URL and an incomplete observation pair', async () => {
  const f = await fixture(true);
  try {
    const bytes = await readFile(f.options.package);
    await writeFile(f.options.package, Buffer.alloc(bytes.length, 'x'));
    await assert.rejects(f.run(), { code: 'chocolatey_verification_observation_differs' });
    await writeFile(f.options.package, bytes);
    await assert.rejects(prepareWindowsPlan({ ...f.options, 'base-url': f.options['base-url'].replace('/chocolatey', '') }),
      { code: 'explicit_windows_staging_directory_required' });
    await assert.rejects(prepareWindowsPlan({ ...f.options, 'package-verification': undefined }),
      { code: 'require_chocolatey_preparation_inputs' });
    await assert.rejects(prepareWindowsPlan({ ...f.options, package: undefined }),
      { code: 'require_chocolatey_preparation_inputs' });
    await absent(f.options.output);
  } finally { await f.close(); }
});
