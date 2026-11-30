/** Uses the real AWS SDK and local S3 HTTP with inert native artifacts. No real signer or Cloudflare account. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import test from 'node:test';
import { S3Client } from '@aws-sdk/client-s3';
import { inspectProductionReceipt, PRODUCTION_BUCKET } from '../../apps/site/scripts/stage-application-object.mjs';
import { previewQualifiedFiles, storeQualifiedFiles } from './application-files.mjs';
import { nativeFilePlan } from './native-plans.mjs';
import { productionPublicationPlan } from '../../apps/site/scripts/stage-application-release.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const fact = bytes => ({ sha256: sha(bytes), size: Buffer.byteLength(bytes) });
const json = value => JSON.stringify(value) + '\n';
const version = '0.1.0', revision = '1', origin = 'https://branespace.ai';
const team = 'EXAMPLE123', winPin = 'a'.repeat(64), pgp = 'B'.repeat(40);

async function inertDeb(root, arch, distribution) {
  await mkdir(root, { recursive:true, mode:0o700 });
  const control = 'Package: branespace\nVersion: 0.1.0-1\nArchitecture: ' + arch +
    '\nX-Branespace-APT-Distribution: ' + distribution + '\nDescription: Local inert test archive\n';
  await writeFile(join(root,'control'), control);
  const tar = execFileSync('/usr/bin/tar', ['-cf','-','-C',root,'./control'], {
    env:{PATH:'/usr/bin:/bin',LC_ALL:'C',COPYFILE_DISABLE:'1'},
  });
  const parts=[Buffer.from('!<arch>\n')];
  for (const [name, bytes] of [['debian-binary',Buffer.from('2.0\n')],['control.tar.gz',gzipSync(tar)],
    ['data.tar.gz',gzipSync(Buffer.alloc(1024))]]) {
    const header = (name + '/').padEnd(16) + '0'.padEnd(12) + '0'.padEnd(6) +
      '0'.padEnd(6) + '100644'.padEnd(8) + String(bytes.length).padEnd(10) + '\x60\n';
    parts.push(Buffer.from(header),bytes);
    if(bytes.length%2) parts.push(Buffer.from('\n'));
  }
  return Buffer.concat(parts);
}

async function fixture(t, { wrongDebHeader = false } = {}) {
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

  for (const arch of ['arm64', 'x86_64']) for (const distribution of ['ubuntu/24.04', 'ubuntu/26.04', 'debian/13', null]) {
    const format = distribution ? 'deb' : 'rpm';
    const manager = format === 'deb' ? 'apt' : 'dnf';
    const scope = distribution ? distribution + '/' : '';
    const linux = 'linux/' + format + '/' + scope + arch;
    const objects = [], feed = 'production/' + manager + '/' + scope + arch + '/';
    const archiveDistro = wrongDebHeader && distribution === 'ubuntu/24.04' && arch === 'arm64' ? 'debian/13' : distribution;
    const pkg = format === 'deb' ? await inertDeb(join(root, linux, 'control-source'),
      arch === 'arm64' ? 'arm64' : 'amd64', archiveDistro) : 'inert ' + scope + arch + format;
    async function add(path, bytes, role) {
      await local(linux + '/public/' + path, bytes, '/downloads/linux/' + path);
      objects.push({ path, role, ...fact(bytes) });
    }
    await add('production/application-key.asc', 'disposable public key fixture', 'immutable');
    if (format === 'deb') {
      await add(feed + 'pool/' + sha(pkg) + '.deb', pkg, 'immutable');
      const debArch = arch === 'arm64' ? 'arm64' : 'amd64', relative = 'main/binary-' + debArch + '/';
      const index = 'Package: branespace\nVersion: 0.1.0-1\nArchitecture: ' + debArch +
        '\nX-Branespace-APT-Distribution: ' + distribution + '\nFilename: pool/' + sha(pkg) + '.deb\nSize: ' +
        pkg.length + '\nSHA256: ' + sha(pkg) + '\n\n';
      const compressed = gzipSync(index), dist = feed + 'dists/production/';
      let release = 'Suite: production\nCodename: production\nArchitectures: ' + debArch +
        '\nComponents: main\nAcquire-By-Hash: yes\nX-Branespace-APT-Distribution: ' + distribution +
        '\nDate: ' + new Date(Date.now()-60000).toUTCString() + '\nValid-Until: ' +
        new Date(Date.now()+86400000).toUTCString() + '\nSHA256:\n';
      for (const [name, bytes] of [['Packages', index], ['Packages.gz', compressed]]) {
        await add(dist + relative + name, bytes, 'index-alias');
        await add(dist + relative + 'by-hash/SHA256/' + sha(bytes), bytes, 'immutable');
        release += ' ' + sha(bytes) + ' ' + Buffer.byteLength(bytes) + ' ' + relative + name + '\n';
      }
      await add(dist + 'Release', release, 'catalog');
      await add(dist + 'InRelease', '-----BEGIN PGP SIGNED MESSAGE-----\nHash: SHA256\n\n' + release +
        '-----BEGIN PGP SIGNATURE-----\n\nInertFixtureOnly\n-----END PGP SIGNATURE-----\n', 'catalog');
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
      ...(distribution ? { apt_distribution: distribution } : {}),
      [format === 'deb' ? 'apt_hook_sha256' : 'dnf_plugin_sha256']: sha('fixture native ownership hook'),
      fingerprint: pgp, objects };
    const repository = await local(linux + '/repository', json(inventory));
    const pins = { CHANNEL: 'production', BASE_URL: origin + '/downloads/linux/production', REPOSITORY_HOST: 'branespace.ai',
      KEY_FINGERPRINT: pgp, ARCHITECTURE: arch, APT_DISTRIBUTIONS: "'debian/13 ubuntu/24.04 ubuntu/26.04'",
      RELEASE_VERSION: version, DEB_VERSION: version + '-1',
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
  assert.ok(result.aptValidUntil > Date.now());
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

test('APT distro records bind their own archive, current signed catalog and both immutable package indexes', async t => {
  const f = await fixture(t);
  const sources = await readFile(f.options.sources, 'utf8');
  const ubuntu = f.platforms.find(row => row.repository?.includes('ubuntu/24.04'));
  const original = JSON.parse(await readFile(ubuntu.repository, 'utf8'));
  const missingFeed = JSON.parse(sources);
  missingFeed.platforms = missingFeed.platforms.filter(row => row.repository !== ubuntu.repository);
  await assert.rejects(nativeFilePlan(json(missingFeed), '0.1.0/1'), /each_installer_apt_distribution/);
  async function withReport(value, pattern) {
    await writeFile(ubuntu.repository, json(value));
    await assert.rejects(nativeFilePlan(sources, '0.1.0/1'),pattern);
    await writeFile(ubuntu.repository, json(original));
  }
  await withReport({ ...original, apt_distribution: 'ubuntu/26.04' }, /inventory/);
  await withReport({ ...original, apt_distribution: 'ubuntu/99.99' }, /distribution/);
  const withoutIndex = { ...original, objects: original.objects.filter(row => !row.path.includes('by-hash/')) };
  await withReport(withoutIndex, /distribution_package_index/);
  const catalog = original.objects.find(row => row.path.endsWith('/Release'));
  const signature = original.objects.find(row => row.path.endsWith('/InRelease'));
  const release = await readFile(join(ubuntu.public,catalog.path), 'utf8');
  const signed = await readFile(join(ubuntu.public,signature.path), 'utf8');
  async function swapCatalog(replacement, signedText, pattern) {
    const doc = structuredClone(original);
    for (const [item, text] of [[catalog,replacement],[signature,signedText]]) {
      Object.assign(doc.objects.find(row => row.path === item.path),fact(text));
      await writeFile(join(ubuntu.public,item.path),text);
    }
    await withReport(doc,pattern);
    await writeFile(join(ubuntu.public,catalog.path),release);
    await writeFile(join(ubuntu.public,signature.path),signed);
  }
  const cross = release.replace('ubuntu/24.04','ubuntu/26.04');
  await swapCatalog(cross, signed.replace(release,cross), /APT release coordinate/);
  const expired = release.replace(/^Valid-Until:.+$/m,'Valid-Until: Tue, 01 Jan 2002 00:00:00 GMT');
  await swapCatalog(expired, signed.replace(release,expired), /must be current/);
  await swapCatalog(release, signed.replace('ubuntu/24.04','debian/13'), /Clearsigned release/);
  const old = original.objects.find(row => row.path.endsWith('.deb'));
  const entry = distribution => ({ path: '/downloads/linux/' + old.path.replace('ubuntu/24.04',distribution),
    sha256: old.sha256, size: old.size, file: join(ubuntu.public,old.path) });
  assert.throws(() => productionPublicationPlan(JSON.stringify({ schemaVersion:1, channel:'production',
    files:[entry('ubuntu/24.04'),entry('ubuntu/26.04')] }), '{"schemaVersion":1,"files":[]}'), /same_native_apt_archive/);
});

test('a correctly indexed and hashed DEB with another supported distribution in its actual control stanza is refused', async t => {
  const f = await fixture(t, { wrongDebHeader: true });
  await assert.rejects(previewQualifiedFiles({ ...f.options, 'install-release': '0.1.0/1' }),
    /native DEB belongs to a different package, architecture or distribution/);
});

test('a full GET mismatch prevents receipt and download-map promotion', async t => {
  const f = await fixture(t), store = await s3(t);
  store.state.modifiedRead = true;
  await assert.rejects(storeQualifiedFiles(f.options, store.client));
  await assert.rejects(readFile(join(f.options.workspace, 'result.json')), { code: 'ENOENT' });
});

test('an unrelated Mac release cannot activate a retained APT catalog after its signed expiry', async t => {
  const f = await fixture(t), store = await s3(t);
  const prior = await storeQualifiedFiles(f.options, store.client);
  t.mock.method(Date, 'now', () => prior.aptValidUntil + 1);
  const sources = join(f.root, 'mac-source'), base = join(f.root, 'current-map'), selection = join(f.root, 'new-selection');
  const approval = json({ schemaVersion: 1, installRelease: '0.1.0/1', baseSha256: sha(f.map), mapSha256: sha(f.map) });
  await writeFile(sources, json({ schemaVersion: 1, platforms: f.platforms.filter(row => row.platform === 'macos') }), { mode: 0o600 });
  await writeFile(base, f.map, { mode: 0o600 });
  await writeFile(selection, approval, { mode: 0o600 });
  const workspace = join(f.root, 'second-attempt');
  await assert.rejects(storeQualifiedFiles({ sources, base, selection, workspace,
    'selection-sha256': sha(approval) }, store.client), /inspect_receipts/);
  await assert.rejects(readFile(join(workspace, 'result.json')), { code: 'ENOENT' });
});
