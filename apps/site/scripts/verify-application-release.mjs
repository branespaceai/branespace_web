/** Real SDK + Worker handler; synthetic bytes, no Cloudflare or application release. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { access, mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { S3Client } from '@aws-sdk/client-s3';
import { applicationDownload, MAX_DOWNLOAD_MANIFEST_BYTES, MAX_DOWNLOAD_PATHS } from '../src/worker/downloads.ts';
import { inspectReceipt, STAGING_BUCKET } from './stage-application-object.mjs';
import { productionPublicationPlan, publicationPlan, stageRelease, verifyStoredDownloads } from './stage-application-release.mjs';
import { prepareIndex } from './prepare-update-index.mjs';
import { prepareWindowsPlan } from './prepare-windows-release.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const empty = () => ({ schemaVersion: 1, files: [] });
const missing = path => assert.rejects(access(path), { code: 'ENOENT' });

async function fixture() {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'brane-publication-test-'));
  const state = { requests: [], objects: new Map(), dropNext: false };
  const server = createServer(async (request, response) => {
    const key = request.url.split('?')[0].slice(`/${STAGING_BUCKET}/`.length);
    assert.match(request.url, new RegExp(`^/${STAGING_BUCKET}/sha256/[a-f0-9]{64}(?:\\?|$)`));
    assert.match(request.headers.authorization, /^AWS4-HMAC-SHA256 /);
    state.requests.push([request.method, key]);
    if (request.method === 'HEAD') {
      const bytes = state.objects.get(key);
      if (!bytes) { response.writeHead(404).end(); return; }
      response.writeHead(200, { 'Content-Length': bytes.length,
        'x-amz-checksum-sha256': Buffer.from(sha(bytes), 'hex').toString('base64') }).end();
      return;
    }
    if (request.method === 'GET') {
      const bytes = state.objects.get(key);
      if (!bytes) { response.writeHead(404).end(); return; }
      response.writeHead(200, { 'Content-Length': bytes.length,
        'x-amz-checksum-sha256': Buffer.from(sha(bytes), 'hex').toString('base64') }).end(bytes);
      return;
    }
    assert.equal(request.method, 'PUT');
    assert.equal(request.headers['if-none-match'], '*');
    assert.equal(state.objects.has(key), false);
    const parts = [];
    for await (const part of request) parts.push(part);
    const bytes = Buffer.concat(parts);
    assert.equal(String(bytes.length), request.headers['content-length']);
    assert.equal(key, `sha256/${sha(bytes)}`);
    assert.equal(request.headers['x-amz-checksum-sha256'], Buffer.from(sha(bytes), 'hex').toString('base64'));
    state.objects.set(key, bytes);
    if (state.dropNext) { state.dropNext = false; request.socket.destroy(); return; }
    response.writeHead(200, { 'x-amz-checksum-sha256': request.headers['x-amz-checksum-sha256'] }).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const client = new S3Client({ endpoint: `http://127.0.0.1:${server.address().port}`, region: 'auto',
    forcePathStyle: true, credentials: { accessKeyId: 'fixture-access', secretAccessKey: 'fixture-secret' },
    maxAttempts: 1, requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' });
  const files = [];
  for (const [name, bytes] of [['package', Buffer.from('inert package')], ['index', Buffer.from('inert index')],
    ['catalog', Buffer.from('inert catalog; not a signature')]]) {
    const file = join(root, name);
    await writeFile(file, bytes, { mode: 0o600 });
    files.push({ file, sha256: sha(bytes), size: bytes.length });
  }
  const prefix = '/downloads/linux/staging/apt/arm64';
  const plan = { schemaVersion: 1, channel: 'staging', files: [
    { ...files[2], path: `${prefix}/dists/staging/InRelease` },
    { ...files[1], path: `${prefix}/dists/staging/main/binary-arm64/Packages` },
    { ...files[0], path: `${prefix}/pool/${files[0].sha256}.deb` },
    { ...files[1], path: `${prefix}/dists/staging/main/binary-arm64/by-hash/SHA256/${files[1].sha256}` },
  ] };
  const original = Buffer.from('previous unrelated macOS installer fixture');
  const base = { schemaVersion: 1, files: [{ path: '/downloads/0.0.0rc1/macos-27.0.1/arm64/1/install.sh',
    sha256: sha(original), size: original.length }] };
  state.objects.set(`sha256/${sha(original)}`, original);
  const paths = { plan: join(root, 'plan.json'), base: join(root, 'base.json'), workspace: join(root, 'attempt') };
  const controls = async () => {
    await writeFile(paths.plan, JSON.stringify(plan), { mode: 0o600 });
    await writeFile(paths.base, JSON.stringify(base), { mode: 0o600 });
  };
  await controls();
  return { root, plan, base, paths, files, state, client, controls,
    puts: () => state.requests.filter(([method]) => method === 'PUT'),
    run: () => stageRelease(paths, client),
    async close() { client.destroy(); await new Promise(resolve => server.close(resolve)); await rm(root, { recursive: true, force: true }); } };
}

test('a verified batch preserves old paths, deduplicates aliases and feeds the actual Worker handler', async () => {
  const f = await fixture();
  try {
    const result = await f.run();
    assert.equal(result.objectsPresentVerified, true);
    assert.equal(result.deployed, false); assert.equal(result.publicationEligible, false);
    assert.equal(result.paths, 5); assert.equal(f.puts().length, 3);
    assert.equal(f.puts().at(-1)[1], `sha256/${f.files[2].sha256}`, 'The catalog follows immutable objects.');
    const mapFile = join(f.paths.workspace, 'APPLICATION_DOWNLOADS.json');
    const map = await readFile(mapFile, 'utf8');
    assert.equal(result.candidateSha256, sha(map));
    assert.equal(result.baseSha256, sha(await readFile(f.paths.base)));
    assert.equal((await stat(mapFile)).mode & 0o777, 0o600);
    assert.deepEqual(JSON.parse(map).files.find(item => item.path === f.base.files[0].path), f.base.files[0]);
    const env = { APPLICATION_DOWNLOADS: map, APPLICATION_RELEASE_CHANNEL: 'staging', APPLICATION_RELEASES: {
      async get(key) {
        const bytes = f.state.objects.get(key);
        return bytes ? { size: bytes.length, checksums: { sha256: Uint8Array.from(Buffer.from(sha(bytes), 'hex')).buffer },
          body: new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } }) } : null;
      },
    } };
    for (const file of JSON.parse(map).files) {
      const response = await applicationDownload(new Request(`https://fixture.invalid${file.path}`), env);
      assert.equal(response.status, 200);
      assert.equal(sha(Buffer.from(await response.arrayBuffer())), file.sha256);
    }
  } finally { await f.close(); }
});

test('a lost upload acknowledgement stops the batch without a map or automatic retry', async () => {
  const f = await fixture();
  try {
    f.state.dropNext = true;
    await assert.rejects(f.run(), { code: 'staging_batch_stopped_inspect_receipts' });
    assert.equal(f.puts().length, 1);
    await missing(join(f.paths.workspace, 'APPLICATION_DOWNLOADS.json'));
    await missing(join(f.paths.workspace, 'result.json'));
    const receipt = join(f.paths.workspace, 'receipts', f.puts()[0][1].slice(7) + '.jsonl');
    const observation = await inspectReceipt(receipt, f.client);
    assert.equal(observation.lastRecordedPhase, 'put_outcome_unknown');
    assert.equal(observation.observation, 'present_verified');
    assert.equal(f.puts().length, 1);
    const stopped = await readFile(join(f.paths.workspace, 'stopped.json'), 'utf8');
    assert.equal(JSON.parse(stopped).deploymentAttempted, false);
    assert.ok(!stopped.includes('fixture-secret') && !stopped.includes('http'));
    const retained = await readFile(receipt, 'utf8');
    // The operator explicitly starts a separate attempt after inspection. The
    // already stored bytes are observed, not uploaded for a second time.
    const next = await stageRelease({ ...f.paths, workspace: join(f.root, 'explicit-retry') }, f.client);
    assert.equal(next.objectsPresentVerified, true);
    assert.equal(f.puts().length, 3);
    assert.equal(await readFile(receipt, 'utf8'), retained);
  } finally { await f.close(); }
});

test('a missing retained object cannot produce a ready map even when all new uploads succeed', async () => {
  const f = await fixture();
  try {
    f.state.objects.clear();
    await assert.rejects(f.run(), { code: 'staging_batch_stopped_inspect_receipts' });
    assert.equal(f.puts().length, 3);
    await missing(join(f.paths.workspace, 'APPLICATION_DOWNLOADS.json'));
    assert.deepEqual(JSON.parse(await readFile(f.paths.base, 'utf8')), f.base);
  } finally { await f.close(); }
});

test('a changed source stops without exposing a partially prepared map', async () => {
  const f = await fixture();
  try {
    await writeFile(f.files[2].file, 'changed after preparation');
    await assert.rejects(f.run(), { code: 'staging_batch_stopped_inspect_receipts' });
    assert.equal(f.puts().length, 2);
    await missing(join(f.paths.workspace, 'APPLICATION_DOWNLOADS.json'));
  } finally { await f.close(); }
});

test('an existing attempt is never reused or overwritten', async () => {
  const f = await fixture();
  try {
    await mkdir(f.paths.workspace);
    const evidence = join(f.paths.workspace, 'keep');
    await writeFile(evidence, 'previous uncertain attempt');
    await assert.rejects(f.run(), { code: 'EEXIST' });
    assert.equal(f.state.requests.length, 0);
    assert.equal(await readFile(evidence, 'utf8'), 'previous uncertain attempt');
  } finally { await f.close(); }
});

test('changed immutable coordinates and trust keys refuse before network or workspace effects', async () => {
  const f = await fixture();
  try {
    const file = f.plan.files[0];
    for (const path of [f.base.files[0].path, '/downloads/linux/staging/application-key.asc']) {
      f.base.files[0].path = path;
      f.plan.files = [{ ...file, path }];
      await f.controls();
      await assert.rejects(f.run(), { code: 'immutable_download_coordinate_changed' });
      assert.equal(f.state.requests.length, 0);
      await missing(f.paths.workspace);
    }
  } finally { await f.close(); }
});

test('production, arbitrary keys, duplicate paths and digest mismatch cannot form a staging plan', () => {
  const source = { file: '/private/tmp/inert', sha256: 'a'.repeat(64), size: 1 };
  const path = '/downloads/linux/staging/apt/arm64/pool/' + source.sha256 + '.deb';
  const valid = { schemaVersion: 1, channel: 'staging', files: [{ ...source, path }] };
  for (const plan of [
    { ...valid, channel: 'production' },
    { ...valid, endpoint: 'https://unselected.invalid' },
    { ...valid, files: [{ ...source, path: '/private/arbitrary' }] },
    { ...valid, files: [{ ...source, path: path.replace('staging', 'production') }] },
    { ...valid, files: [{ ...source, sha256: 'b'.repeat(64), path }] },
    { ...valid, files: [...valid.files, ...valid.files] },
    { ...valid, files: [{ ...source, file: '../relative', path }] },
  ]) assert.throws(() => publicationPlan(JSON.stringify(plan), JSON.stringify(empty())), { code: 'invalid_staging_plan' });
});

test('production batches use the Worker path limit while staging stays at 256', () => {
  const files = Array.from({ length: MAX_DOWNLOAD_PATHS + 1 }, (_, i) => ({
    path: `/downloads/0.1.0/macos-27.0/arm64/${i + 1}/Branespace.dmg`,
    file: `/private/tmp/inert-${i}`, sha256: sha(String(i)), size: String(i).length,
  }));
  const plan = (channel, count) => JSON.stringify({ schemaVersion: 1, channel, files: files.slice(0, count) });
  const base = JSON.stringify(empty());
  for (const count of [430, MAX_DOWNLOAD_PATHS]) {
    const result = productionPublicationPlan(plan('production', count), base);
    assert.equal(result.candidate.files.length, count);
    assert.equal(result.objects.length, count);
  }
  assert.throws(() => productionPublicationPlan(plan('production', MAX_DOWNLOAD_PATHS + 1), base),
    { code: 'invalid_production_plan' });
  assert.equal(publicationPlan(plan('staging', 256), base).objects.length, 256);
  assert.throws(() => publicationPlan(plan('staging', 257), base), { code: 'invalid_staging_plan' });

  const { path, sha256, size } = files.at(-1);
  const retained = JSON.stringify({ schemaVersion: 1, files: [{ path, sha256, size }] });
  assert.throws(() => productionPublicationPlan(plan('production', MAX_DOWNLOAD_PATHS), retained),
    { code: 'combined_download_map_invalid' });
});

test('a full production release retains a nearly full predecessor without growing staging', () => {
  const files = Array.from({ length: 784 }, (_, i) => ({
    path: `/downloads/0.1.0/macos-27.0/arm64/${i + 1}/Branespace.dmg`,
    sha256: sha(String(i)), size: i + 1,
  }));
  const base = JSON.stringify({ schemaVersion: 1, files: files.slice(0, 736) });
  const plan = channel => JSON.stringify({ schemaVersion: 1, channel,
    files: files.slice(736).map((f, i) => ({ ...f, file: `/tmp/fixture-${i}` })) });
  const result = productionPublicationPlan(plan('production'), base);
  assert.deepEqual(result.candidate.files, files.toSorted((a, b) => a.path.localeCompare(b.path)));
  assert.throws(() => publicationPlan(plan('staging'), base), { code: 'combined_download_map_invalid' });
  assert.throws(() => publicationPlan(plan('staging'), base.padEnd(192 * 1024 + 1)), { code: 'invalid_staging_plan' });
});

test('large production batches still reject a merged map over the byte limit', () => {
  const files = Array.from({ length: MAX_DOWNLOAD_PATHS }, (_, i) => {
    const sha256 = sha(String(i));
    const path = `/downloads/linux/production/apt/ubuntu/26.04/x86_64/dists/production/main/binary-amd64/by-hash/SHA256/${sha256}`;
    return { path, sha256, size: String(i).length };
  });
  const selected = files.slice(0, 430).map((item, i) => ({ ...item, file: `/private/tmp/inert-${i}` }));
  const plan = JSON.stringify({ schemaVersion: 1, channel: 'production', files: selected });
  const retained = JSON.stringify({ schemaVersion: 1, files: files.slice(430) });
  assert.ok(Buffer.byteLength(JSON.stringify({ schemaVersion: 1, files })) > MAX_DOWNLOAD_MANIFEST_BYTES);
  assert.throws(() => productionPublicationPlan(plan, retained), { code: 'combined_download_map_invalid' });
});

test('only mutable staging catalogs may change; unrelated versions remain mapped', () => {
  const path = '/downloads/linux/staging/apt/arm64/dists/staging/InRelease';
  const before = { path, sha256: 'a'.repeat(64), size: 1 };
  const after = { ...before, file: '/private/tmp/inert', sha256: 'b'.repeat(64), size: 2 };
  const result = publicationPlan(JSON.stringify({ schemaVersion: 1, channel: 'staging', files: [after] }),
    JSON.stringify({ schemaVersion: 1, files: [before] }));
  assert.deepEqual(result.candidate.files, [{ path, sha256: after.sha256, size: 2 }]);
});


test('advisory publication verifies new and retained indexes against exact available images', async () => {
  const f = await fixture();
  try {
    const profile = { architecture: 'arm64', python: { implementation: 'cpython', version: '3.14.0' },
      operating_system: { name: 'macos', versions: { minimum: '26.0', maximum_exclusive: '27.0' } },
      service: { manager: 'launchd', scope: 'user-login' }, browser: { name: 'safari',
        versions: { minimum: '26.0', maximum_exclusive: '27.0' },
        required_features: ['eventsource', 'indexeddb', 'same-origin-fetch', 'webcrypto-ecdsa-p256'] } };
    const lock = JSON.stringify({ schema_id: 'branespace.release_compatibility_lock.v1', schema_version: 1, release: { version: '1.2.0' } });
    const record = JSON.stringify({ schema_id: 'branespace.web_shell_compatibility.v2', schema_version: 2,
      core: { compatibility_lock_sha256: `sha256:${sha(lock)}` }, envelope: { support_profile: profile,
        operating_system: { name: 'macos', version: '26.0.1', architecture: 'arm64' } } });
    const image = { ...f.files[0], path: '/downloads/1.2.0/macos-26.0/arm64/1/Branespace.dmg' };
    const map = JSON.stringify({ schemaVersion: 1, files: [{ path: image.path, sha256: image.sha256, size: image.size }] });
    const index = prepareIndex(record, lock, map, { track: 'stable', revision: '1', image: image.path });
    const file = join(f.root, 'advisory.json'); await writeFile(file, index.text, { mode: 0o600 });
    f.plan.files.push(image, { file, path: index.path, sha256: index.sha256, size: index.size });
    await f.controls(); await f.run();
    assert.ok(f.state.requests.some(([method, key]) => method === 'GET' && key === `sha256/${index.sha256}`));
    const result = JSON.parse(await readFile(join(f.paths.workspace, 'APPLICATION_DOWNLOADS.json'), 'utf8'));
    // An operator-supplied base map that retains the index but omits its image
    // cannot become a newly publishable map, even when both objects still exist.
    f.base.files = result.files.filter(item => item.path !== image.path);
    f.plan.files = [f.plan.files[0]];
    await f.controls();
    const workspace = join(f.root, 'orphaned-index');
    await assert.rejects(stageRelease({ ...f.paths, workspace }, f.client), { code: 'staging_batch_stopped_inspect_receipts' });
    await missing(join(workspace, 'APPLICATION_DOWNLOADS.json'));
    assert.ok(await readFile(join(workspace, 'stopped.json')));
  } finally { await f.close(); }
});

test('an invalid new advisory index stops before credentials or any upload', async () => {
  const f = await fixture();
  try {
    const file = join(f.root, 'invalid-advisory.json'), text = '{"schema":"unknown"}\n';
    await writeFile(file, text, { mode: 0o600 });
    f.plan.files.push({ file, path: '/downloads/updates/v1/stable/macos/arm64.json', sha256: sha(text), size: Buffer.byteLength(text) });
    await f.controls();
    await assert.rejects(f.run(), { code: 'staging_batch_stopped_inspect_receipts' });
    assert.deepEqual(f.state.requests, []);
    await missing(join(f.paths.workspace, 'APPLICATION_DOWNLOADS.json'));
    assert.ok(await readFile(join(f.paths.workspace, 'stopped.json')));
  } finally { await f.close(); }
});

test('Windows preparation streams all five selected files through S3 and the actual download handler', async () => {
  const f = await fixture();
  try {
    const payload = join(f.root, 'windows'); await mkdir(payload, { mode: 0o700 });
    const archive = Buffer.from('inert Windows archive'), installer = Buffer.from('inert Windows executable');
    const catalog = Buffer.from('inert Windows catalog; no signature'), signer = 'a'.repeat(64);
    const manifest = { schema: 'branespace.windows_download.v1', version: '0.1.0rc1', architecture: 'x86_64',
      compatibility_sha256: 'c'.repeat(64), archive_sha256: sha(archive), archive_bytes: archive.length,
      installer_sha256: sha(installer), installer_bytes: installer.length };
    const manifestText = JSON.stringify(manifest) + '\n';
    for (const [name, bytes] of [['application.zip', archive], ['BranespaceInstaller.exe', installer],
      ['payload.cat', catalog], ['payload.json', manifestText]]) {
      await writeFile(join(payload, name), bytes, { mode: 0o600 });
    }
    const report = { schema: 'branespace.windows_download_observation.v1', qualified: false, verified: true,
      scope: 'payload', version: manifest.version, architecture: manifest.architecture,
      compatibility_sha256: manifest.compatibility_sha256, archive_sha256: manifest.archive_sha256,
      archive_bytes: manifest.archive_bytes, installer_sha256: manifest.installer_sha256,
      manifest_sha256: sha(manifestText), catalog_sha256: sha(catalog),
      catalog_signer_sha256: signer, installer_signer_sha256: signer };
    const base = 'https://branespace-site-staging.ivansivak.workers.dev/downloads/windows/staging/0.1.0rc1/x86_64/1';
    const pins = { Channel: 'staging', BaseUrl: base, ExpectedVersion: manifest.version,
      ExpectedArchitecture: manifest.architecture, ExpectedCompatibilitySha256: manifest.compatibility_sha256,
      ExpectedArchiveSha256: manifest.archive_sha256 };
    const script = Object.entries(pins).map(([key, value]) => `$${key}='${value}'\n`).join('') +
      `[long]$ExpectedArchiveBytes=${archive.length}\n$AllowedSignerSha256=@('${signer}')\n`;
    const verification = join(f.root, 'native-observation.json'), bootstrap = join(f.root, 'install.ps1');
    await writeFile(verification, JSON.stringify(report), { mode: 0o600 });
    await writeFile(bootstrap, script, { mode: 0o600 });
    const plan = join(f.root, 'windows-plan.json');
    await prepareWindowsPlan({ verification, payload, installer: bootstrap, 'base-url': base,
      'signer-sha256': [signer], output: plan });
    const result = await stageRelease({ ...f.paths, plan }, f.client);
    assert.equal(result.deployed, false); assert.equal(result.publicationEligible, false);
    assert.equal(f.puts().length, 5);
    const map = await readFile(join(f.paths.workspace, 'APPLICATION_DOWNLOADS.json'), 'utf8');
    const env = { APPLICATION_DOWNLOADS: map, APPLICATION_RELEASE_CHANNEL: 'staging', APPLICATION_RELEASES: {
      async get(key) {
        const bytes = f.state.objects.get(key);
        return bytes ? { size: bytes.length, checksums: { sha256: Uint8Array.from(Buffer.from(sha(bytes), 'hex')).buffer },
          body: new Response(bytes).body } : null;
      },
    } };
    for (const file of JSON.parse(await readFile(plan, 'utf8')).files) {
      const response = await applicationDownload(new Request('https://fixture.invalid' + file.path), env);
      assert.equal(response.status, 200); assert.match(response.headers.get('Cache-Control'), /immutable/);
      assert.equal(sha(Buffer.from(await response.arrayBuffer())), file.sha256);
    }
    assert.ok(JSON.parse(map).files.some(item => item.path === f.base.files[0].path));
  } finally { await f.close(); }
});


test('publication readback rechecks retained objects without uploading or replaying anything', async () => {
  const f = await fixture();
  try {
    await f.run();
    const map = await readFile(join(f.paths.workspace, 'APPLICATION_DOWNLOADS.json'), 'utf8');
    const puts = f.puts().length;
    await verifyStoredDownloads(map, f.client);
    assert.equal(f.puts().length, puts);
    f.state.objects.delete(`sha256/${f.base.files[0].sha256}`);
    await assert.rejects(verifyStoredDownloads(map, f.client), { code: 'download_object_absent' });
    assert.equal(f.puts().length, puts);
    assert.equal(await readFile(join(f.paths.workspace, 'APPLICATION_DOWNLOADS.json'), 'utf8'), map);
  } finally { await f.close(); }
});

test('publication readback refuses a contradictory content address before a remote read', async () => {
  const f = await fixture();
  try {
    const map = { schemaVersion: 1, files: [
      f.base.files[0], { ...f.base.files[0], path: '/downloads/0.0.0rc2/macos-27.0.1/arm64/1/install.sh',
        size: f.base.files[0].size + 1 },
    ] };
    await assert.rejects(verifyStoredDownloads(JSON.stringify(map), f.client), { code: 'inconsistent_content_address' });
    assert.equal(f.state.requests.length, 0);
  } finally { await f.close(); }
});
