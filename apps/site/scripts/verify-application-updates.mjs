/** Focused advisory-index checks: inert bytes and disposable local R2 only. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { getPlatformProxy, unstable_dev } from 'wrangler';
import { applicationDownload, chocolateyPackageVersion, parseDownloadManifest, parseUpdateIndex } from '../src/worker/downloads.ts';
import { prepareIndex, prepareUpdateIndex } from './prepare-update-index.mjs';

process.env.WRANGLER_SEND_METRICS = 'false';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => JSON.stringify(value) + '\n';
function fixture(architecture = 'arm64', version = '1.1.0', revision = 2, owner = 'direct') {
  const bytes = Buffer.from('Inert image fixture, no application or signature.');
  const profile = { architecture, python: { implementation: 'cpython', version: '3.14.0' },
    operating_system: { name: 'macos', versions: { minimum: '26.0', maximum_exclusive: '27.0' } },
    service: { manager: 'launchd', scope: 'user-login' },
    browser: { name: 'safari', versions: { minimum: '26.0', maximum_exclusive: '27.0' },
      required_features: ['eventsource', 'indexeddb', 'same-origin-fetch', 'webcrypto-ecdsa-p256'] } };
  const lock = encode({ schema_id: 'branespace.release_compatibility_lock.v1', schema_version: 1, release: { version } });
  const record = encode({ schema_id: 'branespace.web_shell_compatibility.v2', schema_version: 2,
    core: { compatibility_lock_sha256: `sha256:${sha(lock)}` }, envelope: { support_profile: profile,
      operating_system: { name: 'macos', version: '26.0.1', architecture } } });
  const image = { path: `/downloads/${version}/macos-26.0/${architecture}/${revision}/` +
    (owner === 'homebrew' ? 'homebrew/Branespace.dmg' : 'Branespace.dmg'),
    sha256: sha(bytes), size: bytes.length };
  const map = encode({ schemaVersion: 1, files: [image] });
  const options = { image: image.path, revision: String(revision), track: version.includes('rc') ? 'preview' : 'stable',
    ...(owner === 'homebrew' ? { 'macos-owner': owner } : {}) };
  const prepared = prepareIndex(record, lock, map, options);
  return { bytes, profile, lock, record, image, map, options, prepared, files: [image], contents: new Map([[image.path, bytes]]),
    parse: raw => parseUpdateIndex(raw, prepared.path, 'staging', parseDownloadManifest(map, 'staging')) };
}

function windowsFixture(kind = 'client', version = '1.1.0', owner = 'direct', architecture = 'x86_64') {
  const profile = { architecture, python: { implementation: 'cpython', version: '3.14.0' },
    operating_system: { name: 'windows', kind, versions: { minimum: '10.0.22000', maximum_exclusive: '11.0' } },
    service: { manager: 'task-scheduler', scope: 'user-login' },
    browser: { name: 'edge', versions: { minimum: '140.0', maximum_exclusive: '200.0' },
      required_features: ['eventsource', 'indexeddb', 'same-origin-fetch', 'webcrypto-ecdsa-p256'] } };
  const lock = encode({ schema_id: 'branespace.release_compatibility_lock.v1', schema_version: 1, release: { version } });
  const record = encode({ schema_id: 'branespace.web_shell_compatibility.v2', schema_version: 2,
    core: { compatibility_lock_sha256: `sha256:${sha(lock)}` }, envelope: { support_profile: profile,
      operating_system: { name: 'windows', version: '10.0.26100', architecture } } });
  const archive = 'Inert archive; no executable application.', installer = 'Inert installer; no signature.';
  const manifest = encode({ schema: 'branespace.windows_download.v1', version, architecture,
    compatibility_sha256: sha(record), archive_sha256: sha(archive), archive_bytes: Buffer.byteLength(archive),
    installer_sha256: sha(installer), installer_bytes: Buffer.byteLength(installer) });
  const packageVersion = chocolateyPackageVersion(version, 2);
  const prefix = `/downloads/windows/staging/${version}/${architecture}/2/` + (owner === 'chocolatey' ? 'chocolatey/' : '');
  const contents = new Map([['payload.json', manifest], ['payload.cat', 'Inert catalog; no signature.'],
    ['BranespaceInstaller.exe', installer], ['application.zip', archive],
    owner === 'chocolatey' ? [`branespace.${packageVersion}.nupkg`, 'Inert package; no signing proof.'] : ['install.ps1', '# Inert bootstrap.']]
    .map(([name, bytes]) => [prefix + name, bytes]));
  const files = [...contents].map(([path, bytes]) => ({ path, sha256: sha(bytes), size: Buffer.byteLength(bytes) }));
  const map = encode({ schemaVersion: 1, files }), options = { revision: '2', track: version.includes('rc') ? 'preview' : 'stable', 'windows-owner': owner };
  const prepared = prepareIndex(record, lock, map, options, undefined, manifest);
  const image = files[owner === 'chocolatey' ? 4 : 0];
  return { profile, lock, record, manifest, files, map, options, prepared, contents, owner,
    image, bytes: contents.get(image.path),
    parse: raw => parseUpdateIndex(raw, prepared.path, 'staging', parseDownloadManifest(map, 'staging')) };
}


function linuxFixture(format = 'deb', architecture = 'arm64', version = '1.1.0') {
  const base = fixture(architecture, version), profile = { ...base.profile,
    operating_system: { name: 'linux', versions: { minimum: '6.12', maximum_exclusive: '7.0' },
      libc: { family: 'glibc', minimum: '2.39' } },
    service: { manager: 'systemd', scope: 'user-login', minimum: 256 },
    browser: { ...base.profile.browser, name: 'firefox' } };
  const record = encode({ schema_id: 'branespace.web_shell_compatibility.v2', schema_version: 2,
    core: { compatibility_lock_sha256: `sha256:${sha(base.lock)}` },
    envelope: { support_profile: profile, operating_system: {
      name: 'linux', version: '6.12.9-build', architecture: architecture === 'arm64' ? 'aarch64' : architecture } } });
  const owner = format === 'deb' ? 'apt' : 'dnf', prefix = `staging/${owner}/${architecture}/`;
  const bytes = `Inert ${format} package, not executable or signed.`;
  const names = new Map([[prefix + (owner === 'apt' ? 'pool/' : 'packages/') + sha(bytes) + '.' + format, bytes],
    ['staging/application-key.asc', 'Inert public key.']]);
  if (owner === 'apt') {
    names.set(prefix + 'dists/staging/InRelease', 'Inert catalog.');
    names.set(prefix + `dists/staging/main/binary-${architecture === 'arm64' ? 'arm64' : 'amd64'}/Packages`, 'Inert package index.');
  } else {
    names.set(prefix + 'repodata/repomd.xml', 'Inert catalog.');
    names.set(prefix + 'repodata/repomd.xml.asc', 'Inert detached signature.');
    const metadata = 'Inert compressed primary metadata.';
    names.set(prefix + 'repodata/' + sha(metadata) + '-primary.xml.zst', metadata);
  }
  const objects = [...names].map(([path, content]) => ({ path, sha256: sha(content),
    size: Buffer.byteLength(content), role: path.endsWith('.asc') || path.endsWith('.xml') || path.endsWith('/InRelease') ? 'catalog' : 'immutable' }));
  const native = version.replace(/(a|b|rc)([1-9][0-9]{0,3})$/, '~$1$2');
  const report = { mode: 'R&D', channel: 'staging', package: 'branespace', package_format: format,
    architecture, compatibility_sha256: sha(record), application_sha256: sha('Inert application.'),
    input_package_sha256: owner === 'apt' ? sha(bytes) : sha('Before RPM signing.'),
    package_coordinates: { name: 'branespace', release_version: version, revision: 2,
      deb_version: `${native}-2`, rpm_version: native, rpm_release: '2' },
    fingerprint: 'A'.repeat(40), archive_payload_verified: true, release_admission_executed: true,
    release_qualified: false, publication_eligible: false, uploaded: false, objects };
  const files = objects.map(({ path, sha256, size }) => ({ path: '/downloads/linux/' + path, sha256, size }));
  const map = encode({ schemaVersion: 1, files }), options = { ...base.options }; delete options.image;
  const prepared = prepareIndex(record, base.lock, map, options, undefined, encode(report));
  return { ...base, record, profile, bytes, options, report, files, map, prepared, owner,
    image: files[0], contents: new Map([...names].map(([path, content]) => ['/downloads/linux/' + path, content])),
    parse: raw => parseUpdateIndex(raw, prepared.path, 'staging', parseDownloadManifest(map, 'staging')) };
}

for (const format of ['deb', 'rpm']) for (const arch of ['arm64', 'x86_64']) for (const version of ['1.1.0', '1.1.0rc1']) {
  test(`Linux ${format}/${arch}/${version}: exact repository report binds the native offer`, () => {
    const f = linuxFixture(format, arch, version), release = JSON.parse(f.prepared.text).releases[0];
    assert.equal(release.installation_owner, f.owner);
    assert.equal(release.package_version, f.report.package_coordinates.deb_version);
    assert.equal(release.compatibility_sha256, 'sha256:' + f.report.compatibility_sha256);
    assert.equal(release.delivery.path, f.image.path);
    assert.equal(release.delivery.sha256, 'sha256:' + f.image.sha256);
    assert.deepEqual(release.support_profile, f.profile);
    assert.equal(f.parse(f.prepared.text).length, f.files.length);
    assert.equal(prepareIndex(f.record, f.lock, f.map, f.options, f.prepared.text, encode(f.report)).text, f.prepared.text);
    if (format === 'rpm') assert.notEqual(release.delivery.sha256, 'sha256:' + f.report.input_package_sha256);
    for (const file of f.files) {
      const missing = encode({ schemaVersion: 1, files: f.files.filter(item => item !== file) });
      assert.throws(() => prepareIndex(f.record, f.lock, missing, f.options, undefined, encode(f.report)));
      assert.throws(() => parseUpdateIndex(f.prepared.text, f.prepared.path, 'staging', parseDownloadManifest(missing, 'staging')));
    }
  });
}

test('Linux report, native labels, platform requirements and immutable offer cannot disagree', () => {
  const f = linuxFixture('deb', 'arm64', '1.1.0rc1');
  for (const edit of [
    value => { value.compatibility_sha256 = 'a'.repeat(64); },
    value => { delete value.compatibility_sha256; },
    value => { value.package = 'branespace-rd'; },
    value => { value.package_coordinates.revision = 3; },
    value => { value.architecture = 'x86_64'; },
    value => { value.archive_payload_verified = false; },
  ]) {
    const report = structuredClone(f.report); edit(report);
    assert.throws(() => prepareIndex(f.record, f.lock, f.map, f.options, undefined, encode(report)));
  }
  for (const edit of [
    entry => { entry.package_version = '1.1.0rc1-2'; },
    entry => { entry.package_version = null; },
    entry => { entry.installation_owner = 'direct'; },
    entry => { entry.installation_owner = 'dnf'; },
    entry => { entry.installation_owner = ['apt']; },
    entry => { entry.support_profile.operating_system.libc.family = 'unknown'; },
    entry => { entry.support_profile.operating_system.libc.family = ['glibc']; },
    entry => { delete entry.support_profile.operating_system.libc; },
    entry => { entry.support_profile.service.minimum = true; },
    entry => { entry.support_profile.service.minimum = 0; },
    entry => { entry.support_profile.service.manager = 'launchd'; },
    entry => { entry.delivery.path = entry.delivery.path.replace('/staging/', '/production/'); },
  ]) {
    const value = JSON.parse(f.prepared.text); edit(value.releases[0]);
    assert.throws(() => f.parse(encode(value)));
  }
  const changed = JSON.parse(f.record); changed.envelope.support_profile.python.version = '3.14.1';
  const record = encode(changed), report = { ...f.report, compatibility_sha256: sha(record) };
  assert.throws(() => prepareIndex(record, f.lock, f.map, f.options, f.prepared.text, encode(report)), { code: 'immutable_offer_changed' });
});

test('APT and DNF may offer the same version without changing each other or producing duplicate owners', () => {
  const apt = linuxFixture('deb'), dnf = linuxFixture('rpm');
  const files = [...new Map([...apt.files, ...dnf.files].map(file => [file.path, file])).values()];
  const map = encode({ schemaVersion: 1, files });
  const combined = prepareIndex(dnf.record, dnf.lock, map, dnf.options, apt.prepared.text, encode(dnf.report));
  const entries = JSON.parse(combined.text).releases;
  assert.deepEqual(entries.map(entry => entry.installation_owner), ['apt', 'dnf']);
  assert.equal(prepareIndex(apt.record, apt.lock, map, apt.options, combined.text, encode(apt.report)).text, combined.text);
  const duplicate = JSON.parse(combined.text); duplicate.releases.push(entries[0]);
  assert.throws(() => parseUpdateIndex(encode(duplicate), combined.path, 'staging', parseDownloadManifest(map, 'staging')));
});

test('the generic Linux advisory cannot select a single distribution-specific package', () => {
  const f = linuxFixture('deb');
  const scoped = raw => raw.replaceAll('staging', 'production').replaceAll('apt/arm64/', 'apt/ubuntu/24.04/arm64/');
  const map = parseDownloadManifest(scoped(f.map), 'production');
  assert.throws(() => parseUpdateIndex(scoped(f.prepared.text), f.prepared.path, 'production', map),
    /Wrong Linux package coordinate/);
});

for (const format of ['deb', 'rpm']) test(`Linux ${format} actual index CLI uses a private repository report and new workspace`, async () => {
  const f = linuxFixture(format), root = await mkdtemp(join(await realpath(tmpdir()), 'brane-linux-index-'));
  try {
    const options = { ...f.options, workspace: join(root, 'prepared'), compatibility: join(root, 'compatibility.json'),
      lock: join(root, 'lock.json'), map: join(root, 'map.json'), 'linux-repository': join(root, 'repository.json') };
    for (const [name, bytes] of [['compatibility', f.record], ['lock', f.lock], ['map', f.map], ['linux-repository', encode(f.report)]]) {
      await writeFile(options[name], bytes, { mode: 0o600 });
    }
    const result = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('./prepare-update-index.mjs', import.meta.url)),
      ...Object.entries(options).flatMap(([key, value]) => [`--${key}`, value])], {
      encoding: 'utf8', timeout: 5000, env: { PATH: dirname(process.execPath) },
    }));
    assert.equal(result.uploaded, false); assert.equal(result.signatureVerified, false); assert.equal(result.qualified, false);
    assert.equal(await readFile(join(options.workspace, 'index.json'), 'utf8'), f.prepared.text);
    await assert.rejects(prepareUpdateIndex(options), { code: 'EEXIST' });
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const owner of ['direct', 'chocolatey']) for (const kind of ['client', 'server']) for (const version of ['1.1.0', '1.1.0rc1']) {
  test(`Windows ${owner}/${kind}/${version}: exact manifest, compatibility and complete payload are required`, () => {
    const f = windowsFixture(kind, version, owner), offered = JSON.parse(f.prepared.text).releases[0];
    assert.equal(offered.delivery.path, f.image.path);
    assert.equal(offered.delivery.sha256, `sha256:${sha(f.bytes)}`);
    assert.equal(offered.installation_owner, owner);
    assert.equal(offered.package_version, owner === 'chocolatey' ? chocolateyPackageVersion(version, 2) : null);
    assert.equal(offered.compatibility_sha256, `sha256:${sha(f.record)}`);
    assert.deepEqual(offered.support_profile, f.profile);
    assert.equal(f.parse(f.prepared.text).length, 5);
    assert.equal(prepareIndex(f.record, f.lock, f.map, f.options, f.prepared.text, f.manifest).text, f.prepared.text);
    const profileChange = JSON.parse(f.prepared.text);
    profileChange.releases[0].support_profile.operating_system.kind = 'all';
    assert.throws(() => f.parse(encode(profileChange)));
    assert.throws(() => f.parse(f.prepared.text.replace('"architecture":"x86_64"', '"architecture":"arm64"')));
  });
}

test('Windows Arm64 and x64 direct advisories reject each other’s published payloads', () => {
  const arm = windowsFixture('client', '1.1.0', 'direct', 'arm64');
  const x64 = windowsFixture();
  const mapped = parseDownloadManifest(encode({ schemaVersion: 1, files: [...arm.files, ...x64.files] }), 'staging');
  for (const [actual, other] of [[arm, x64], [x64, arm]]) {
    assert.equal(parseUpdateIndex(actual.prepared.text, actual.prepared.path, 'staging', mapped).length, 5);
    const swapped = JSON.parse(actual.prepared.text);
    swapped.releases[0].delivery = JSON.parse(other.prepared.text).releases[0].delivery;
    assert.throws(() => parseUpdateIndex(encode(swapped), actual.prepared.path, 'staging', mapped),
      /Wrong Windows payload coordinate/);
  }
});

test('Windows preparation refuses a mismatched manifest, map or owner policy in the advisory', () => {
  const f = windowsFixture();
  for (const edit of [
    value => { value.version = '1.2.0'; }, value => { value.compatibility_sha256 = 'a'.repeat(64); },
    value => { value.archive_sha256 = 'b'.repeat(64); }, value => { value.installer_bytes += 1; },
  ]) {
    const manifest = JSON.parse(f.manifest); edit(manifest);
    assert.throws(() => prepareIndex(f.record, f.lock, f.map, f.options, undefined, encode(manifest)));
  }
  // Re-map the changed manifest itself, so the archive/installer comparisons are reached.
  for (const key of ['archive_sha256', 'installer_sha256']) {
    const manifest = JSON.parse(f.manifest); manifest[key] = 'e'.repeat(64);
    const text = encode(manifest), changedMap = JSON.parse(f.map);
    changedMap.files[0] = { ...f.image, sha256: sha(text), size: Buffer.byteLength(text) };
    assert.throws(() => prepareIndex(f.record, f.lock, encode(changedMap), f.options, undefined, text),
      { code: 'windows_manifest_payload_differs' });
  }
  for (const file of f.files) {
    const missing = encode({ schemaVersion: 1, files: f.files.filter(item => item !== file) });
    assert.throws(() => prepareIndex(f.record, f.lock, missing, f.options, undefined, f.manifest));
  }
  for (const edit of [
    value => { value.releases[0].signer_sha256 = ['e'.repeat(64)]; },
    value => { value.releases[0].delivery.path = f.files[3].path; },
    value => { value.releases[0].delivery.path = f.image.path.replace('/staging/', '/production/'); },
    value => { value.releases[0].installation_owner = 'chocolatey'; },
    value => { value.releases[0].revision = 3; },
  ]) {
    const value = JSON.parse(f.prepared.text); edit(value);
    assert.throws(() => f.parse(encode(value)));
  }
});

for (const owner of ['direct', 'chocolatey']) test(`the Windows ${owner} index CLI reads the exact manifest and writes only a fresh private plan`, async () => {
  const f = windowsFixture('client', '1.1.0', owner), root = await mkdtemp(join(await realpath(tmpdir()), 'brane-windows-index-'));
  try {
    const options = { ...f.options, workspace: join(root, 'prepared'),
      compatibility: join(root, 'compatibility.json'), lock: join(root, 'lock.json'),
      map: join(root, 'map.json'), 'windows-manifest': join(root, 'payload.json') };
    for (const [name, content] of [['compatibility', f.record], ['lock', f.lock], ['map', f.map], ['windows-manifest', f.manifest]]) {
      await writeFile(options[name], content, { mode: 0o600 });
    }
    const result = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('./prepare-update-index.mjs', import.meta.url)),
      ...Object.entries(options).flatMap(([key, value]) => [`--${key}`, value])], {
      encoding: 'utf8', timeout: 5000, env: { PATH: dirname(process.execPath) },
    }));
    assert.equal(result.uploaded, false); assert.equal(result.signatureVerified, false); assert.equal(result.qualified, false);
    assert.equal(await readFile(join(options.workspace, 'index.json'), 'utf8'), f.prepared.text);
    await assert.rejects(prepareUpdateIndex(options), { code: 'EEXIST' });
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const arch of ['arm64', 'x86_64']) for (const version of ['1.1.0', '1.1.0rc1']) {
  test(`${arch}/${version}: producer derives exact version, profile, digest and mapped image`, () => {
    const f = fixture(arch, version);
    const value = JSON.parse(f.prepared.text), release = value.releases[0];
    assert.equal(release.version, version); assert.equal(release.revision, 2);
    assert.equal(release.compatibility_sha256, `sha256:${sha(f.record)}`);
    assert.deepEqual(release.support_profile, f.profile);
    assert.equal(release.delivery.path.split('/')[3], 'macos-26.0');
    assert.equal(JSON.parse(f.record).envelope.operating_system.version, '26.0.1');
    assert.deepEqual(f.parse(f.prepared.text).map(({ path, sha256, size }) => ({ path, sha256, size })), [f.image]);
    assert.equal(prepareIndex(f.record, f.lock, f.map, f.options, f.prepared.text).text, f.prepared.text);
    const changed = JSON.parse(f.record); changed.envelope.support_profile.python.version = '3.14.1';
    assert.throws(() => prepareIndex(encode(changed), f.lock, f.map, f.options, f.prepared.text), { code: 'immutable_offer_changed' });
  });
}

test('the actual preparation CLI requires no home, credential, upload or existing workspace', async () => {
  const f = fixture(), root = await mkdtemp(join(await realpath(tmpdir()), 'brane-update-plan-'));
  try {
    const options = { ...f.options, workspace: join(root, 'prepared'),
      compatibility: join(root, 'compatibility.json'), lock: join(root, 'lock.json'), map: join(root, 'map.json') };
    for (const [name, content] of [['compatibility', f.record], ['lock', f.lock], ['map', f.map]]) {
      await writeFile(options[name], content, { mode: 0o600 });
    }
    const home = join(root, 'empty-home'); await mkdir(home, { mode: 0o700 });
    const result = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('./prepare-update-index.mjs', import.meta.url)),
      ...Object.entries(options).flatMap(([key, value]) => [`--${key}`, value])], {
      encoding: 'utf8', timeout: 5000, env: { HOME: home, PATH: dirname(process.execPath) },
    }));
    assert.equal(result.uploaded, false); assert.equal(result.signatureVerified, false); assert.equal(result.qualified, false);
    assert.equal(await readFile(join(options.workspace, 'index.json'), 'utf8'), f.prepared.text);
    assert.equal((await stat(join(options.workspace, 'index.json'))).mode & 0o777, 0o600);
    assert.deepEqual(JSON.parse(await readFile(join(options.workspace, 'plan.json'), 'utf8')).files,
      [{ file: join(options.workspace, 'index.json'), path: f.prepared.path, sha256: f.prepared.sha256, size: f.prepared.size }]);
    await assert.rejects(prepareUpdateIndex(options), { code: 'EEXIST' });
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('record, lock, track, architecture, image and exact revision cannot disagree', () => {
  const f = fixture();
  for (const change of [
    [f.record, f.lock + ' ', f.map, f.options],
    [f.record, f.lock, f.map, { ...f.options, revision: '02' }],
    [f.record, f.lock, f.map, { ...f.options, revision: '3' }],
    [f.record, f.lock, f.map, { ...f.options, track: 'latest' }],
    [f.record, f.lock, f.map, { ...f.options, image: f.image.path.replace('Branespace.dmg', 'install.sh') }],
    [f.record.replace('web_shell_compatibility.v2', 'web_shell_compatibility.v1'), f.lock, f.map, f.options],
  ]) assert.throws(() => prepareIndex(...change));
  const preview = fixture('arm64', '1.1.0rc1');
  assert.throws(() => prepareIndex(preview.record, preview.lock, preview.map, { ...preview.options, track: 'stable' }));
});

test('malformed, ambiguous, unsupported-owner and unmapped offers are rejected', () => {
  const f = fixture(), original = JSON.parse(f.prepared.text);
  const mutations = [
    value => { value.channel = 'production'; }, value => { value.architecture = 'x86_64'; },
    value => { value.unknown = 'command'; }, value => { value.releases.push(value.releases[0]); },
    value => { value.releases = Array(65).fill(value.releases[0]); },
    value => { value.releases[0].installation_owner = 'homebrew'; },
    value => { value.releases[0].package_version = '1.1.0'; },
    value => { value.releases[0].revision = true; }, value => { value.releases[0].revision = 0; },
    value => { value.releases[0].delivery.path = 'https://example.invalid/app.dmg'; },
    value => { value.releases[0].delivery.path = value.releases[0].delivery.path.replace('/2/', '/3/'); },
    value => { value.releases[0].delivery.path = value.releases[0].delivery.path.replace('/macos-26.0/', '/macos-26.0.1/'); },
    value => { value.releases[0].delivery.bytes += 1; },
    value => { value.releases[0].delivery.sha256 = 'sha256:' + 'a'.repeat(64); },
    value => { value.releases[0].support_profile.operating_system.versions.maximum_exclusive = '26.0'; },
    value => { value.releases[0].support_profile.operating_system.versions.minimum = '26.1'; },
    value => { value.releases[0].support_profile.service.manager = 'systemd'; },
    value => { value.releases[0].support_profile.python.version = '3.13.1'; },
    value => { value.releases[0].support_profile.browser.required_features = []; },
  ];
  for (const mutate of mutations) { const value = structuredClone(original); mutate(value); assert.throws(() => f.parse(encode(value))); }
  for (const text of ['{bad', JSON.stringify(original, null, 2), f.prepared.text + ' ',
    f.prepared.text.replace('"channel":"staging"', '"channel":"production","channel":"staging"')]) assert.throws(() => f.parse(text));
  assert.throws(() => parseUpdateIndex(f.prepared.text, f.prepared.path, 'staging', new Map()));
  assert.throws(() => parseDownloadManifest(encode({ schemaVersion: 1,
    files: [{ path: f.prepared.path, sha256: f.prepared.sha256, size: 65537 }] }), 'staging'));
});

test('real local R2: GET/HEAD validate image availability, no stale cache and no image buffering', async () => {
  const f = fixture(), root = await mkdtemp(join(await realpath(tmpdir()), 'brane-update-r2-'));
  let proxy;
  try {
    const configPath = join(root, 'wrangler.json');
    await writeFile(configPath, encode({ name: 'branespace-update-local-rehearsal', compatibility_date: '2026-08-05',
      r2_buckets: [{ binding: 'APPLICATION_RELEASES', bucket_name: 'disposable-update-releases' }] }));
    proxy = await getPlatformProxy({ configPath, envFiles: [], persist: false, remoteBindings: false });
    const bucket = proxy.env.APPLICATION_RELEASES, index = f.prepared;
    await bucket.put(`sha256/${f.image.sha256}`, f.bytes, { sha256: f.image.sha256 });
    await bucket.put(`sha256/${index.sha256}`, index.text, { sha256: index.sha256 });
    const calls = [];
    const env = { APPLICATION_RELEASE_CHANNEL: 'staging',
      APPLICATION_DOWNLOADS: encode({ schemaVersion: 1, files: [f.image, { path: index.path, sha256: index.sha256, size: index.size }] }),
      APPLICATION_RELEASES: {
        get(key) { calls.push(['get', key]); return bucket.get(key); },
        head(key) { calls.push(['head', key]); return bucket.head(key); },
      } };
    const request = (method = 'GET', path = index.path) => new Request(`https://fixture.invalid${path}`, { method });
    for (const method of ['GET', 'HEAD']) {
      calls.length = 0;
      const response = await applicationDownload(request(method), env);
      assert.equal(response.status, 200); assert.equal(response.headers.get('Content-Type'), 'application/json');
      assert.equal(response.headers.get('Cache-Control'), 'no-store, no-transform');
      assert.equal(await response.text(), method === 'GET' ? index.text : '');
      assert.deepEqual(calls, [['get', `sha256/${index.sha256}`], ['head', `sha256/${f.image.sha256}`]]);
    }
    assert.equal((await applicationDownload(request('POST'), env)).status, 405);
    assert.equal((await applicationDownload(request('GET', index.path + '?token=unused'), env)).status, 404);
    assert.equal((await applicationDownload(request(), { ...env, APPLICATION_RELEASE_CHANNEL: 'production' })).status, 503);
    await bucket.delete(`sha256/${f.image.sha256}`);
    for (const method of ['GET', 'HEAD']) assert.equal((await applicationDownload(request(method), env)).status, 503);
    await bucket.put(`sha256/${f.image.sha256}`, 'different', { sha256: sha('different') });
    assert.equal((await applicationDownload(request(), env)).status, 503);
    await bucket.delete(`sha256/${index.sha256}`);
    assert.equal((await applicationDownload(request(), env)).status, 503);
  } finally { await proxy?.dispose(); await rm(root, { recursive: true, force: true }); }
});

test('advisory checks settle each batch before continuing or reporting a failure', async () => {
  const { files, prepared: { path, sha256, size, text } } = windowsFixture();
  const map = encode({ schemaVersion: 1, files: [...files, { path, sha256, size }] });
  const metadata = row => ({ size: row.size, checksums: { sha256: Uint8Array.from(Buffer.from(row.sha256, 'hex')).buffer } });
  for (const fail of [false, true]) {
    const calls = [];
    let pending = 0, peak = 0;
    const env = { APPLICATION_DOWNLOADS: map, APPLICATION_RELEASE_CHANNEL: 'staging', APPLICATION_RELEASES: {
      async get() { return { ...metadata({ size, sha256 }), body: new Response(text).body }; },
      async head(key) {
        calls.push(key);
        if (fail && calls.length === 2) throw Error('Read failed');
        peak = Math.max(peak, ++pending);
        await new Promise(resolve => setImmediate(resolve));
        pending--;
        return metadata(files.find(file => key === 'sha256/' + file.sha256));
      },
    } };
    const response = await applicationDownload(new Request('https://fixture.invalid' + path), env);
    assert.equal(response.status, fail ? 503 : 200);
    assert.equal(pending, 0);
    assert.equal(peak, fail ? 3 : 4);
    assert.deepEqual(calls, files.slice(0, fail ? 4 : 5).map(file => 'sha256/' + file.sha256));
  }
});

test('bounded reads reject forged size/checksum, oversized, truncated and invalid UTF-8 indexes', async () => {
  const f = fixture(), index = f.prepared;
  for (const bytes of [Buffer.from(index.text + 'x'), Buffer.from(index.text.slice(0, -1)),
    Buffer.alloc(index.size, 'x'), Buffer.concat([Buffer.from([0xff]), Buffer.alloc(index.size - 1, 'x')])]) {
    let imageRead = false;
    const env = { APPLICATION_RELEASE_CHANNEL: 'staging', APPLICATION_DOWNLOADS: encode({ schemaVersion: 1,
      files: [f.image, { path: index.path, sha256: index.sha256, size: index.size }] }), APPLICATION_RELEASES: {
        async get() { return { size: index.size, checksums: { sha256: Uint8Array.from(Buffer.from(index.sha256, 'hex')).buffer },
          body: new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } }) }; },
        async head() { imageRead = true; throw new Error('Unexpected image request.'); },
      } };
    const response = await applicationDownload(new Request(`https://fixture.invalid${index.path}`), env);
    assert.equal(response.status, 503); assert.equal(imageRead, false);
    assert.equal(await response.text(), 'This download is temporarily unavailable.\n');
  }
});


// Wire-level fixtures use inert package bytes. Native provenance is exercised by the production publisher tests.
function scopedWorkerFixture(format, distribution, architecture = 'arm64') {
  const f = linuxFixture(format, architecture);
  const relocate = path => path.replaceAll('staging', 'production').replace('/' + f.owner + '/' + architecture + '/',
    '/' + f.owner + '/' + distribution + '/' + architecture + '/');
  if (f.owner === 'dnf') {
    const helper = 'inert signed companion route fixture';
    const path = '/downloads/linux/staging/dnf/' + architecture + '/packages/' + sha(helper) + '.rpm';
    f.files.push({ path, sha256:sha(helper), size:Buffer.byteLength(helper) });
    f.contents.set(path,helper);
  }
  const doc = JSON.parse(f.prepared.text);
  doc.channel = 'production';
  doc.linux_distribution = distribution;
  doc.releases[0].delivery.path = relocate(doc.releases[0].delivery.path);
  const text = encode(doc), path = '/downloads/updates/v1/stable/linux/' + f.owner + '/' + distribution + '/' + architecture + '.json';
  return { ...f, channel: 'production', distribution,
    files: f.files.map(row => ({ ...row, path: relocate(row.path) })),
    contents: new Map([...f.contents].map(([path, bytes]) => [relocate(path), bytes])),
    prepared: { path, text, sha256: sha(text), size: Buffer.byteLength(text) } };
}

test('RHEL 10.3 refuses undeclared package, repository and advisory coordinates before payload access', async () => {
  const f = scopedWorkerFixture('rpm', 'rhel/10.3', 'x86_64');
  const files = [...f.files, { path: f.prepared.path, sha256: f.prepared.sha256, size: f.prepared.size }];
  const raw = encode({ schemaVersion: 1, files });
  const calls = [];
  const env = { APPLICATION_DOWNLOADS: raw, APPLICATION_RELEASE_CHANNEL: 'production',
    APPLICATION_RELEASES: { get(key) { calls.push(key); }, head(key) { calls.push(key); } } };
  for (const file of files.filter(item => item.path.includes('/rhel/10.3/'))) {
    for (const [part, other] of [['x86_64', 'arm64'], ['10.3', '10.4'], ['10.3', '10'], ['rhel', 'rocky']]) {
      const path = file.path.replace(part, other);
      assert.throws(() => parseDownloadManifest(encode({ schemaVersion: 1, files: [{ ...file, path }] }), 'production'));
      for (const method of ['GET', 'HEAD']) {
        assert.equal((await applicationDownload(new Request('https://fixture.invalid' + path, { method }), env)).status, 404);
      }
    }
    assert.throws(() => parseDownloadManifest(encode({ schemaVersion: 1, files: [{ ...file,
      path: file.path.replace('/production/', '/staging/') }] }), 'staging'));
  }
  assert.deepEqual(calls, []);
});

for (const f of [fixture(), fixture('arm64', '1.1.0', 2, 'homebrew'), windowsFixture(), windowsFixture('client', '1.1.0', 'chocolatey'), linuxFixture('deb'), linuxFixture('rpm'),
  scopedWorkerFixture('deb', 'ubuntu/24.04'), scopedWorkerFixture('rpm', 'centos/10'),
  scopedWorkerFixture('rpm', 'rhel/10.3', 'x86_64')]) test(`${f.distribution ?? JSON.parse(f.prepared.text).platform}: the compiled Site Worker serves the prepared index before its HTML gate`, async () => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'brane-update-worker-'));
  let proxy, worker;
  try {
    const configPath = join(root, 'wrangler.json'), state = join(root, 'state');
    const main = fileURLToPath(new URL('../src/worker/index.ts', import.meta.url));
    await writeFile(configPath, encode({ name: 'branespace-update-worker-rehearsal', main,
      compatibility_date: '2026-08-05', rules: [{ type: 'Text', globs: ['**/coming-soon.html'], fallthrough: false }],
      vars: { SITE_MODE: 'coming-soon', APPLICATION_RELEASE_CHANNEL: f.channel ?? 'staging',
        APPLICATION_DOWNLOADS: encode({ schemaVersion: 1, files: [...f.files,
          { path: f.prepared.path, sha256: f.prepared.sha256, size: f.prepared.size }] }) },
      r2_buckets: [{ binding: 'APPLICATION_RELEASES', bucket_name: 'disposable-update-releases' }] }));
    proxy = await getPlatformProxy({ configPath, envFiles: [], persist: { path: join(state, 'v3') }, remoteBindings: false });
    for (const file of f.files) {
      await proxy.env.APPLICATION_RELEASES.put(`sha256/${file.sha256}`, f.contents.get(file.path), { sha256: file.sha256 });
    }
    await proxy.env.APPLICATION_RELEASES.put(`sha256/${f.prepared.sha256}`, f.prepared.text, { sha256: f.prepared.sha256 });
    await proxy.dispose(); proxy = undefined;
    worker = await unstable_dev(main, { config: configPath, envFiles: [], persistTo: state, local: true,
      ip: '127.0.0.1', port: 0, inspectorPort: 0, logLevel: 'error',
      experimental: { forceLocal: true, disableExperimentalWarning: true, disableDevRegistry: true, watch: false } });
    const response = await worker.fetch(f.prepared.path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/json');
    assert.equal(await response.text(), f.prepared.text);
    const head = await worker.fetch(f.prepared.path, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('etag'), response.headers.get('etag'));
    assert.equal(await head.text(), '');
    if (f.channel === 'production') {
      const sibling = await worker.fetch(f.prepared.path.replace(f.distribution, f.owner === 'apt' ? 'ubuntu/26.04' : 'rhel/10'));
      assert.equal(sibling.status, 404);
    }
    if (f.distribution === 'rhel/10.3') {
      for (const file of f.files) {
        const reply = await worker.fetch(file.path);
        assert.equal(reply.status, 200);
        assert.equal(sha(Buffer.from(await reply.arrayBuffer())), file.sha256);
      }
      for (const path of [f.prepared.path, ...f.files.filter(file => file.path.includes('/rhel/10.3/')).map(file => file.path)]) {
        for (const altered of [path.replace('x86_64', 'arm64'), path.replace('10.3', '10.4')]) {
          assert.equal((await worker.fetch(altered)).status, 404);
        }
      }
    }
    const home = await worker.fetch('/');
    assert.equal(home.status, 200); assert.match(home.headers.get('Content-Type'), /text\/html/);
    const absent = await worker.fetch('/downloads/updates/v1/stable/linux/unknown.json');
    assert.equal(absent.status, 404); assert.match(absent.headers.get('Content-Type'), /text\/plain/);
  } finally { await worker?.stop(); await proxy?.dispose(); await rm(root, { recursive: true, force: true }); }
});

for (const f of [windowsFixture(), windowsFixture('client', '1.1.0', 'chocolatey'), linuxFixture('deb'), linuxFixture('rpm')]) test(
  `${f.owner ?? 'windows'} local R2 refuses GET and HEAD when a required payload or repository file is missing or changed`, async () => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'brane-native-index-r2-'));
  let proxy;
  try {
    const configPath = join(root, 'wrangler.json');
    await writeFile(configPath, encode({ name: 'branespace-windows-update-local', compatibility_date: '2026-08-05',
      r2_buckets: [{ binding: 'APPLICATION_RELEASES', bucket_name: 'disposable-windows-releases' }] }));
    proxy = await getPlatformProxy({ configPath, envFiles: [], persist: false, remoteBindings: false });
    const bucket = proxy.env.APPLICATION_RELEASES, index = f.prepared;
    for (const file of f.files) await bucket.put(`sha256/${file.sha256}`, f.contents.get(file.path), { sha256: file.sha256 });
    await bucket.put(`sha256/${index.sha256}`, index.text, { sha256: index.sha256 });
    const calls = [];
    const env = { APPLICATION_RELEASE_CHANNEL: 'staging',
      APPLICATION_DOWNLOADS: encode({ schemaVersion: 1, files: [...f.files, { path: index.path, sha256: index.sha256, size: index.size }] }),
      APPLICATION_RELEASES: {
        get(key) { calls.push(key); return bucket.get(key); }, head(key) { return bucket.head(key); },
      } };
    const request = method => new Request(`https://fixture.invalid${index.path}`, { method });
    for (const method of ['GET', 'HEAD']) {
      calls.length = 0;
      assert.equal((await applicationDownload(request(method), env)).status, 200);
      // Payloads stay streamed on their own routes; checking the index reads only their metadata.
      assert.deepEqual(calls, [`sha256/${index.sha256}`]);
    }
    for (const file of f.files) {
      for (const method of ['GET', 'HEAD']) {
        const response = await applicationDownload(new Request(`https://fixture.invalid${file.path}`, { method }), env);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('Content-Length'), String(file.size));
        assert.equal(await response.text(), method === 'GET' ? f.contents.get(file.path) : '');
      }
      const key = `sha256/${file.sha256}`;
      await bucket.delete(key);
      for (const method of ['GET', 'HEAD']) assert.equal((await applicationDownload(request(method), env)).status, 503);
      await bucket.put(key, 'changed', { sha256: sha('changed') });
      assert.equal((await applicationDownload(request('GET'), env)).status, 503);
      await bucket.put(key, f.contents.get(file.path), { sha256: file.sha256 });
      assert.equal((await applicationDownload(request('GET'), env)).status, 200);
    }
  } finally { await proxy?.dispose(); await rm(root, { recursive: true, force: true }); }
});


test('Chocolatey version spelling matches native ordering boundaries', () => {
  for (const [version, revision, expected] of [
    ['0.1.0a1', 1, '0.1.0-alpha0001r0001'], ['0.1.0b1', 2, '0.1.0-beta0001r0002'],
    ['0.1.0rc9', 9999, '0.1.0-rc0009r9999'], ['0.1.0rc10', 1, '0.1.0-rc0010r0001'],
    ['0.1.0', 2, '0.1.0.2'], ['9999.9999.9999', 9999, '9999.9999.9999.9999'],
  ]) assert.equal(chocolateyPackageVersion(version, revision), expected);
  for (const version of ['01.0.0', '1.0.0rc01', '1.0.0rc0', '1.0.0.1', '1.0.0+build']) {
    assert.throws(() => chocolateyPackageVersion(version, 1));
  }
  for (const revision of [0, 10000, true, '1', 1.5]) assert.throws(() => chocolateyPackageVersion('1.0.0', revision));
});

test('Windows direct and Chocolatey offers coexist with distinct immutable payloads', () => {
  const direct = windowsFixture(), choco = windowsFixture('client', '1.1.0', 'chocolatey');
  const map = encode({ schemaVersion: 1, files: [...direct.files, ...choco.files] });
  const combined = prepareIndex(choco.record, choco.lock, map, choco.options, direct.prepared.text, choco.manifest);
  assert.deepEqual(JSON.parse(combined.text).releases.map(entry => entry.installation_owner), ['direct', 'chocolatey']);
  assert.equal(prepareIndex(direct.record, direct.lock, map, direct.options, combined.text, direct.manifest).text, combined.text);
  const duplicate = JSON.parse(combined.text); duplicate.releases.push(duplicate.releases[1]);
  assert.throws(() => parseUpdateIndex(encode(duplicate), combined.path, 'staging', parseDownloadManifest(map, 'staging')));
  const altered = JSON.parse(map); altered.files.at(-1).sha256 = 'd'.repeat(64);
  assert.throws(() => prepareIndex(choco.record, choco.lock, encode(altered), choco.options, combined.text, choco.manifest));
});

test('Chocolatey offers require their exact package, owner, revision and complete adjacent payload', () => {
  const f = windowsFixture('server', '1.1.0rc1', 'chocolatey');
  for (const file of f.files) {
    const map = encode({ schemaVersion: 1, files: f.files.filter(item => item !== file) });
    assert.throws(() => prepareIndex(f.record, f.lock, map, f.options, undefined, f.manifest));
  }
  for (const edit of [
    entry => { entry.installation_owner = 'direct'; }, entry => { entry.package_version = null; },
    entry => { entry.package_version = '1.1.0-rc1r2'; }, entry => { entry.revision = 3; },
    entry => { entry.delivery.path = f.files[0].path; }, entry => { entry.delivery.bytes++; },
    entry => { entry.delivery.sha256 = 'sha256:' + 'a'.repeat(64); },
  ]) {
    const value = JSON.parse(f.prepared.text); edit(value.releases[0]);
    assert.throws(() => f.parse(encode(value)));
  }
  for (const suffix of ['install.ps1', 'branespace.1.1.0-rc0001r0003.nupkg',
    'branespace.1.1.0-rc1r2.nupkg', 'foreign.1.1.0-rc0001r0002.nupkg']) {
    const file = { ...f.image, path: f.image.path.replace(/[^/]+$/, suffix) };
    assert.throws(() => parseDownloadManifest(encode({ schemaVersion: 1, files: [file] }), 'staging'));
  }
  assert.throws(() => parseDownloadManifest(encode({ schemaVersion: 1,
    files: [{ ...f.image, size: 16 * 1024 ** 2 + 1 }] }), 'staging'));
  assert.throws(() => parseDownloadManifest(f.map, 'production'));
  const mac = fixture();
  assert.throws(() => prepareIndex(mac.record, mac.lock, mac.map,
    { ...mac.options, 'windows-owner': 'chocolatey' }), { code: 'invalid_windows_installation_owner' });
});
