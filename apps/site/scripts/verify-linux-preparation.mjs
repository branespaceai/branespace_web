/** Local composition checks. Fixture metadata and bytes are deliberately unsigned. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, chmod, link, mkdir, mkdtemp, readFile, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { linuxPlan, prepareLinuxPlan } from './prepare-linux-release.mjs';
import { publicationPlan } from './stage-application-release.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const empty = JSON.stringify({ schemaVersion: 1, files: [] });
const absent = path => assert.rejects(access(path), { code: 'ENOENT' });

async function fixture(format = 'deb', architecture = 'arm64') {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'brane-linux-plan-'));
  const publicRoot = join(root, 'public');
  await mkdir(publicRoot, { mode: 0o700 });
  const report = { mode: 'R&D', channel: 'staging', package: 'branespace-rd', package_format: format,
    architecture, archive_payload_verified: true, release_admission_executed: true,
    release_qualified: false, publication_eligible: false, uploaded: false,
    application_sha256: sha('inert application'), input_package_sha256: sha('inert unsigned package'),
    fingerprint: 'A'.repeat(40), objects: [] };
  async function add(path, bytes, role) {
    const file = join(publicRoot, path);
    await mkdir(dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file, bytes, { mode: 0o644 });
    report.objects.push({ path, sha256: sha(bytes), size: Buffer.byteLength(bytes), role });
    return file;
  }
  const bytes = `inert ${format} package, no executable payload or signature`;
  const prefix = `staging/${format === 'deb' ? 'apt' : 'dnf'}/${architecture}`;
  const packageFile = await add(`${prefix}/${format === 'deb' ? 'pool' : 'packages'}/${sha(bytes)}.${format}`, bytes, 'immutable');
  await add('staging/application-key.asc', 'inert public key, not an OpenPGP key', 'immutable');
  if (format === 'deb') {
    report.input_package_sha256 = sha(bytes);
    const path = `${prefix}/dists/staging/main/binary-${architecture === 'x86_64' ? 'amd64' : 'arm64'}`;
    await add(`${path}/Packages`, 'inert index', 'index-alias');
    await add(`${path}/by-hash/SHA256/${sha('inert index')}`, 'inert index', 'immutable');
    await add(`${prefix}/dists/staging/InRelease`, 'inert catalog, not a signature', 'catalog');
  } else {
    const index = 'inert compressed index';
    await add(`${prefix}/repodata/${sha(index)}-primary.xml.zst`, index, 'immutable');
    await add(`${prefix}/repodata/repomd.xml`, 'inert catalog', 'catalog');
    await add(`${prefix}/repodata/repomd.xml.asc`, 'inert detached signature', 'catalog');
  }
  const paths = { repository: join(root, 'repository.json'), public: publicRoot, output: join(root, 'plan.json') };
  const save = () => writeFile(paths.repository, JSON.stringify(report), { mode: 0o600 });
  await save();
  return { root, report, paths, packageFile, save, run: () => prepareLinuxPlan(paths),
    close: () => rm(root, { recursive: true, force: true }) };
}

for (const format of ['deb', 'rpm']) for (const architecture of ['arm64', 'x86_64']) {
  test(`${format}/${architecture} copied output produces a private plan accepted by the actual batch planner`, async () => {
    const f = await fixture(format, architecture);
    try {
      const result = await f.run();
      assert.deepEqual(result, { schemaVersion: 1, channel: 'staging', paths: f.report.objects.length,
        sourceBytesVerified: true, signaturesVerified: false, uploaded: false, publicationEligible: false });
      const text = await readFile(f.paths.output, 'utf8');
      assert.equal((await stat(f.paths.output)).mode & 0o777, 0o600);
      const plan = JSON.parse(text);
      for (const [index, file] of plan.files.entries()) {
        const object = f.report.objects[index];
        assert.deepEqual(file, { path: `/downloads/linux/${object.path}`, file: join(f.paths.public, object.path),
          sha256: object.sha256, size: object.size });
      }
      const prepared = publicationPlan(text, empty);
      assert.equal(prepared.candidate.files.length, f.report.objects.length);
      assert.equal(prepared.objects.length, f.report.objects.length - (format === 'deb' ? 1 : 0));
      if (format === 'rpm') assert.notEqual(plan.files[0].sha256, f.report.input_package_sha256,
        'RPM signing changes the input package bytes. Select the final inventory hash.');
    } finally { await f.close(); }
  });
}

for (const format of ['deb', 'rpm']) {
  test(`${format} accepts explicit normal release labels without claiming qualification`, async () => {
    const f = await fixture(format);
    try {
      f.report.package = 'branespace';
      f.report.package_coordinates = { name: 'branespace', release_version: '0.1.0rc1', revision: 2,
        deb_version: '0.1.0~rc1-2', rpm_version: '0.1.0~rc1', rpm_release: '2' };
      await f.save();
      const result = await f.run();
      assert.equal(result.sourceBytesVerified, true);
      assert.equal(result.signaturesVerified, false);
      assert.equal(result.publicationEligible, false);
      assert.equal(publicationPlan(await readFile(f.paths.output, 'utf8'), empty).candidate.files.length, f.report.objects.length);
    } finally { await f.close(); }
  });
}

test('normal release identity must contain only the exact derived native labels', async () => {
  const f = await fixture();
  try {
    const record = { name: 'branespace', release_version: '1.2.3', revision: 1,
      deb_version: '1.2.3-1', rpm_version: '1.2.3', rpm_release: '1' };
    const report = { ...f.report, package: 'branespace', package_coordinates: record };
    assert.doesNotThrow(() => linuxPlan(report, f.paths.public));
    for (const change of [
      { name: 'branespace-rd' }, { release_version: '01.2.3' }, { release_version: '1.2.3;id' },
      { release_version: '1.2.3rc0' }, { release_version: '1.2.3rc1' },
      { revision: '1' }, { revision: true }, { revision: 0 }, { revision: 10000 },
      { deb_version: '1.2.3-2' }, { rpm_version: '1.2.4' }, { rpm_release: '2' },
      { target: '/opt/other' },
    ]) assert.throws(() => linuxPlan({ ...report, package_coordinates: { ...record, ...change } }, f.paths.public));
    for (const field of Object.keys(record)) {
      const incomplete = { ...record }; delete incomplete[field];
      assert.throws(() => linuxPlan({ ...report, package_coordinates: incomplete }, f.paths.public));
    }
    for (const value of [undefined, null, [], {}, 'branespace']) {
      assert.throws(() => linuxPlan({ ...report, package_coordinates: value }, f.paths.public));
    }
    assert.throws(() => linuxPlan({ ...report, package: 'branespace-rd' }, f.paths.public));
    await absent(f.paths.output);
  } finally { await f.close(); }
});

async function installerFixture(format = 'deb') {
  const f = await fixture(format);
  f.report.package = 'branespace';
  f.report.package_coordinates = { name: 'branespace', release_version: '0.1.0rc1', revision: 2,
    deb_version: '0.1.0~rc1-2', rpm_version: '0.1.0~rc1', rpm_release: '2' };
  await f.save();
  const origin = 'https://branespace-site-staging.ivansivak.workers.dev';
  const pins = { CHANNEL: 'staging', BASE_URL: origin + '/downloads/linux/staging',
    REPOSITORY_HOST: new URL(origin).hostname, KEY_FINGERPRINT: f.report.fingerprint,
    ARCHITECTURE: 'arm64', RELEASE_VERSION: '0.1.0rc1', DEB_VERSION: "'0.1.0~rc1-2'",
    RPM_VERSION: "'0.1.0~rc1'", RPM_RELEASE: '2', PACKAGE: 'branespace' };
  // Deliberately inert bytes. No fixture script is executed by these tests.
  const script = '#!/bin/bash\nexit 99\n' + Object.entries(pins).map(([name, value]) => `    readonly ${name}=${value}\n`).join('');
  f.paths.installer = join(f.root, 'install.sh');
  f.paths['installer-url'] = origin + '/downloads/linux/staging/install/0.1.0rc1/arm64/install.sh';
  await writeFile(f.paths.installer, script, { mode: 0o600 });
  return { ...f, pins, script };
}

for (const format of ['deb', 'rpm']) test(`${format} includes only a matching explicitly selected installer`, async () => {
  const f = await installerFixture(format);
  try {
    const result = await f.run();
    assert.equal(result.installerPinsVerified, true);
    assert.equal(result.paths, f.report.objects.length + 1);
    const plan = JSON.parse(await readFile(f.paths.output, 'utf8'));
    const script = plan.files.at(-1);
    assert.equal(script.path, new URL(f.paths['installer-url']).pathname);
    assert.equal(script.sha256, sha(f.script));
    assert.equal(script.size, Buffer.byteLength(f.script));
    assert.equal(publicationPlan(JSON.stringify(plan), empty).candidate.files.length, result.paths);
  } finally { await f.close(); }
});

test('installer pin changes, omissions and duplicates cannot prepare an upload plan', async () => {
  const f = await installerFixture();
  try {
    for (const [name, value] of Object.entries(f.pins)) {
      const line = `    readonly ${name}=${value}\n`;
      for (const script of [f.script.replace(line, ''), f.script + line, f.script.replace(line, `    readonly ${name}=other\n`)]) {
        await writeFile(f.paths.installer, script);
        await assert.rejects(f.run(), { code: 'installer_pin_differs_from_selected_repository' });
        await absent(f.paths.output);
      }
    }
  } finally { await f.close(); }
});

test('installer URLs and options cannot change channel, release, host or architecture', async () => {
  const f = await installerFixture();
  try {
    for (const url of [f.paths['installer-url'].replace('/staging/', '/production/'),
      f.paths['installer-url'].replace('0.1.0rc1', '0.1.0'), f.paths['installer-url'].replace('arm64', 'x86_64'),
      f.paths['installer-url'].replace('ivansivak.workers.dev', 'other.invalid'),
      f.paths['installer-url'].replace('.workers.dev/', '.workers.dev:443/'), f.paths['installer-url'] + '?preview=1']) {
      await assert.rejects(prepareLinuxPlan({ ...f.paths, 'installer-url': url }), { code: 'explicit_staging_installer_url_required' });
    }
    for (const field of ['installer', 'installer-url']) {
      const options = { ...f.paths }; delete options[field];
      await assert.rejects(prepareLinuxPlan(options), { code: 'require_installer_and_url_together' });
    }
    await chmod(f.paths.installer, 0o644);
    await assert.rejects(f.run());
    await absent(f.paths.output);
  } finally { await f.close(); }
});

test('the actual CLI works with an empty home and no cloud credentials', async () => {
  const f = await fixture();
  try {
    const home = join(f.root, 'empty-home');
    await mkdir(home, { mode: 0o700 });
    const result = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('./prepare-linux-release.mjs', import.meta.url)),
      '--repository', f.paths.repository, '--public', f.paths.public, '--output', f.paths.output],
    { env: { HOME: home, PATH: dirname(process.execPath) }, encoding: 'utf8', timeout: 5000 }));
    assert.equal(result.sourceBytesVerified, true);
    assert.equal(result.uploaded, false);
    await absent(join(home, '.aws'));
  } finally { await f.close(); }
});

test('production or qualified metadata, mixed formats and incomplete inventory are refused', async () => {
  const f = await fixture('rpm');
  try {
    const invalid = [
      { ...f.report, channel: 'production' }, { ...f.report, release_qualified: true },
      { ...f.report, package: 'branespace' }, { ...f.report, publication_eligible: true },
      { ...f.report, architecture: 'x86_64' }, { ...f.report, package_format: 'deb' },
      ...['application-key.asc', 'repomd.xml', 'repomd.xml.asc', '.rpm'].map(suffix =>
        ({ ...f.report, objects: f.report.objects.filter(item => !item.path.endsWith(suffix)) })),
    ];
    for (const report of invalid) assert.throws(() => linuxPlan(report, f.paths.public));
    await absent(f.paths.output);
  } finally { await f.close(); }
});

test('paths, hashes, duplicate coordinates and extra object fields use the Site admission rules', async () => {
  const f = await fixture();
  try {
    const first = f.report.objects[0];
    for (const item of [
      { ...first, path: 'staging/apt/arm64/../../private-file' },
      { ...first, path: first.path.replace('arm64', 'x86_64') },
      { ...first, sha256: sha('other') }, { ...first, size: 0 }, { ...first, endpoint: 'https://unselected.invalid' },
    ]) assert.throws(() => linuxPlan({ ...f.report, objects: [item, ...f.report.objects.slice(1)] }, f.paths.public));
    assert.throws(() => linuxPlan({ ...f.report, objects: [...f.report.objects, first] }, f.paths.public));
    assert.throws(() => linuxPlan({ ...f.report, input_package_sha256: sha('other unsigned DEB') }, f.paths.public));
  } finally { await f.close(); }
});

test('changed bytes, wrong length and missing artifacts leave no plan', async () => {
  for (const change of ['bytes', 'length', 'missing']) {
    const f = await fixture();
    try {
      if (change === 'missing') await rm(f.packageFile);
      else await writeFile(f.packageFile, Buffer.alloc(f.report.objects[0].size + (change === 'length' ? 1 : 0), 'x'));
      await assert.rejects(f.run(), { code: change === 'missing' ? 'ENOENT' : `input_${change === 'bytes' ? 'checksum' : 'size'}_mismatch` });
      await absent(f.paths.output);
    } finally { await f.close(); }
  }
});

test('linked or shared-writable input artifacts and nonprivate controls are refused', async () => {
  for (const change of ['symlink', 'hardlink', 'writable', 'control']) {
    const f = await fixture();
    try {
      if (change === 'symlink') {
        const target = join(f.root, 'aliased-package');
        await writeFile(target, await readFile(f.packageFile));
        await rm(f.packageFile); await symlink(target, f.packageFile);
      } else if (change === 'hardlink') await link(f.packageFile, join(f.root, 'other-link'));
      else await chmod(change === 'control' ? f.paths.repository : f.packageFile, change === 'control' ? 0o644 : 0o666);
      await assert.rejects(f.run(), { code: change === 'symlink' ? 'indirect_input_path' : 'input_custody_invalid' });
      await absent(f.paths.output);
    } finally { await f.close(); }
  }
});

test('indirect public or output directories and shared-writable parents are refused', async () => {
  const f = await fixture();
  try {
    const alias = join(f.root, 'public-alias');
    await symlink(f.paths.public, alias);
    await assert.rejects(prepareLinuxPlan({ ...f.paths, public: alias }), { code: 'public_directory_custody_invalid' });
    await assert.rejects(prepareLinuxPlan({ ...f.paths, output: join(alias, 'plan.json') }), { code: 'public_directory_custody_invalid' });
    await chmod(f.paths.public, 0o777);
    await assert.rejects(f.run(), { code: 'public_directory_custody_invalid' });
    await absent(f.paths.output);
  } finally { await f.close(); }
});

test('an existing plan is preserved and later source edits are detected on a new preparation', async () => {
  const f = await fixture();
  try {
    await f.run();
    const original = await readFile(f.paths.output, 'utf8');
    await assert.rejects(f.run(), { code: 'EEXIST' });
    assert.equal(await readFile(f.paths.output, 'utf8'), original);
    await writeFile(f.packageFile, 'later edit');
    const output = join(f.root, 'second-plan.json');
    await assert.rejects(prepareLinuxPlan({ ...f.paths, output }), { code: 'input_size_mismatch' });
    await absent(output);
    assert.equal(await readFile(f.paths.output, 'utf8'), original);
  } finally { await f.close(); }
});
