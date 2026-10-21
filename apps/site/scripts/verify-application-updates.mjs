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
import { applicationDownload, parseDownloadManifest, parseUpdateIndex } from '../src/worker/downloads.ts';
import { prepareIndex, prepareUpdateIndex } from './prepare-update-index.mjs';

process.env.WRANGLER_SEND_METRICS = 'false';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => JSON.stringify(value) + '\n';
function fixture(architecture = 'arm64', version = '1.1.0', revision = 2) {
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
  const image = { path: `/downloads/${version}/macos-26.0/${architecture}/${revision}/Branespace.dmg`,
    sha256: sha(bytes), size: bytes.length };
  const map = encode({ schemaVersion: 1, files: [image] });
  const options = { image: image.path, revision: String(revision), track: version.includes('rc') ? 'preview' : 'stable' };
  const prepared = prepareIndex(record, lock, map, options);
  return { bytes, profile, lock, record, image, map, options, prepared,
    parse: raw => parseUpdateIndex(raw, prepared.path, 'staging', parseDownloadManifest(map, 'staging')) };
}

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


test('the actual compiled Site Worker serves the prepared index before its HTML presentation gate', async () => {
  const f = fixture(), root = await mkdtemp(join(await realpath(tmpdir()), 'brane-update-worker-'));
  let proxy, worker;
  try {
    const configPath = join(root, 'wrangler.json'), state = join(root, 'state');
    const main = fileURLToPath(new URL('../src/worker/index.ts', import.meta.url));
    await writeFile(configPath, encode({ name: 'branespace-update-worker-rehearsal', main,
      compatibility_date: '2026-08-05', rules: [{ type: 'Text', globs: ['**/coming-soon.html'], fallthrough: false }],
      vars: { SITE_MODE: 'coming-soon', APPLICATION_RELEASE_CHANNEL: 'staging',
        APPLICATION_DOWNLOADS: encode({ schemaVersion: 1, files: [f.image,
          { path: f.prepared.path, sha256: f.prepared.sha256, size: f.prepared.size }] }) },
      r2_buckets: [{ binding: 'APPLICATION_RELEASES', bucket_name: 'disposable-update-releases' }] }));
    proxy = await getPlatformProxy({ configPath, envFiles: [], persist: { path: join(state, 'v3') }, remoteBindings: false });
    await proxy.env.APPLICATION_RELEASES.put(`sha256/${f.image.sha256}`, f.bytes, { sha256: f.image.sha256 });
    await proxy.env.APPLICATION_RELEASES.put(`sha256/${f.prepared.sha256}`, f.prepared.text, { sha256: f.prepared.sha256 });
    await proxy.dispose(); proxy = undefined;
    worker = await unstable_dev(main, { config: configPath, envFiles: [], persistTo: state, local: true,
      ip: '127.0.0.1', port: 0, inspectorPort: 0, logLevel: 'error',
      experimental: { forceLocal: true, disableExperimentalWarning: true, disableDevRegistry: true, watch: false } });
    const response = await worker.fetch(f.prepared.path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/json');
    assert.equal(await response.text(), f.prepared.text);
    const home = await worker.fetch('/');
    assert.equal(home.status, 200); assert.match(home.headers.get('Content-Type'), /text\/html/);
    const absent = await worker.fetch('/downloads/updates/v1/stable/windows/x86_64.json');
    assert.equal(absent.status, 404); assert.match(absent.headers.get('Content-Type'), /text\/plain/);
  } finally { await worker?.stop(); await proxy?.dispose(); await rm(root, { recursive: true, force: true }); }
});
