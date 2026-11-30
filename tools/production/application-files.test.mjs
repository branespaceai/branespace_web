/** Uses the real AWS SDK and local S3 HTTP with inert native artifacts. No real signer or Cloudflare account. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { S3Client } from '@aws-sdk/client-s3';
import { inspectProductionReceipt, PRODUCTION_BUCKET } from '../../apps/site/scripts/stage-application-object.mjs';
import { previewQualifiedFiles, storeQualifiedFiles } from './application-files.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const fact = bytes => ({ sha256: sha(bytes), size: Buffer.byteLength(bytes) });
const json = value => JSON.stringify(value) + '\n';
const version = '0.1.0', revision = '1', origin = 'https://branespace.ai';
const team = 'EXAMPLE123', winPin = 'a'.repeat(64), pgp = 'B'.repeat(40);

async function fixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'brane-production-store-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const expectedFiles = new Map(), platforms = [];
  async function local(name, bytes, path) {
    const file = join(root, name);
    await mkdir(dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file, bytes, { mode: 0o600 });
    if (path) expectedFiles.set(path, { path, ...fact(bytes) });
    return file;
  }
  const dmg = 'inert Mac disk image';
  const prefix = '/downloads/0.1.0/macos-27.0.1/arm64/1/';
  const image = await local('macos/image', dmg, prefix + 'Branespace.dmg');
  const imageUrl = origin + prefix + 'Branespace.dmg';
  const macPins = { RELEASE_VERSION: version, OS_VERSION: '27.0.1', ARCHITECTURE: 'arm64', BUNDLE_BUILD: revision,
    IMAGE_SHA256: sha(dmg), IMAGE_SIZE: String(dmg.length), IMAGE_URL: imageUrl, TEAM_ID: team };
  const readonly = values => Object.entries(values).map(([key, value]) => 'readonly ' + key + '=' + value + '\n').join('');
  const macInstaller = await local('macos/script', readonly(macPins), prefix + 'install.sh');
  const macProof = { state: 'stapled_verified', status: 'Accepted', release_qualified: false, publication_eligible: false,
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', team_id: team, issue_count: 0, image: fact(dmg),
    submitted_image: fact('before stapling'), submitted_image_sha256: sha('before stapling') };
  const notarization = await local('macos/verification', json(macProof));
  platforms.push({ platform: 'macos', image, installer: macInstaller, imageUrl, teamId: team, notarization });

  const wPrefix = '/downloads/windows/production/0.1.0/x86_64/1/';
  const archive = 'inert Windows archive', exe = 'inert Windows installer', cat = 'inert catalog';
  const manifest = { schema: 'branespace.windows_download.v1', version, architecture: 'x86_64', compatibility_sha256: 'c'.repeat(64),
    archive_sha256: sha(archive), archive_bytes: archive.length, installer_sha256: sha(exe), installer_bytes: exe.length };
  const manifestText = json(manifest);
  const report = { schema: 'branespace.windows_download_observation.v1', scope: 'payload', qualified: false, verified: true,
    version, architecture: 'x86_64', compatibility_sha256: manifest.compatibility_sha256, archive_sha256: sha(archive),
    archive_bytes: archive.length, installer_sha256: sha(exe), manifest_sha256: sha(manifestText), catalog_sha256: sha(cat),
    catalog_signer_sha256: winPin, installer_signer_sha256: winPin };
  for (const [name, bytes] of Object.entries({ 'application.zip': archive, 'BranespaceInstaller.exe': exe,
    'payload.json': manifestText, 'payload.cat': cat })) await local('win/' + name, bytes, wPrefix + name);
  const p = { Channel: 'production', BaseUrl: origin + wPrefix.slice(0,-1), ExpectedVersion: version, ExpectedArchitecture: 'x86_64',
    ExpectedCompatibilitySha256: manifest.compatibility_sha256, ExpectedArchiveSha256: sha(archive) };
  const powershell = Object.entries(p).map(([key, value]) => "$" + key + "='" + value + "'\n").join('') +
    '[long]$ExpectedArchiveBytes=' + archive.length + "\n$AllowedSignerSha256=@('" + winPin + "')\n";
  const winInstaller = await local('win/install.ps1', powershell, wPrefix + 'install.ps1');
  const windowsVerification = await local('win/report', json(report));
  platforms.push({ platform: 'windows', payload: join(root, 'win'), installer: winInstaller, signerSha256: [winPin], verification: windowsVerification });

  for (const arch of ['arm64', 'x86_64']) for (const format of ['deb', 'rpm']) {
    const manager = format === 'deb' ? 'apt' : 'dnf';
    const linux = 'linux/' + format + '/' + arch;
    const objects = [], feed = 'production/' + manager + '/' + arch + '/';
    const pkg = 'inert ' + arch + format;
    async function add(path, bytes, role) {
      await local(linux + '/public/' + path, bytes, '/downloads/linux/' + path);
      objects.push({ path, role, ...fact(bytes) });
    }
    await add('production/application-key.asc', 'disposable public key fixture', 'immutable');
    if (format === 'deb') {
      await add(feed + 'pool/' + sha(pkg) + '.deb', pkg, 'immutable');
      await add(feed + 'dists/production/InRelease', 'inert signed index ' + arch, 'catalog');
    } else {
      await add(feed + 'packages/' + sha(pkg) + '.rpm', pkg, 'immutable');
      await add(feed + 'repodata/repomd.xml', 'inert DNF index ' + arch, 'catalog');
      await add(feed + 'repodata/repomd.xml.asc', 'inert detached signature ' + arch, 'catalog');
    }
    const inventory = { mode: 'production-signing', channel: 'production', package: 'branespace',
      package_coordinates: { name: 'branespace', release_version: version, revision: 1,
        deb_version: version + '-1', rpm_version: version, rpm_release: revision },
      package_format: format, architecture: arch, archive_payload_verified: true, release_admission_executed: true,
      release_qualified: false, publication_eligible: false, uploaded: false, application_sha256: sha('app'),
      input_package_sha256: sha(pkg), compatibility_sha256: sha('fixture compatibility'),
      [format === 'deb' ? 'apt_hook_sha256' : 'dnf_plugin_sha256']: sha('fixture native ownership hook'),
      fingerprint: pgp, objects };
    const repository = await local(linux + '/repository', json(inventory));
    const pins = { CHANNEL: 'production', BASE_URL: origin + '/downloads/linux/production', REPOSITORY_HOST: 'branespace.ai',
      KEY_FINGERPRINT: pgp, ARCHITECTURE: arch, RELEASE_VERSION: version, DEB_VERSION: version + '-1',
      RPM_VERSION: version, RPM_RELEASE: revision, PACKAGE: 'branespace' };
    const installer = await local(linux + '/installer', readonly(pins),
      '/downloads/linux/production/install/' + version + '/' + arch + '/install.sh');
    platforms.push({ platform: 'linux', repository, public: join(root, linux, 'public'), installer, fingerprint: pgp });
  }
  const baseText = '{"schemaVersion":1,"files":[]}';
  const base = await local('base', baseText);
  const sources = await local('sources', json({ schemaVersion: 1, platforms }));
  // The expected map here comes from the separately recorded input digests, without calling the publisher.
  const map = JSON.stringify({ schemaVersion: 1, files: [...expectedFiles.values()].sort((a,b) => a.path.localeCompare(b.path)) });
  const approval = json({ schemaVersion: 1, installRelease: '0.1.0/1', baseSha256: sha(baseText), mapSha256: sha(map) });
  const selection = await local('approved-selection', approval);
  const options = { sources, base, selection, 'selection-sha256': sha(approval), workspace: join(root, 'attempt') };
  return { root, platforms, options, map, expectedFiles, report, macProof };
}

async function s3(t) {
  const data = new Map(), requested = [], state = { uncertain: false, modifiedRead: false };
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    assert.ok(path.startsWith('/' + PRODUCTION_BUCKET + '/sha256/'));
    assert.match(req.headers.authorization, /^AWS4-HMAC-SHA256 /);
    const key = path.split('/').at(-1);
    requested.push(req.method);
    if (req.method === 'PUT') {
      assert.equal(req.headers['if-none-match'], '*');
      if (data.has(key)) { res.writeHead(412).end(); return; }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      assert.equal(sha(bytes), key);
      assert.equal(req.headers['x-amz-checksum-sha256'], Buffer.from(key, 'hex').toString('base64'));
      data.set(key, bytes);
      if (state.uncertain) { req.socket.destroy(); return; }
      res.writeHead(200).end(); return;
    }
    if (!data.has(key)) { res.writeHead(404).end(); return; }
    const bytes = data.get(key);
    res.writeHead(200, { 'content-length': bytes.length, 'x-amz-checksum-sha256': Buffer.from(key, 'hex').toString('base64') });
    res.end(req.method === 'HEAD' ? undefined : state.modifiedRead ? Buffer.alloc(bytes.length) : bytes);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const client = new S3Client({ endpoint: 'http://127.0.0.1:' + server.address().port, region: 'auto', forcePathStyle: true,
    credentials: { accessKeyId: 'local-example', secretAccessKey: 'local-example' }, maxAttempts: 1,
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' });
  t.after(() => { client.destroy(); return new Promise(resolve => server.close(resolve)); });
  return { client, data, requested, state };
}

test('signed production native observations, separate approval, real conditional S3 writes and complete GET readbacks', async t => {
  const f = await fixture(t), store = await s3(t);
  const preview = join(f.root, 'preview');
  const shown = await previewQualifiedFiles({ ...f.options, 'install-release': '0.1.0/1', workspace: preview });
  assert.equal(shown.uploaded, false);
  assert.equal(await readFile(join(preview, 'APPLICATION_DOWNLOADS.json'), 'utf8'), f.map);
  assert.equal(await readFile(join(preview, 'selection.json'), 'utf8'), await readFile(f.options.selection,'utf8'));
  const result = await storeQualifiedFiles(f.options, store.client);
  assert.equal(result.deployed, false);
  assert.equal(result.verifiedPaths, f.expectedFiles.size);
  assert.equal(result.verifiedObjects, store.data.size);
  assert.equal(store.requested.filter(m => m === 'PUT').length, store.data.size);
  assert.equal(store.requested.filter(m => m === 'GET').length, store.data.size);
  assert.equal(await readFile(join(f.options.workspace, 'APPLICATION_DOWNLOADS.json'), 'utf8'), f.map);
});

test('wrong independent pin, native identity, changed files, and draft evidence stop before any S3 request', async t => {
  const f = await fixture(t), store = await s3(t);
  await assert.rejects(storeQualifiedFiles({ ...f.options, 'selection-sha256': 'f'.repeat(64) }, store.client));
  const win = f.platforms.find(r => r.platform === 'windows');
  await writeFile(win.verification, json({ ...f.report, qualified: true }));
  await assert.rejects(storeQualifiedFiles(f.options, store.client));
  await writeFile(win.verification, json(f.report));
  const linux = f.platforms.find(r => r.platform === 'linux');
  const linuxReport = JSON.parse(await readFile(linux.repository, 'utf8'));
  await writeFile(linux.repository, json({ ...linuxReport, mode:'R&D', channel:'staging' }));
  await assert.rejects(storeQualifiedFiles(f.options, store.client));
  await writeFile(linux.repository,json(linuxReport));
  const mac = f.platforms.find(r => r.platform === 'macos');
  await writeFile(mac.notarization, json({ ...f.macProof, state:'candidate' }));
  await assert.rejects(storeQualifiedFiles(f.options, store.client));
  await writeFile(mac.notarization, json(f.macProof));
  await writeFile(mac.image, 'changed source');
  await assert.rejects(storeQualifiedFiles(f.options, store.client));
  assert.deepEqual(store.requested, []);
});

test('an uncertain object write is reconciled by read-only receipt inspection', async t => {
  const f = await fixture(t), store = await s3(t);
  store.state.uncertain = true;
  await assert.rejects(storeQualifiedFiles(f.options, store.client));
  const [digest] = store.data.keys();
  const observation = await inspectProductionReceipt(join(f.options.workspace, 'receipts', digest + '.jsonl'), store.client);
  assert.equal(observation.observation, 'present_verified');
  assert.equal(observation.lastRecordedPhase, 'put_outcome_unknown');
  assert.equal(store.requested.filter(m => m === 'PUT').length, 1);
  await assert.rejects(readFile(join(f.options.workspace, 'result.json')), { code: 'ENOENT' });
});

test('a full GET mismatch prevents receipt and download-map promotion', async t => {
  const f = await fixture(t), store = await s3(t);
  store.state.modifiedRead = true;
  await assert.rejects(storeQualifiedFiles(f.options, store.client));
  await assert.rejects(readFile(join(f.options.workspace, 'result.json')), { code: 'ENOENT' });
});
