/** Uses the real AWS SDK and local S3 HTTP with inert native artifacts. No real signer or Cloudflare account. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import test from 'node:test';
import { S3Client } from '@aws-sdk/client-s3';
import { inspectProductionReceipt, PRODUCTION_BUCKET, readDownloadManifest, readPrivateControl } from '../../apps/site/scripts/stage-application-object.mjs';
import { previewQualifiedFiles, storeQualifiedFiles } from './application-files.mjs';
import { nativeFilePlan, nativeReleaseInputs } from './native-plans.mjs';
import { productionPublicationPlan } from '../../apps/site/scripts/stage-application-release.mjs';
import { prepareIndex, prepareUpdateIndex } from '../../apps/site/scripts/prepare-update-index.mjs';
import { applicationDownload, MAX_DOWNLOAD_MANIFEST_BYTES, MAX_DOWNLOAD_PATHS, parseDownloadManifest, parseUpdateIndex } from '../../apps/site/src/worker/downloads.ts';
import { compareAptRevisions, linuxApplicationPackage, linuxPlan } from '../../apps/site/scripts/prepare-linux-release.mjs';
import { verifyDnf4Catalog } from './dnf4-catalog.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const fact = bytes => ({ sha256: sha(bytes), size: Buffer.byteLength(bytes) });
const json = value => JSON.stringify(value) + '\n';
const version = '0.1.0', revision = '1', origin = 'https://branespace.ai';
const team = 'EXAMPLE123', winPin = 'a'.repeat(64), pgp = 'B'.repeat(40);

test('the combined download map retains earlier native releases within its size and path limits', async t => {
  const files = Array.from({ length: MAX_DOWNLOAD_PATHS + 1 }, (_, i) => ({
    path: `/downloads/0.1.0/macos-27.0/arm64/${i + 1}/Branespace.dmg`,
    ...fact('fixture'),
  }));
  const map = (count) => json({ schemaVersion: 1, files: files.slice(0, count) });
  assert.ok(Buffer.byteLength(map(files.length)) < MAX_DOWNLOAD_MANIFEST_BYTES);
  for (const count of [256, 320, 321, MAX_DOWNLOAD_PATHS]) {
    const parsed = parseDownloadManifest(map(count), 'production');
    assert.equal(parsed.size, count);
    assert.ok(parsed.has(files[0].path) && parsed.has(files[count - 1].path));
  }
  assert.throws(() => parseDownloadManifest(map(MAX_DOWNLOAD_PATHS + 1), 'production'), /Invalid download manifest/);
  assert.equal(parseDownloadManifest(map(257).padEnd(MAX_DOWNLOAD_MANIFEST_BYTES), 'production').size, 257);
  assert.throws(() => parseDownloadManifest(map(257).padEnd(MAX_DOWNLOAD_MANIFEST_BYTES + 1), 'production'), /exceeds its bound/);
  const folder = await mkdtemp(join(await realpath(tmpdir()), 'brane-map-size-'));
  t.after(() => rm(folder, { recursive:true, force:true }));
  const path = join(folder, 'map.json');
  const full = map(257).padEnd(MAX_DOWNLOAD_MANIFEST_BYTES);
  await writeFile(path, full, {mode:0o600});
  assert.equal(await readDownloadManifest(path), full);
  await assert.rejects(readPrivateControl(path), {code:'control_file_size_invalid'});
  await writeFile(path, full + ' ');
  await assert.rejects(readDownloadManifest(path), {code:'control_file_size_invalid'});
});

// Inert POSIX publisher input. Only Windows can produce the real Authenticode observation.
function bootstrapFixture(source) {
  const signed = source + '\r\n# SIG # Begin signature block\r\n# aW5lcnQ=\r\n# SIG # End signature block\r\n';
  return { signed, verification: { schema:'branespace.windows_bootstrap_signature.v1', qualified:false,
    verified:true, timestamped:true, signer_sha256:winPin, unsigned_sha256:sha(source),
    unsigned_bytes:Buffer.byteLength(source), signed_sha256:sha(signed), signed_bytes:Buffer.byteLength(signed) } };
}

test('production Windows bootstrap keeps separate source and Authenticode block limits', async t => {
  const { platforms } = await fixture(t);
  const win = platforms.find(row => row.platform === 'windows');
  const original = await readFile(win.unsignedInstaller, 'utf8');
  async function plan(sourceBytes, blockLines) {
    const source = original + '#'.repeat(sourceBytes - Buffer.byteLength(original) - 1) + '\n';
    const signature = '\r\n# SIG # Begin signature block\r\n' + ('# ' + 'A'.repeat(64) + '\r\n').repeat(blockLines) +
      '# SIG # End signature block\r\n';
    const signed = source + signature;
    const verification = { ...bootstrapFixture(source).verification, signed_sha256:sha(signed), signed_bytes:Buffer.byteLength(signed) };
    await writeFile(win.unsignedInstaller, source);
    await writeFile(win.installer, signed);
    await writeFile(win.bootstrapVerification, json(verification));
    return nativeFilePlan(json({schemaVersion:1,platforms:[win]}),'0.1.0/1');
  }
  await plan(65536, 200);
  await assert.rejects(plan(65537, 1));
  await assert.rejects(plan(50000, 500));
  await assert.rejects(plan(65536, 500));
});

async function inertDeb(root, arch, distribution, packageVersion = '0.1.0-1') {
  await mkdir(root, { recursive:true, mode:0o700 });
  const control = 'Package: branespace\nVersion: ' + packageVersion + '\nArchitecture: ' + arch +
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

async function fixture(t, { wrongDebHeader = false, includeAdvisories = true, portableAdvisory = false, includeRhel = false,
  ubuntuAndCentos = false } = {}) {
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
  const bootstrap = bootstrapFixture(powershell);
  const winInstaller = await local('win/install.ps1', bootstrap.signed, wPrefix + 'install.ps1');
  const windowsVerification = await local('win/report', json(report));
  platforms.push({ platform: 'windows', payload: join(root, 'win'), installer: winInstaller,
    unsignedInstaller:await local('win/unsigned.ps1',powershell),
    bootstrapVerification:await local('win/script-observation',json(bootstrap.verification)),
    signerSha256: [winPin], verification: windowsVerification });

  for (const arch of ['arm64', 'x86_64']) for (const distribution of ['ubuntu/24.04', 'ubuntu/26.04', 'debian/13', 'centos/10',
    ...(includeRhel && arch === 'x86_64' ? ['rhel/10.3'] : []), null]) {
    if (ubuntuAndCentos && (distribution === 'debian/13' || !distribution)) continue;
    const format = distribution?.startsWith('ubuntu/') || distribution === 'debian/13' ? 'deb' : 'rpm';
    const manager = format === 'deb' ? 'apt' : 'dnf';
    const scope = distribution ? distribution + '/' : '';
    const linux = 'linux/' + format + '/' + scope + arch;
    const objects = [], feed = 'production/' + manager + '/' + scope + arch + '/';
    const archiveDistro = wrongDebHeader && distribution === 'ubuntu/24.04' && arch === 'arm64' ? 'debian/13' : distribution;
    const pkg = format === 'deb' ? await inertDeb(join(root, linux, 'control-source'),
      arch === 'arm64' ? 'arm64' : 'amd64', archiveDistro) : 'inert ' + scope + arch + format;
    let transactionHelper;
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
      const archName = arch === 'arm64' ? 'aarch64' : 'x86_64';
      let primary = 'inert DNF primary metadata ' + feed;
      if (distribution) {
        const helper = 'inert signed transaction helper for ' + feed;
        transactionHelper = { name:'branespace-dnf4-transaction', architecture:archName, version, release:revision,
          input_package_sha256: sha('unsigned ' + helper), signed_package_sha256:sha(helper), signed_bytes:Buffer.byteLength(helper) };
        await add(feed + 'packages/' + sha(helper) + '.rpm', helper, 'immutable');
        const evr = 'epoch="0" ver="' + version + '" rel="' + revision + '"';
        const requirement = '<rpm:entry name="branespace-dnf4-transaction(' + (arch === 'arm64' ? 'aarch-64' : 'x86-64') +
          ')" flags="EQ" ' + evr + '/>';
        const packageNode = (name,raw) => '<package type="rpm"><name>' + name + '</name><arch>' + archName +
          '</arch><version ' + evr + '/><checksum type="sha256" pkgid="YES">' + sha(raw) + '</checksum>' +
          '<size package="' + Buffer.byteLength(raw) + '"/><location href="packages/' + sha(raw) + '.rpm"/>' +
          '<format><rpm:requires>' + (name === 'branespace' ? requirement : '') + '</rpm:requires></format></package>';
        primary = '<metadata xmlns="http://linux.duke.edu/metadata/common" xmlns:rpm="http://linux.duke.edu/metadata/rpm" packages="2">' +
          packageNode(transactionHelper.name, helper) + packageNode('branespace',pkg) + '</metadata>';
      }
      await add(feed + 'packages/' + sha(pkg) + '.rpm', pkg, 'immutable');
      const metadata = gzipSync(primary), metadataPath = 'repodata/' + sha(metadata) + '-primary.xml.gz';
      await add(feed + metadataPath, metadata, 'immutable');
      const catalog = '<repomd xmlns="http://linux.duke.edu/metadata/repo"><data type="primary"><checksum type="sha256">' +
        sha(metadata) + '</checksum><open-checksum type="sha256">' + sha(primary) + '</open-checksum><location href="' +
        metadataPath + '"/><size>' + metadata.length + '</size><open-size>' + Buffer.byteLength(primary) + '</open-size></data></repomd>';
      await add(feed + 'repodata/repomd.xml', catalog, 'catalog');
      await add(feed + 'repodata/repomd.xml.asc', 'inert detached signature ' + feed, 'catalog');
    }
    const inventory = { mode: 'production-signing', channel: 'production', package: 'branespace',
      package_coordinates: { name: 'branespace', release_version: version, revision: 1,
        deb_version: version + '-1', rpm_version: version, rpm_release: revision },
      package_format: format, architecture: arch, archive_payload_verified: true, release_admission_executed: true,
      release_qualified: false, publication_eligible: false, uploaded: false, application_sha256: sha('app'),
      input_package_sha256: sha(pkg), compatibility_sha256: sha('fixture compatibility'),
      ...(distribution ? { [format === 'deb' ? 'apt_distribution' : 'dnf_distribution']: distribution } : {}),
      ...(transactionHelper ? { transaction_helper: transactionHelper, dnf4_library_sha256:sha('inert native library') } :
        { [format === 'deb' ? 'apt_hook_sha256' : 'dnf_plugin_sha256']: sha('fixture native ownership hook') }),
      fingerprint: pgp, objects };
    const repository = await local(linux + '/repository', json(inventory));
    const pins = { CHANNEL: 'production', BASE_URL: origin + '/downloads/linux/production', REPOSITORY_HOST: 'branespace.ai',
      KEY_FINGERPRINT: pgp, ARCHITECTURE: arch, APT_DISTRIBUTIONS: ubuntuAndCentos ? "'ubuntu/24.04 ubuntu/26.04'" : "'debian/13 ubuntu/24.04 ubuntu/26.04'",
      ...(ubuntuAndCentos ? { GENERIC_FEEDS: "''" } : {}),
      DNF_DISTRIBUTIONS: includeRhel && arch === 'x86_64' ? "'centos/10 rhel/10.3'" : 'centos/10',
      RELEASE_VERSION: version, DEB_VERSION: version + '-1',
      RPM_VERSION: version, RPM_RELEASE: revision, PACKAGE: 'branespace' };
    const installer = await local(linux + '/installer', readonly(pins),
      '/downloads/linux/production/install/' + version + '/' + arch + '/install.sh');
    platforms.push({ platform: 'linux', repository, public: join(root, linux, 'public'), installer, fingerprint: pgp });
  }
  const baseText = '{"schemaVersion":1,"files":[]}';
  const base = await local('base', baseText);
  const publicMap = () => JSON.stringify({ schemaVersion: 1, files: [...expectedFiles.values()].sort((a,b) => a.path.localeCompare(b.path)) });
  const advisoryOffers = [];
  if (includeAdvisories) {
    const nativeMap = await local('native-only-map',publicMap());
    for (const source of platforms.filter(row => row.platform === 'linux')) {
      const native = JSON.parse(await readFile(source.repository, 'utf8'));
      if (!native.apt_distribution && !native.dnf_distribution && !(portableAdvisory && native.architecture === 'x86_64')) continue;
      const offer = await addAdvisory(source, nativeMap);
      advisoryOffers.push(offer);
      expectedFiles.set(offer.coordinate, { path: offer.coordinate, ...fact(json(offer.expected)) });
    }
  }
  const sources = await local('sources', json({ schemaVersion: 1, platforms }));
  // The expected map here comes from the separately recorded input digests, without calling the publisher.
  const map = publicMap();
  const approval = json({ schemaVersion: 1, installRelease: '0.1.0/1', baseSha256: sha(baseText), mapSha256: sha(map) });
  const selection = await local('approved-selection', approval);
  const options = { sources, base, selection, 'selection-sha256': sha(approval), workspace: join(root, 'attempt') };
  return { root, platforms, options, map, expectedFiles, advisoryOffers, report, macProof };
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

test('sealed Mac owners publish distinct images and share a verified production advisory', async t => {
  const f = await fixture(t), old = f.platforms.find(row => row.platform === 'macos');
  const directory = join(f.root, 'brew'), prefix = '/downloads/0.1.0/macos-27.0.1/arm64/1/';
  await mkdir(directory, { mode: 0o700 });
  async function write(name, data) {
    const path = join(directory, name);
    await writeFile(path, data, { mode: 0o600 });
    return path;
  }
  const native = f.expectedFiles.get(prefix + 'Branespace.dmg');
  const brew = 'separate inert Homebrew-owned image';
  const managed = { path: prefix + 'homebrew/Branespace.dmg', ...fact(brew) };
  const lock = json({schema_id:'branespace.release_compatibility_lock.v1', schema_version:1, release:{version}});
  const profile = { architecture:'arm64', python:{implementation:'cpython',version:'3.14.5'},
    operating_system:{name:'macos',versions:{minimum:'27.0.1',maximum_exclusive:'28.0'}},
    service:{manager:'launchd',scope:'user-login'}, browser:{name:'safari',versions:{minimum:'27.0',maximum_exclusive:'28.0'},
      required_features:['eventsource','indexeddb','same-origin-fetch','webcrypto-ecdsa-p256']} };
  const record = json({schema_id:'branespace.web_shell_compatibility.v2', schema_version:2,
    core:{compatibility_lock_sha256:'sha256:'+sha(lock)}, envelope:{support_profile:profile,
      operating_system:{name:'macos',architecture:'arm64',version:'27.0.1'}}});
  const common = { compatibility:await write('compatibility',record), lock:await write('lock',lock), index:join(directory,'final-index') };
  const selection = [];
  for (const owner of ['direct', 'homebrew']) {
    const payload = owner === 'direct' ? native : managed;
    const notarized = owner === 'direct' ? f.macProof : {...f.macProof, image:fact(brew),
      submitted_image:fact('managed before stapling'), submitted_image_sha256:sha('managed before stapling')};
    const distribution = json({schema:'branespace.application_distribution.v1',origin,
      channel:'production',track:'stable',platform:'macos',architecture:'arm64',installation_owner:owner,
      version,revision:1,compatibility_sha256:'sha256:'+sha(record)});
    const pack = {schema:'branespace.macos_package_preparation.v1', notarization:'not_submitted',
      release_qualified:false, publication_eligible:false, distribution_sha256:sha(distribution), installation_owner:owner,
      image_sha256:notarized.submitted_image.sha256, image_size:notarized.submitted_image.size, signing:{team_id:team},
      release:{version,bundle_build:1,architecture:'arm64',compatibility_sha256:'sha256:'+sha(record),os_version:'27.0.1'},
      package_helper:{sha256:sha('inert signed helper'),size:18,mode:0o755}};
    const image = owner === 'direct' ? old.image : await write('managed-image',brew);
    selection.push({platform:'macos',owner,teamId:team,image,imageUrl:origin+payload.path,
      ...(owner==='direct'?{installer:old.installer}:{}), package:await write(owner+'-package',json(pack)),
      notarization:await write(owner+'-notary',json(notarized)),
      advisory:{...common,distribution:await write(owner+'-distribution',distribution)}});
  }
  const input = {schemaVersion:1,platforms:selection};
  const sources = await write('sources',json(input)), preview = join(directory,'preview');
  const sourceOptions = {sources,base:f.options.base,'install-release':'0.1.0/1'};
  await assert.rejects(previewQualifiedFiles({...sourceOptions,workspace:join(directory,'premature')}));
  const payloads = join(directory,'payloads');
  await previewQualifiedFiles({...sourceOptions,workspace:payloads,'preview-payloads':true});
  await assert.rejects(readFile(join(payloads,'selection.json')), {code:'ENOENT'});
  const mapped = await readFile(join(payloads,'APPLICATION_DOWNLOADS.json'),'utf8');
  let prior;
  for (const row of selection) {
    prior = prepareIndex(record,lock,mapped,{image:new URL(row.imageUrl).pathname,revision,track:'stable','macos-owner':row.owner},
      prior?.text,undefined,await readFile(row.advisory.distribution,'utf8'));
  }
  await write('final-index', prior.text);
  await previewQualifiedFiles({sources,base:f.options.base,'install-release':'0.1.0/1',workspace:preview});
  const privateSelection = join(preview,'selection.json'), local = await s3(t);
  const outcome = await storeQualifiedFiles({sources,base:f.options.base,selection:privateSelection,
    'selection-sha256':sha(await readFile(privateSelection)),workspace:join(directory,'attempt')},local.client);
  assert.equal(outcome.verifiedPaths,4);
  assert.deepEqual(JSON.parse(prior.text).releases.map(entry=>[entry.installation_owner,entry.package_version]),
    [['direct',null],['homebrew','0.1.0,1']]);
  await t.test('binds a newly qualified Mac revision 2 to its own sources at the original global revision', async () => {
    const nextRows = [];
    for (const row of selection) {
      const imageUrl = row.imageUrl.replace('/arm64/1/','/arm64/2/');
      const dist = json({...JSON.parse(await readFile(row.advisory.distribution,'utf8')),revision:2});
      const pack = JSON.parse(await readFile(row.package,'utf8'));
      pack.distribution_sha256=sha(dist); pack.release.bundle_build=2;
      const next = {...row,imageUrl,package:await write(row.owner+'-r2-package',json(pack)),advisory:{...common,
        index:join(directory,'r2-index'),distribution:await write(row.owner+'-r2-distribution',dist)}};
      if (row.installer) next.installer = await write('r2-script',(await readFile(row.installer,'utf8'))
        .replace(row.imageUrl,imageUrl).replace('BUNDLE_BUILD=1','BUNDLE_BUILD=2'));
      nextRows.push(next);
    }
    const inputs = json({schemaVersion:1,platforms:nextRows,desktopRevisions:{macos:2,windows:1}});
    const workspace=join(directory,'r2-payloads');
    await previewQualifiedFiles({...sourceOptions,sources:await write('r2-sources',inputs),workspace,'preview-payloads':true});
    const r2Map = await readFile(join(workspace,'APPLICATION_DOWNLOADS.json'),'utf8');
    let index;
    for (const row of nextRows) index = prepareIndex(record,lock,r2Map,{image:new URL(row.imageUrl).pathname,revision:'2',track:'stable','macos-owner':row.owner},
      index?.text,undefined,await readFile(row.advisory.distribution,'utf8'));
    await write('r2-index',index.text);
    const plan = await nativeFilePlan(inputs,'0.1.0/1');
    assert.deepEqual(plan.files.filter(item=>item.path.endsWith('.dmg')).map(item=>item.path),nextRows.map(row=>new URL(row.imageUrl).pathname));
    await assert.rejects(nativeFilePlan(json({schemaVersion:1,platforms:nextRows,desktopRevisions:{macos:1,windows:2}}),'0.1.0/1'));
  });
  for (const mismatch of [
    {package:selection[0].package}, {notarization:selection[0].notarization},
    {image:selection[0].image}, {imageUrl:selection[0].imageUrl},
    {advisory:{...selection[1].advisory,distribution:selection[0].advisory.distribution}},
  ]) {
    await assert.rejects(nativeFilePlan(json({...input,platforms:[selection[0],{...selection[1],...mismatch}]}),'0.1.0/1'));
  }
  const legacy = await write('legacy',json({...JSON.parse(await readFile(selection[1].package,'utf8')),installation_owner:undefined}));
  await assert.rejects(nativeFilePlan(json({...input,platforms:[{...selection[1],package:legacy}]}),'0.1.0/1'));
  assert.throws(()=>parseDownloadManifest(json({schemaVersion:1,files:[native,{...native,path:managed.path}]}),'production'));
  const changed = JSON.parse(prior.text);
  changed.releases[1].delivery = changed.releases[0].delivery;
  assert.throws(()=>parseUpdateIndex(json(changed),prior.path,'production',parseDownloadManifest(mapped,'production')));
});

async function windowsOwnerFixture(root, write, architecture, build, owners,
  { observedArchitecture = architecture, supportArchitecture = architecture, lockSchema = 'branespace.desktop_release_inputs.v1' } = {}) {
  const lock = json({schema_id:lockSchema, schema_version:1, release:{product:'branespace',version},
    observed_host:{operating_system:'windows',architecture:observedArchitecture}});
  const profile = {architecture:supportArchitecture,python:{implementation:'cpython',version:'3.14.8'},
    operating_system:{name:'windows',kind:'client',versions:{minimum:'10.0.22000',maximum_exclusive:'11.0'}},
    service:{manager:'task-scheduler',scope:'user-login'},browser:{name:'edge',versions:{minimum:'140.0',maximum_exclusive:'200.0'},
      required_features:['eventsource','indexeddb','same-origin-fetch','webcrypto-ecdsa-p256']}};
  const compatibility = json({schema_id:'branespace.web_shell_compatibility.v2',schema_version:2,
    core:{compatibility_lock_sha256:'sha256:'+sha(lock)},envelope:{support_profile:profile,
      operating_system:{name:'windows',architecture,version:'10.0.26100'}}});
  const shared = {lock:await write(join(root,'lock'),lock),compatibility:await write(join(root,'compatibility'),compatibility),
    index:join(root,'index')};
  const rows = [], manifests = [];
  const windowsPrefix = '/downloads/windows/production/' + version + '/' + architecture + '/' + build + '/';
  for (const owner of owners) {
    const managed = owner === 'chocolatey', payload = join(root,owner);
    await mkdir(payload,{mode:0o700});
    const distribution = json({schema:'branespace.application_distribution.v1',origin,channel:'production',track:'stable',
      platform:'windows',architecture,installation_owner:owner,version,revision:build,
      compatibility_sha256:'sha256:'+sha(compatibility),signer_sha256:[winPin]});
    const advisory = {...shared,distribution:await write(join(payload,'distribution'),distribution)};
    const archivePath = join(payload,'application.zip');
    execFileSync('/usr/bin/python3',['-I','-S','-B','-c',[
      'import sys,zipfile','with zipfile.ZipFile(sys.argv[1],"x",zipfile.ZIP_DEFLATED) as archive:',
      ' for name,path in zip(("distribution.json","release/shell-compatibility.json","release/compatibility-lock.json"),sys.argv[2:]):',
      '  archive.write(path,name)',
    ].join('\n'),archivePath,advisory.distribution,advisory.compatibility,advisory.lock]);
    const archive = await readFile(archivePath), installerBytes = 'inert Windows installer', cat = 'inert catalog for ' + owner;
    await write(join(payload,'BranespaceInstaller.exe'),installerBytes);
    await write(join(payload,'payload.cat'),cat);
    const manifest = json({schema:'branespace.windows_download.v1',version,architecture,compatibility_sha256:sha(compatibility),
      archive_sha256:sha(archive),archive_bytes:archive.length,installer_sha256:sha(installerBytes),installer_bytes:installerBytes.length});
    await write(join(payload,'payload.json'),manifest);
    manifests.push(manifest);
    const report = {schema:'branespace.windows_download_observation.v1',scope:'payload',qualified:false,verified:true,version,
      architecture,compatibility_sha256:sha(compatibility),archive_sha256:sha(archive),archive_bytes:archive.length,
      installer_sha256:sha(installerBytes),manifest_sha256:sha(manifest),catalog_sha256:sha(cat),
      catalog_signer_sha256:winPin,installer_signer_sha256:winPin};
    const url = origin + windowsPrefix + (managed ? 'chocolatey/' : '');
    const script = Object.entries({Channel:'production',BaseUrl:url.slice(0,-1),ExpectedVersion:version,ExpectedArchitecture:architecture,
      ExpectedCompatibilitySha256:sha(compatibility),ExpectedArchiveSha256:sha(archive)}).map(([k,v])=>"$"+k+"='"+v+"'\n").join('') +
      '[long]$ExpectedArchiveBytes='+archive.length+"\n$AllowedSignerSha256=@('"+winPin+"')\n";
    const row = {platform:'windows',owner,payload,signerSha256:[winPin],
      verification:await write(join(payload,'native-observation'),json(report)),advisory};
    if (managed) {
      row.installer = await write(join(payload,'script'),script);
      const recipe = 'inert observed signed package bytes';
      row.package = await write(join(payload,'branespace.'+version+'.'+build+'.nupkg'),recipe);
      row.packageVerification = await write(join(payload,'package-observation'),json({
        schema:'branespace.chocolatey_package_observation.v1',qualified:false,verified:true,version,revision:build,package_version:version+'.'+build,
        package_sha256:sha(recipe),package_bytes:recipe.length,allowed_signer_sha256:[winPin],compatibility_sha256:sha(compatibility),
        manifest_sha256:sha(manifest),bootstrap_sha256:sha(script),bootstrap_bytes:Buffer.byteLength(script)}));
    } else {
      const { signed, verification } = bootstrapFixture(script);
      row.installer = await write(join(payload,'script'),signed);
      row.unsignedInstaller = await write(join(payload,'unsigned-script'),script);
      row.bootstrapVerification = await write(join(payload,'bootstrap-observation'),json(verification));
    }
    rows.push(row);
  }
  return { rows, manifests, shared, compatibility, lock, windowsPrefix };
}

test('production Windows direct and Chocolatey use their own sealed archives, reviewed recipe and complete stored offers', async t => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'brane-windows-owner-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  async function write(path, bytes) {
    await writeFile(path,bytes,{mode:0o600});
    return path;
  }
  const { rows, manifests, shared, compatibility, lock, windowsPrefix } = await windowsOwnerFixture(root, write, 'x86_64', 1, ['direct','chocolatey']);
  const sources = await write(join(root,'sources'),json({schemaVersion:1,platforms:rows}));
  const options = {sources,base:await write(join(root,'base'),'{"schemaVersion":1,"files":[]}'),'install-release':'0.1.0/1'};
  const payloads = join(root,'payloads');
  await previewQualifiedFiles({...options,'preview-payloads':true,workspace:payloads});
  const mapped = await readFile(join(payloads,'APPLICATION_DOWNLOADS.json'),'utf8');
  let offer;
  for (const [i,row] of rows.entries()) {
    offer = prepareIndex(compatibility,lock,mapped,{track:'stable',revision,'windows-owner':row.owner},
      offer?.text,manifests[i],await readFile(row.advisory.distribution,'utf8'));
  }
  await write(shared.index,offer.text);
  const preview = join(root,'reviewed');
  await previewQualifiedFiles({...options,workspace:preview});
  const selection=join(preview,'selection.json'), store=await s3(t);
  const outcome=await storeQualifiedFiles({...options,selection,'selection-sha256':sha(await readFile(selection)),workspace:join(root,'store')},store.client);
  assert.equal(outcome.verifiedPaths,11);
  await t.test('adds a verified graphical Setup only for its two published Windows deliveries', async () => {
    const [direct, managed] = rows;
    const delivery = { ...direct };
    delete delivery.owner;
    delete delivery.advisory;
    const unsigned = await write(join(root, 'unsigned-setup'), 'inert prepared x64 setup');
    const file = await write(join(root, 'signed-setup'), 'longer inert timestamped x64 setup');
    const observation = {
      architecture:'x86_64', schema:'branespace.windows_setup_signature.v1', verified:true, timestamped:true,
      version, revision:1, signer_sha256:winPin,
      direct_manifest_sha256:sha(await readFile(join(direct.payload, 'payload.json'))),
      package_sha256:sha(await readFile(managed.package)),
      unsigned_sha256:sha(await readFile(unsigned)), unsigned_bytes:(await readFile(unsigned)).length,
      signed_sha256:sha(await readFile(file)), signed_bytes:(await readFile(file)).length,
    };
    const verification = await write(join(root, 'setup-readback'), json(observation));
    const setup = { file, unsigned, verification };
    const input = row => json({ schemaVersion:1, platforms:[{...row, setup}] });
    const plan = await nativeFilePlan(input(delivery), '0.1.0/1', mapped);
    const result = productionPublicationPlan(json(plan), mapped);
    const active = parseDownloadManifest(mapped, 'production');
    const additions = result.candidate.files.filter(entry => !active.has(entry.path));
    assert.deepEqual(additions, [{ path:windowsPrefix + 'BranespaceSetup.exe', ...fact(await readFile(file)) }]);
    const withFirst = json(result.candidate);
    const revisedObservation = { ...observation, setup_revision:2 };
    await write(verification, json(revisedObservation));
    const secondInput = n => json({ schemaVersion:1, platforms:[{...delivery, setup:{...setup, setupRevision:n}}] });
    const secondPlan = await nativeFilePlan(secondInput(2), '0.1.0/1', withFirst);
    const secondFiles = productionPublicationPlan(json(secondPlan), withFirst).candidate.files;
    assert.deepEqual(secondFiles.filter(row => row.path.endsWith('/BranespaceSetup.exe')),
      [...additions, { path:windowsPrefix + 'setup/2/BranespaceSetup.exe', ...fact(await readFile(file)) }]);
    for (const invalid of [0, 1, 3, 10000, '2']) {
      await assert.rejects(nativeFilePlan(secondInput(invalid), '0.1.0/1', withFirst), /windows_graphical_setup_differs/);
    }
    await write(verification, json(observation));
    await assert.rejects(nativeFilePlan(input(delivery), '0.1.0/1'), /windows_graphical_setup_differs/);
    await assert.rejects(nativeFilePlan(input(managed), '0.1.0/1', mapped), /unexpected_native_input_fields/);
    for (const change of [{revision:2}, {signer_sha256:'d'.repeat(64)}, {timestamped:false},
      {direct_manifest_sha256:sha('unrelated')}, {package_sha256:sha('other')}, {unsigned_sha256:sha('other')}, {signed_bytes:100}]) {
      await write(verification, json({...observation, ...change}));
      await assert.rejects(nativeFilePlan(input(delivery), '0.1.0/1', mapped), /windows_graphical_setup_differs/);
    }
  });
  await t.test('verifies a newly qualified Windows offer with a previously published Mac revision before approving the two aliases', async () => {
    const pair = { macos: 2, windows: 1 };
    const macRoot = '/downloads/0.1.0/macos-27.0.1/arm64/2/';
    const macIndex = '/downloads/updates/v1/stable/macos/arm64.json';
    const image = Buffer.from('retained Mac revision 2 disk image');
    const support = { architecture:'arm64',python:{implementation:'cpython',version:'3.14.5'},
      operating_system:{name:'macos',versions:{minimum:'27.0.1',maximum_exclusive:'28.0'}},service:{manager:'launchd',scope:'user-login'},
      browser:{name:'safari',versions:{minimum:'27.0',maximum_exclusive:'28.0'},
        required_features:['eventsource','indexeddb','same-origin-fetch','webcrypto-ecdsa-p256']} };
    const entry = { installation_owner:'direct',version,revision:2,package_version:null,compatibility_sha256:'sha256:'+sha('retained compatibility'),
      support_profile:support,delivery:{path:macRoot+'Branespace.dmg',sha256:'sha256:'+sha(image),bytes:image.length} };
    const advisory = {schema:'branespace.application_updates.v1',channel:'production',track:'stable',platform:'macos',architecture:'arm64',releases:[entry]};
    async function retainedBase(name, index) {
      const files=[];
      for (const [path,bytes] of [[macRoot+'Branespace.dmg',image],[macRoot+'install.sh',Buffer.from('retained Mac revision 2 bootstrap')],
        [macIndex,Buffer.from(json(index))]]) {
        files.push({path,...fact(bytes)});store.data.set(sha(bytes),bytes);
      }
      return write(join(root,name),json({schemaVersion:1,files}));
    }
    const sources = await write(join(root,'split-sources'),json({schemaVersion:1,platforms:rows,desktopRevisions:pair}));
    const base = await retainedBase('retained-mac-base',advisory);
    const split = {...options,base,sources};
    const preview = join(root,'split-preview');
    await previewQualifiedFiles({...split,workspace:preview});
    const selection = join(preview,'selection.json'), doc = await readFile(selection);
    assert.deepEqual(JSON.parse(doc),{schemaVersion:2,installRelease:'0.1.0/1',desktopRevisions:pair,baseSha256:sha(await readFile(base)),
      mapSha256:sha(await readFile(join(preview,'APPLICATION_DOWNLOADS.json')))});
    const storeOptions = {...split,selection,'selection-sha256':sha(doc),workspace:join(root,'split-store')};
    const receipt = await storeQualifiedFiles(storeOptions,store.client);
    assert.deepEqual(receipt.desktopRevisions,pair); assert.equal(receipt.verifiedPaths,14);
    assert.equal(receipt.mapSha256,JSON.parse(doc).mapSha256);
    const requests = store.requested.length;
    const substituted = await write(join(root,'swapped-selection'),json({...JSON.parse(doc),desktopRevisions:{macos:1,windows:2}}));
    await assert.rejects(storeQualifiedFiles({...storeOptions,selection:substituted,'selection-sha256':sha(await readFile(substituted))},store.client),/qualification_desktop_selection_differs/);
    await assert.rejects(previewQualifiedFiles({...split,base:options.base,workspace:join(root,'missing-index')}),/selected_desktop_advisory_missing/);
    const wrongWin = await write(join(root,'newer-windows'),json({schemaVersion:1,platforms:rows,desktopRevisions:{macos:2,windows:2}}));
    await assert.rejects(previewQualifiedFiles({...split,sources:wrongWin,workspace:join(root,'missing-windows')}));
    assert.equal(store.requested.length,requests);
    const badBase = await retainedBase('unbound-mac-base',{...advisory,releases:[]});
    const badPreview = join(root,'bad-split-preview'), badStore = join(root,'bad-split-store');
    await previewQualifiedFiles({...split,base:badBase,workspace:badPreview});
    const badSelection=join(badPreview,'selection.json');
    await assert.rejects(storeQualifiedFiles({...split,base:badBase,selection:badSelection,'selection-sha256':sha(await readFile(badSelection)),workspace:badStore},store.client),/production_upload_stopped/);
    await assert.rejects(readFile(join(badStore,'result.json')), {code:'ENOENT'});
  });
  await t.test('adds only an explicitly selected native Windows Arm64 direct release and verifies its retained companions', async () => {
    const revisions = { macos: 2, windows: 1, windowsArm64: 4 };
    const base = join(root, 'split-store', 'APPLICATION_DOWNLOADS.json');
    const armRoot = join(root, 'arm');
    await mkdir(armRoot, { mode: 0o700 });
    const arm = await windowsOwnerFixture(armRoot, write, 'arm64', 4, ['direct']);
    const [direct] = arm.rows;
    const doc = { schemaVersion: 1, desktopRevisions: revisions, platforms: [direct] };
    const sources = await write(join(armRoot, 'source'), json(doc));
    const armOptions = { ...options, base, sources };
    const payloads = join(armRoot, 'payloads');
    await previewQualifiedFiles({ ...armOptions, 'preview-payloads': true, workspace: payloads });
    const payloadMap = await readFile(join(payloads, 'APPLICATION_DOWNLOADS.json'), 'utf8');
    const built = prepareIndex(arm.compatibility, arm.lock, payloadMap, {track:'stable', revision:'4', 'windows-owner':'direct'},
      undefined, arm.manifests[0], await readFile(direct.advisory.distribution, 'utf8'));
    assert.equal(built.path, '/downloads/updates/v1/stable/windows/arm64.json');
    await write(arm.shared.index, built.text);
    async function previewAndStore(name, options) {
      const workspace = join(armRoot, name + '-preview');
      await previewQualifiedFiles({ ...options, workspace });
      const selection = join(workspace, 'selection.json');
      return storeQualifiedFiles({ ...options, selection, 'selection-sha256': sha(await readFile(selection)),
        workspace:join(armRoot, name + '-store') }, store.client);
    }
    const completed = await previewAndStore('arm', armOptions);
    assert.deepEqual(completed.desktopRevisions, revisions);
    const mapPath = join(armRoot, 'arm-store', 'APPLICATION_DOWNLOADS.json');
    const map = JSON.parse(await readFile(mapPath));
    const prior = JSON.parse(await readFile(base));
    assert.deepEqual(map.files.filter(row => prior.files.some(held => held.path === row.path)), prior.files);
    assert.deepEqual(map.files.filter(row => !prior.files.some(held => held.path === row.path)).map(row => row.path).sort(),
      [built.path, ...['install.ps1','application.zip','BranespaceInstaller.exe','payload.cat','payload.json'].map(name => arm.windowsPrefix + name)].sort());
    const selection = JSON.parse(await readFile(join(armRoot, 'arm-store', 'selection.json')));
    const pair = { macos:revisions.macos, windows:revisions.windows };
    for (const changed of [pair, { ...revisions, windowsArm64: 5 }]) {
      const wrong = await write(join(armRoot, 'wrong-selection'), json({ ...selection, desktopRevisions: changed }));
      await assert.rejects(storeQualifiedFiles({ ...armOptions, selection:wrong, 'selection-sha256':sha(await readFile(wrong)),
        workspace:join(armRoot, 'wrong-store') }, store.client), /qualification_desktop_selection_differs/);
    }
    const payloadPlan = async (input) => nativeReleaseInputs(json(input), options['install-release'], await readFile(base,'utf8'), {payloadsOnly:true});
    const legacyRow = ({owner, advisory, ...row}) => row;
    for (const input of [{ ...doc, desktopRevisions:pair }, { schemaVersion:1, platforms:[direct] },
      { ...doc, platforms:[legacyRow(direct)] }, { ...doc, platforms:[{ ...rows[1], verification:direct.verification }] }]) {
      await assert.rejects(payloadPlan(input), /explicit_windows_arm64_direct_selection_required/);
    }
    await assert.rejects(payloadPlan({ ...doc, platforms:[{ ...direct, verification:rows[0].verification }] }), /windows_verification_observation_differs/);
    await assert.rejects(payloadPlan({ ...doc, desktopRevisions:{ ...revisions, windowsArm64:3 } }), /windows_installer_pins_differ/);
    await assert.rejects(payloadPlan({ ...doc, platforms:[{ ...direct, advisory:{...direct.advisory,distribution:rows[0].advisory.distribution} }] }),
      /windows_protected_distribution_differs/);
    for (const [name, properties] of [['wrong-host', {observedArchitecture:'x86_64'}], ['wrong-profile', {supportArchitecture:'x86_64'}],
      ['generic-lock', {lockSchema:'branespace.release_compatibility_lock.v1'}]]) {
      const path = join(armRoot, name);
      await mkdir(path, {mode:0o700});
      const invalid = await windowsOwnerFixture(path, write, 'arm64', 4, ['direct'], properties);
      await assert.rejects(payloadPlan({ ...doc, platforms:invalid.rows }), /windows_arm64_native_inputs_differ/);
    }
    const heldSources = await write(join(armRoot, 'held-source'), json({...doc, platforms:[legacyRow(rows[0])]}));
    const held = { ...options, base:mapPath, sources:heldSources };
    assert.deepEqual((await previewAndStore('held', held)).desktopRevisions, revisions);
    for (const path of [built.path, ...['install.ps1','application.zip','BranespaceInstaller.exe','payload.cat','payload.json'].map(n => arm.windowsPrefix+n)]) {
      const without = await write(join(armRoot,'incomplete'), json({...map, files:map.files.filter(row => row.path !== path)}));
      await assert.rejects(previewQualifiedFiles({...held, base:without, workspace:join(armRoot,'incomplete-preview')}),
        /selected_desktop_advisory_missing|selected_windows_arm64_direct_files_missing/);
    }
    const wrongIndex = JSON.parse(built.text);
    wrongIndex.releases[0].compatibility_sha256 = 'sha256:' + sha('another Windows build');
    for (const [name, path, bytes] of [
      ['empty-index', built.path, json({...wrongIndex, releases:[]})],
      ['wrong-index', built.path, json(wrongIndex)],
      ['wrong-archive', arm.windowsPrefix+'application.zip', 'unrelated archive'],
      ['wrong-exe', arm.windowsPrefix+'BranespaceInstaller.exe', 'unrelated installer'],
    ]) {
      const body = Buffer.from(bytes);
      store.data.set(sha(body), body);
      const changed = await write(join(armRoot,name), json({...map, files:map.files.map(row => row.path === path ? {path,...fact(body)} : row)}));
      await assert.rejects(previewAndStore(name, {...held,base:changed}), /production_upload_stopped/);
      await assert.rejects(readFile(join(armRoot,name+'-store','result.json')), {code:'ENOENT'});
    }
  });
  const mapText=await readFile(join(root,'store','APPLICATION_DOWNLOADS.json'),'utf8');
  const map=parseDownloadManifest(mapText,'production'), prefix=windowsPrefix+'chocolatey/';
  const object = (key, body) => {
    const bytes = store.data.get(key.slice(7));
    return bytes && { size:bytes.length,checksums:{sha256:Uint8Array.from(Buffer.from(sha(bytes),'hex')).buffer},
      ...(body ? { body:new Response(bytes).body } : {}) };
  };
  const env = { APPLICATION_DOWNLOADS:mapText, APPLICATION_RELEASE_CHANNEL:'production',
    APPLICATION_RELEASES:{get:key=>object(key,true),head:key=>object(key,false)} };
  assert.deepEqual(JSON.parse(offer.text).releases.map(r=>[r.installation_owner,r.package_version,r.delivery.path]),
    [['direct',null,windowsPrefix+'payload.json'],['chocolatey','0.1.0.1',prefix+'branespace.0.1.0.1.nupkg']]);
  for (const name of ['application.zip','BranespaceInstaller.exe','payload.cat','payload.json','branespace.0.1.0.1.nupkg']) {
    const item=map.get(prefix+name); assert.ok(item); assert.equal(sha(store.data.get(item.sha256)),item.sha256);
    for (const method of ['GET','HEAD']) {
      const reply = await applicationDownload(new Request(origin+prefix+name,{method}),env);
      assert.equal(reply.status,200);
      assert.equal(reply.headers.get('etag'),'"sha256:'+item.sha256+'"');
      if (method === 'GET') assert.equal(sha(Buffer.from(await reply.arrayBuffer())),item.sha256);
      else assert.equal(await reply.text(),'');
    }
  }
  assert.equal(map.has(prefix+'install.ps1'),false);
  const [direct,managed]=rows;
  const observed = JSON.parse(await readFile(direct.bootstrapVerification,'utf8'));
  for (const method of ['HEAD', 'GET']) {
    const reply = await applicationDownload(new Request(origin+windowsPrefix+'install.ps1',{method}),env);
    assert.equal(reply.status,200);
    assert.equal(reply.headers.get('etag'),'"sha256:'+observed.signed_sha256+'"');
    assert.equal((await reply.arrayBuffer()).byteLength,method==='HEAD'?0:observed.signed_bytes);
  }
  for (const change of [{installer:direct.unsignedInstaller},{unsignedInstaller:direct.installer},
    {bootstrapVerification:direct.verification},{bootstrapVerification:managed.packageVerification}]) {
    await assert.rejects(nativeFilePlan(json({schemaVersion:1,platforms:[{...direct,...change}]}),'0.1.0/1'));
  }
  for (const change of [{signer_sha256:'c'.repeat(64)},{unsigned_sha256:'b'.repeat(64)},
    {signed_sha256:'a'.repeat(64)},{timestamped:false},{verified:false},{signed_bytes:1}]) {
    const bootstrapVerification = await write(join(root,'changed-script-observation'),json({...observed,...change}));
    await assert.rejects(nativeFilePlan(json({schemaVersion:1,platforms:[{...direct,bootstrapVerification}]}),'0.1.0/1'));
  }
  for (const change of [{payload:direct.payload},{verification:direct.verification},{installer:direct.installer},
    {packageVerification:direct.verification},{signerSha256:['d'.repeat(64)]},{owner:'direct'},
    {advisory:{...managed.advisory,distribution:direct.advisory.distribution}}]) {
    await assert.rejects(nativeFilePlan(json({schemaVersion:1,platforms:[{...managed,...change}]}),'0.1.0/1'));
  }
  await writeFile(managed.advisory.distribution,(await readFile(managed.advisory.distribution,'utf8'))+' ');
  await assert.rejects(nativeFilePlan(json({schemaVersion:1,platforms:[managed]}),'0.1.0/1'));
  const missing=new Map(map); missing.delete(prefix+'payload.cat');
  assert.throws(()=>parseUpdateIndex(offer.text,offer.path,'production',missing));
  store.data.delete(map.get(prefix+'payload.cat').sha256);
  for (const method of ['GET','HEAD']) {
    const reply = await applicationDownload(new Request(origin+offer.path,{method}),env);
    assert.equal(reply.status,503);
  }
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

test('Linux publishes exactly the selected scoped and portable feeds for each architecture', async t => {
  const f = await fixture(t, { includeAdvisories: false, includeRhel: true });
  const rows = [];
  for (const row of f.platforms.filter(item => item.platform === 'linux')) {
    const report = JSON.parse(await readFile(row.repository, 'utf8'));
    rows.push({ row, arch: report.architecture, distro: report.apt_distribution ?? report.dnf_distribution ?? 'dnf5' });
  }
  const installer = join(f.root, 'selected-linux-installer');
  async function select(names, apt, dnf, generic, architecture = 'arm64') {
    const candidates = rows.filter(row => row.arch === architecture);
    const base = await readFile(candidates[0].row.installer, 'utf8');
    let script = base.replace(/^readonly APT_DISTRIBUTIONS=.*$/m, 'readonly APT_DISTRIBUTIONS=' + apt)
      .replace(/^readonly DNF_DISTRIBUTIONS=.*$/m, 'readonly DNF_DISTRIBUTIONS=' + dnf)
      .replace(/^readonly GENERIC_FEEDS=.*\n/gm, '');
    if (generic !== null) script += 'readonly GENERIC_FEEDS=' + generic + '\n';
    await writeFile(installer, script, { mode: 0o600 });
    const platforms = candidates.filter(({ distro }) => names.includes(distro)).map(({ row }) => ({ ...row, installer }));
    return nativeFilePlan(json({ schemaVersion: 1, platforms }), '0.1.0/1');
  }
  const empty = "''";
  for (const [names, apt, dnf, generic] of [
    [['ubuntu/24.04', 'centos/10'], 'ubuntu/24.04', 'centos/10', empty],
    [['ubuntu/24.04'], 'ubuntu/24.04', empty, empty],
    [['centos/10'], empty, 'centos/10', empty],
    [['dnf5'], empty, empty, 'dnf5'],
    [['centos/10', 'dnf5'], empty, 'centos/10', 'dnf5'],
    [['ubuntu/24.04', 'dnf5'], 'ubuntu/24.04', empty, null],
  ]) assert.ok((await select(names, apt, dnf, generic)).files.length);
  for (const [names, apt, dnf, generic] of [
    [['ubuntu/24.04'], 'ubuntu/24.04', empty, 'dnf5'],
    [['ubuntu/24.04'], 'ubuntu/24.04', empty, null],
    [['centos/10'], empty, 'centos/10', 'apt'],
    [['dnf5'], empty, empty, empty],
    [['ubuntu/24.04'], 'ubuntu/24.04', empty, 'apt'],
    [['dnf5'], empty, empty, "'dnf5 dnf5'"],
  ]) await assert.rejects(select(names, apt, dnf, generic), /installer_(distribution|generic_feeds)/);
  for (const [names, dnf] of [[['rhel/10.3'], 'rhel/10.3'], [['centos/10', 'rhel/10.3'], "'centos/10 rhel/10.3'"]]) {
    assert.ok((await select(names, empty, dnf, empty, 'x86_64')).files.length);
  }
  await assert.rejects(select(['centos/10'], empty, "'centos/10 rhel/10.3'", empty, 'x86_64'), /each_installer_distribution/);
  await assert.rejects(select(['centos/10'], empty, "'centos/10 rhel/10.3'", empty, 'arm64'), /invalid_installer_distributions/);
});

test('APT distro records bind their own archive, current signed catalog and both immutable package indexes', async t => {
  const f = await fixture(t);
  const sources = await readFile(f.options.sources, 'utf8');
  const ubuntu = f.platforms.find(row => row.repository?.includes('ubuntu/24.04'));
  const original = JSON.parse(await readFile(ubuntu.repository, 'utf8'));
  const conflicting = join(f.root, 'conflicting-native-report');
  await writeFile(conflicting, json({ ...original, compatibility_sha256: sha('unrelated application') }), {mode:0o600});
  const repeated = JSON.parse(sources);
  repeated.platforms.push({ ...ubuntu, repository: conflicting });
  await assert.rejects(nativeFilePlan(json(repeated), '0.1.0/1'), /native_sources_disagree_on_scoped_offer/);
  const missingFeed = JSON.parse(sources);
  missingFeed.platforms = missingFeed.platforms.filter(row => row.repository !== ubuntu.repository);
  await assert.rejects(nativeFilePlan(json(missingFeed), '0.1.0/1'), /each_installer_distribution/);
  async function withReport(value, pattern) {
    await writeFile(ubuntu.repository, json(value));
    await assert.rejects(nativeFilePlan(sources, '0.1.0/1'),pattern);
    await writeFile(ubuntu.repository, json(original));
  }
  await withReport({ ...original, apt_distribution: 'ubuntu/26.04' }, /inventory/);
  await withReport({ ...original, apt_distribution: 'ubuntu/99.99' }, /distribution/);
  const legacy = { ...original };
  delete legacy.apt_distribution;
  await withReport(legacy, /unexpected_apt_distribution/);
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

async function addAdvisory(source, nativeMap) {
  const root = dirname(source.repository);
  async function control(name, content) {
    const path = join(root, name);
    await writeFile(path, content, { mode: 0o600 });
    return path;
  }
  const report = JSON.parse(await readFile(source.repository, 'utf8'));
  const architecture = report.architecture;
  const owner = report.package_format === 'deb' ? 'apt' : 'dnf';
  const distro = report.apt_distribution ?? report.dnf_distribution;
  const nativeDesktop = owner === 'dnf' && distro !== undefined;
  const lock = json(nativeDesktop ? { schema_id: 'branespace.desktop_release_inputs.v1', schema_version: 1,
    release: { product: 'branespace', version }, source_pins: { core: { repository_id: 'branespace', commit: 'a'.repeat(40) } },
    artifacts: Object.fromEntries(['core_wheel','runtime_preparation','dependency_lock','starter_inventory'].map(
      name => [name, { sha256: 'sha256:' + sha(name) }])),
    observed_host: { operating_system: 'linux', operating_system_version: '6.12.1', architecture,
      python_implementation: 'CPython', python_version: '3.14.0', libc_family: 'glibc', libc_version: '2.39',
      windows_kind: '', systemd_version: 256 } } :
    { schema_id: 'branespace.release_compatibility_lock.v1', schema_version: 1, release: { version } });
  const profile = { architecture, python: { implementation: 'cpython', version: '3.14.0' },
    operating_system: { name: 'linux', versions: { minimum: '6.12', maximum_exclusive: '7.0' },
      libc: { family: 'glibc', minimum: '2.39' } }, service: { manager: 'systemd', scope: 'user-login', minimum: 256 },
    browser: { name: 'firefox', versions: { minimum: '140.0', maximum_exclusive: '200.0' },
      required_features: ['eventsource','indexeddb','same-origin-fetch','webcrypto-ecdsa-p256'] } };
  const compatibility = json({ schema_id: 'branespace.web_shell_compatibility.v2', schema_version: 2,
    core: { compatibility_lock_sha256: 'sha256:' + sha(lock) }, envelope: { support_profile: profile,
      operating_system: { name: 'linux', version: '6.12.1', architecture: architecture === 'arm64' ? 'aarch64' : architecture } } });
  report.compatibility_sha256 = sha(compatibility);
  await writeFile(source.repository, json(report));
  const distribution = { schema: 'branespace.application_distribution.v1', origin, channel: 'production', track: 'stable',
    platform: 'linux', architecture, installation_owner: owner, version, revision: 1, compatibility_sha256: 'sha256:' + sha(compatibility),
    ...(distro === undefined ? {} : { linux_distribution: distro }) };
  const inputs = { lock: await control('lock.json', lock), compatibility: await control('compatibility.json', compatibility),
    distribution: await control('distribution.json', json(distribution)) };
  const workspace = join(root,'advisory-preview');
  const result = await prepareUpdateIndex({ lock: inputs.lock, compatibility: inputs.compatibility,
    'production-distribution': inputs.distribution, 'linux-repository': source.repository, map: nativeMap,
    track: 'stable', revision, workspace });
  const coordinate = '/downloads/updates/v1/stable/linux/' + (distro ? owner + '/' + distro + '/' : '') + architecture + '.json';
  assert.equal(result.path, coordinate);
  assert.equal(result.uploaded, false);
  const pkg = report.objects.find(row => row.path.endsWith('.' + report.package_format) && row.sha256 !== report.transaction_helper?.signed_package_sha256);
  const expected = { schema: 'branespace.application_updates.v1', channel: 'production', track: 'stable', platform: 'linux',
    architecture, ...(distro === undefined ? {} : { linux_distribution: distro }),
    releases: [{ version, revision: 1, compatibility_sha256: distribution.compatibility_sha256,
      support_profile: profile, installation_owner: owner, delivery: { path: '/downloads/linux/' + pkg.path,
        sha256: 'sha256:' + pkg.sha256, bytes: pkg.size }, package_version: '0.1.0-1' }] };
  const index = join(workspace,'index.json');
  assert.equal(await readFile(index,'utf8'),json(expected));
  source.advisory = { ...inputs, index };
  return { source, coordinate, expected, distribution };
}

test('fresh production APT, CentOS and RHEL DNF 4, and portable DNF5 advisories survive R2 readback', async t => {
  const f = await fixture(t, { portableAdvisory: true, includeRhel: true }), local = await s3(t);
  const selected = ['linux/deb/ubuntu/24.04/arm64','linux/rpm/centos/10/x86_64','linux/rpm/x86_64','linux/rpm/rhel/10.3/x86_64'];
  const offers = selected.map(name => f.advisoryOffers.find(offer => offer.source.repository.endsWith(name + '/repository')));
  const mapText = JSON.stringify({ schemaVersion: 1, files: [...f.expectedFiles.values()].sort((a,b) => a.path.localeCompare(b.path)) });
  await writeFile(f.options.sources, json({ schemaVersion:1, platforms:f.platforms }));
  const approved = json({schemaVersion:1, installRelease:'0.1.0/1', baseSha256:sha(await readFile(f.options.base)), mapSha256:sha(mapText)});
  await writeFile(f.options.selection,approved);
  const stored = await storeQualifiedFiles({...f.options, 'selection-sha256':sha(approved)}, local.client);
  assert.equal(stored.mapSha256, sha(mapText));
  const map = parseDownloadManifest(mapText,'production');
  function fromStore(key,body) {
    const bytes = local.data.get(key.slice(7));
    return bytes && {size:bytes.length,checksums:{sha256:Uint8Array.from(Buffer.from(sha(bytes),'hex')).buffer},
      ...(body ? {body:new Response(bytes).body} : {})};
  }
  const env={APPLICATION_DOWNLOADS:mapText,APPLICATION_RELEASE_CHANNEL:'production',
    APPLICATION_RELEASES:{get:key=>fromStore(key,true),head:key=>fromStore(key,false)}};
  for (const {coordinate, expected} of offers) {
    for (const method of ['GET','HEAD']) {
      const reply = await applicationDownload(new Request(origin + coordinate,{method}),env);
      assert.equal(reply.status,200);
      assert.equal(reply.headers.get('etag'),'"sha256:' + sha(json(expected)) + '"');
      assert.equal(await reply.text(),method === 'GET' ? json(expected) : '');
    }
  }
  const [ubuntu, centos, portable, rhel] = offers;
  assert.throws(() => parseUpdateIndex(json(centos.expected), rhel.coordinate, 'production', map));
  assert.throws(() => parseUpdateIndex(json(rhel.expected), centos.coordinate, 'production', map));
  const rhelRpm = map.get(rhel.expected.releases[0].delivery.path);
  const wrongPath = rhelRpm.path.replace('rhel/10.3', 'centos/10');
  const mixed = new Map(map);
  mixed.set(wrongPath, { ...rhelRpm, path: wrongPath });
  assert.throws(() => parseUpdateIndex(json(rhel.expected), rhel.coordinate, 'production', mixed), /different native feed/);
  const centosReport = JSON.parse(await readFile(centos.source.repository,'utf8'));
  const companion = centosReport.transaction_helper.signed_package_sha256, saved = local.data.get(companion);
  local.data.delete(companion);
  for (const method of ['GET', 'HEAD']) {
    const reply = await applicationDownload(new Request(origin + centos.coordinate,{method}),env);
    assert.equal(reply.status,503);
  }
  local.data.set(companion,saved);
  const unchangedSources = join(f.root, 'unchanged-native-sources'), currentMap = join(f.root, 'active-download-map');
  await writeFile(currentMap, mapText, { mode: 0o600 });
  await writeFile(unchangedSources, json({ schemaVersion: 1, platforms: f.platforms.map(({advisory, ...row}) => row) }), { mode: 0o600 });
  async function useActiveMap(baseText, workspace) {
    await writeFile(currentMap, baseText);
    const approved = json({schemaVersion:1, installRelease:'0.1.0/1', baseSha256:sha(baseText), mapSha256:sha(baseText)});
    const selection = join(f.root, workspace + '-selection');
    await writeFile(selection, approved, { mode: 0o600 });
    return storeQualifiedFiles({ sources:unchangedSources, base:currentMap, selection, 'selection-sha256':sha(approved),
      workspace:join(f.root,workspace) },local.client);
  }
  assert.equal((await useActiveMap(mapText, 'retained-advisories')).mapSha256, stored.mapSha256);
  const incomplete = JSON.parse(mapText), historic = json({...ubuntu.expected, releases: []});
  Object.assign(incomplete.files.find(row=>row.path===ubuntu.coordinate),fact(historic));
  local.data.set(sha(historic),Buffer.from(historic));
  await assert.rejects(useActiveMap(JSON.stringify(incomplete),'missing-current-offer'),/inspect_receipts/);
  await assert.rejects(readFile(join(f.root,'missing-current-offer','result.json')),{code:'ENOENT'});
  const otherHost = JSON.parse(await readFile(centos.source.advisory.lock, 'utf8'));
  otherHost.observed_host.architecture = 'arm64';
  const record = JSON.parse(await readFile(centos.source.advisory.compatibility,'utf8'));
  record.core.compatibility_lock_sha256 = 'sha256:' + sha(json(otherHost));
  const observed = JSON.parse(await readFile(centos.source.repository,'utf8'));
  observed.compatibility_sha256 = sha(json(record));
  assert.throws(() => prepareIndex(json(record),json(otherHost),mapText,{track:'stable',revision},undefined,
    json(observed),json({...centos.distribution,compatibility_sha256:'sha256:'+observed.compatibility_sha256})),
    {code:'release_records_differ'});
  for (const edit of [doc => { delete doc.linux_distribution; }, doc => { doc.linux_distribution = 'ubuntu/26.04'; },
    doc => { doc.releases[0].installation_owner='dnf'; },
    doc => { doc.releases[0].delivery.path=doc.releases[0].delivery.path.replace('ubuntu/24.04','ubuntu/26.04'); }]) {
    const changed=structuredClone(ubuntu.expected);
    edit(changed);
    assert.throws(()=>parseUpdateIndex(json(changed),ubuntu.coordinate,'production',map));
  }
  assert.throws(()=>parseUpdateIndex(json(centos.expected),portable.coordinate,'production',map));
  assert.throws(()=>parseUpdateIndex(json(portable.expected),centos.coordinate,'production',map));
  assert.throws(()=>parseUpdateIndex(json(centos.expected),centos.coordinate.replace('centos/10','rhel/10'),'production',map));
  assert.throws(()=>parseUpdateIndex(json(ubuntu.expected),ubuntu.coordinate,'staging',map));
  const raw = await readFile(f.options.sources, 'utf8');
  await assert.rejects(nativeFilePlan(raw,'0.1.0/1',mapText),/prior_advisory_differs/);
  for (const { source } of f.advisoryOffers) source.advisory.previous = source.advisory.index;
  const refresh = json({ schemaVersion:1, platforms:f.platforms });
  assert.ok((await nativeFilePlan(refresh,'0.1.0/1',mapText)).files.some(row=>row.path===ubuntu.coordinate));
  const swappedHistory = JSON.parse(refresh);
  swappedHistory.platforms.find(row => row.repository === ubuntu.source.repository).advisory.previous = centos.source.advisory.index;
  await assert.rejects(nativeFilePlan(json(swappedHistory),'0.1.0/1',mapText));
  await writeFile(ubuntu.source.advisory.index,json({ ...ubuntu.expected, releases: [] }));
  await assert.rejects(nativeFilePlan(raw,'0.1.0/1'),/advisory_differs_from_protected_native_inputs/);
  await writeFile(ubuntu.source.advisory.index,json(ubuntu.expected));
  await writeFile(ubuntu.source.advisory.distribution,json({...ubuntu.distribution, linux_distribution:'ubuntu/26.04'}));
  await assert.rejects(nativeFilePlan(raw,'0.1.0/1'),/protected_application_distribution_differs/);
});

test('native-only preview is allowed while an absent protected update route stops final storage before any R2 request', async t => {
  const f = await fixture(t, { includeAdvisories: false }), local = await s3(t);
  const shown = await previewQualifiedFiles({ ...f.options, 'install-release': '0.1.0/1', workspace: join(f.root, 'seed-map') });
  assert.equal(shown.uploaded, false);
  await assert.rejects(storeQualifiedFiles(f.options, local.client), /required_scoped_advisory_missing/);
  assert.deepEqual(local.requested, []);
});

async function saveAptObject(source, report, path, contents, role) {
  let file = report.objects.find(row => row.path === path);
  if (!file) report.objects.push(file = { path, role });
  Object.assign(file, fact(contents));
  await writeFile(join(source.public, path), contents, { mode: 0o600 });
  return file;
}

async function replaceFixtureIndex(source, report, contents) {
  const index = report.objects.find(file => file.path.endsWith('/Packages')).path;
  const dist = index.slice(0, index.indexOf('main/binary-'));
  const bytes = path => readFile(join(source.public, path));
  const save = (path, data, role) => saveAptObject(source, report, path, data, role);
  const signedEntries = [];
  for (const [path, data] of [[index, contents], [index + '.gz', gzipSync(contents)]]) {
    const alias = await save(path, data, 'index-alias');
    await save(index.replace(/Packages$/, 'by-hash/SHA256/') + alias.sha256, data, 'immutable');
    signedEntries.push(' ' + alias.sha256 + ' ' + alias.size + ' ' + path.slice(dist.length) + '\n');
  }
  const oldRoot = (await bytes(dist + 'Release')).toString();
  const release = oldRoot.split('SHA256:\n')[0] + 'SHA256:\n' + signedEntries.join('');
  const signed = (await bytes(dist + 'InRelease')).toString().replace(oldRoot, release);
  await save(dist + 'Release', release, 'catalog');
  await save(dist + 'InRelease', signed, 'catalog');
  await writeFile(source.repository, json(report));
}

async function advanceUbuntu(source, revision) {
  const report = JSON.parse(await readFile(source.repository, 'utf8'));
  const prior = report.objects.find(file => file.sha256 === report.input_package_sha256);
  const nextVersion = version + '-' + revision, priorVersion = report.package_coordinates.deb_version;
  const deb = await inertDeb(join(dirname(source.repository), 'next-control'),
    report.architecture === 'arm64' ? 'arm64' : 'amd64', report.apt_distribution, nextVersion);
  const next = await saveAptObject(source, report, prior.path.replace(prior.sha256, sha(deb)), deb, 'immutable');
  report.apt_predecessor = { version: priorVersion, sha256: prior.sha256, size: prior.size };
  report.package_coordinates = { ...report.package_coordinates, revision, deb_version: nextVersion, rpm_release: String(revision) };
  report.input_package_sha256 = next.sha256;
  const index = report.objects.find(file => file.path.endsWith('/Packages')).path;
  const old = await readFile(join(source.public, index), 'utf8');
  const immediate = old.split('\n\n').find(stanza => stanza.includes('\nVersion: ' + priorVersion + '\n'));
  const current = immediate.replace('Version: ' + priorVersion, 'Version: ' + nextVersion).replaceAll(prior.sha256, next.sha256)
    .replace('Size: ' + prior.size, 'Size: ' + next.size);
  await replaceFixtureIndex(source, report, current + '\n\n' + old);
  return report;
}

async function publishUbuntuRevision(f, service, arch, active, revision) {
  const rows = f.platforms.filter(row => row.repository?.includes('/' + arch + '/'));
  const updated = [];
  for (const row of rows) {
    const script = await readFile(row.installer, 'utf8');
    await writeFile(row.installer, script.replace(/^readonly DEB_VERSION=.+$/m, 'readonly DEB_VERSION=' + version + '-' + revision));
    if (row.repository.includes('/ubuntu/')) updated.push([row, await advanceUbuntu(row, revision)]);
    else delete row.advisory; // The original RPM repository and its mapped advisory are retained.
  }
  const input = { schemaVersion: 1, platforms: rows, linuxInstallers: { [arch]: { bootstrap: revision, apt: revision, dnf: 1 } } };
  const directory = join(f.root, arch + '-r' + revision);
  await mkdir(directory, { mode: 0o700 });
  const sources = join(directory, 'sources'), base = join(directory, 'active-map');
  await writeFile(base, active, { mode: 0o600 });
  await writeFile(sources, json(input), { mode: 0o600 });
  const preview = (workspace, opts = {}) => previewQualifiedFiles({ sources, base, 'install-release': '0.1.0/1',
    workspace: join(directory, workspace), ...opts });
  await preview('native-pair', { 'preview-payloads': true });
  const mapText = await readFile(join(directory, 'native-pair/APPLICATION_DOWNLOADS.json'), 'utf8');
  for (const [row, report] of updated) {
    const inputs = row.advisory;
    const distribution = JSON.parse(await readFile(inputs.distribution));
    await writeFile(inputs.distribution, json({ ...distribution, revision }));
    inputs.previous = inputs.index;
    inputs.index = join(dirname(row.repository), 'index-' + revision + '.json');
    const index = prepareIndex(await readFile(inputs.compatibility, 'utf8'), await readFile(inputs.lock, 'utf8'), mapText,
      { track: 'stable', revision: String(revision) }, await readFile(inputs.previous, 'utf8'), json(report), json({ ...distribution, revision }));
    assert.deepEqual(JSON.parse(index.text).releases.map(item => item.package_version),
      Array.from({ length: revision }, (_, i) => version + '-' + (i + 1)));
    await writeFile(inputs.index, index.text, { mode: 0o600 });
  }
  await writeFile(sources, json(input));
  await preview('full-pair');
  const selection = join(directory, 'full-pair/selection.json');
  const receipt = await storeQualifiedFiles({ sources, base, selection, 'selection-sha256': sha(await readFile(selection)),
    workspace: join(directory, 'next-store') }, service.client);
  assert.equal(receipt.installRelease, '0.1.0/1');
  const map = await readFile(join(directory, 'next-store/APPLICATION_DOWNLOADS.json'), 'utf8');
  return { map, rows, input, updated };
}

for (const arch of ['arm64', 'x86_64']) test(`one approved Linux ${arch} bootstrap advances both Ubuntu feeds independently of RPM owners`, async t => {
  const f = await fixture(t, { ubuntuAndCentos: true, includeRhel: true }), service = await s3(t);
  const original = await storeQualifiedFiles(f.options, service.client);
  assert.equal(original.mapSha256, sha(f.map));
  const { map, rows, input, updated } = await publishUbuntuRevision(f, service, arch, f.map, 2);
  const published = parseDownloadManifest(map, 'production');
  const before = parseDownloadManifest(f.map, 'production');
  const prefix = '/downloads/linux/production/install/0.1.0/' + arch + '/';
  assert.equal(published.get(prefix + 'current/install.sh').sha256, published.get(prefix + '2/install.sh').sha256);
  assert.notEqual(published.get(prefix + '2/install.sh').sha256, before.get(prefix + 'install.sh').sha256);
  for (const [path, file] of before) {
    if (!path.includes('/apt/ubuntu/') || !path.includes('/' + arch) || file.immutable) assert.deepEqual(published.get(path), file);
  }
  for (const [row, report] of updated) {
    const held = report.apt_predecessor;
    const oldPool = '/downloads/linux/production/apt/' + report.apt_distribution + '/' + arch + '/pool/' + held.sha256 + '.deb';
    const badBase = JSON.parse(f.map);
    badBase.files = badBase.files.filter(file => file.path !== oldPool);
    await assert.rejects(nativeFilePlan(json(input), '0.1.0/1', JSON.stringify(badBase)), /preceding DEB/);
    await writeFile(row.repository, json({ ...report, apt_predecessor: { ...held, version: '0.1.0-2' } }));
    await assert.rejects(nativeFilePlan(json(input), '0.1.0/1', f.map), /invalid_apt_predecessor/);
    await writeFile(row.repository, json(report));
  }
  const wrong = structuredClone(input);
  wrong.linuxInstallers[arch].dnf = 2;
  await assert.rejects(nativeFilePlan(json(wrong), '0.1.0/1', f.map), /installer_pin_differs|linux_signer_or_release_differs/);
  await assert.rejects(nativeFilePlan(json({ ...input, platforms: rows.slice(1) }), '0.1.0/1', f.map), /each_installer_distribution/);
  const changedBase = JSON.parse(f.map);
  const retainedRpm = changedBase.files.find(file => file.path.includes('/dnf/centos/10/' + arch + '/') &&
    file.path.endsWith('repomd.xml.asc'));
  retainedRpm.sha256 = sha('another preceding signature');
  await assert.rejects(nativeFilePlan(json(input), '0.1.0/1', JSON.stringify(changedBase)), /retained_linux_repository_differs/);

  const [row, report] = updated[0];
  const index = report.objects.find(file => file.path.endsWith('/Packages')).path;
  const earlier = JSON.parse(f.map);
  const alias = earlier.files.find(file => file.path === '/downloads/linux/' + index);
  const byHash = index.replace(/Packages$/, 'by-hash/SHA256/');
  const priorBytes = await readFile(join(row.public, byHash + alias.sha256), 'utf8');
  const changed = priorBytes.replace('Package: branespace\n', 'Package: branespace\nDescription: other previously signed stanza\n');
  Object.assign(alias, fact(changed));
  const previousFile = byHash + alias.sha256;
  await writeFile(join(row.public, previousFile), changed, { mode: 0o600 });
  report.objects.push({ path: previousFile, role: 'immutable', ...fact(changed) });
  await writeFile(row.repository, json(report));
  earlier.files.push({ path: '/downloads/linux/' + previousFile, ...fact(changed) });
  await assert.rejects(nativeFilePlan(json(input), '0.1.0/1', JSON.stringify(earlier)), /stanzas must be preserved exactly/);
});

test('a third Ubuntu revision preserves actual signed stanzas, all DEBs and prior by-hash indexes for the historic bootstraps', async t => {
  assert.ok(compareAptRevisions('0.1.0-10', '0.1.0-2') > 0);
  const f = await fixture(t, { ubuntuAndCentos: true }), service = await s3(t);
  await storeQualifiedFiles(f.options, service.client);
  const second = await publishUbuntuRevision(f, service, 'arm64', f.map, 2);
  const third = await publishUbuntuRevision(f, service, 'arm64', second.map, 3);
  const result = parseDownloadManifest(third.map, 'production');
  for (const [path, file] of parseDownloadManifest(second.map, 'production')) {
    if (file.immutable) {
      assert.deepEqual(result.get(path), file);
      assert.equal(sha(service.data.get(file.sha256)), file.sha256);
    }
  }
  const prefix = '/downloads/linux/production/install/0.1.0/arm64/';
  assert.equal(result.get(prefix + 'current/install.sh').sha256, result.get(prefix + '3/install.sh').sha256);
  const [row, report] = third.updated[0];
  const index = report.objects.find(file => file.path.endsWith('/Packages')).path;
  const paragraphs = (await readFile(join(row.public, index), 'utf8')).trimEnd().split('\n\n');
  assert.deepEqual(paragraphs.map(stanza => /^Version: (.+)$/m.exec(stanza)[1]), ['0.1.0-3','0.1.0-2','0.1.0-1']);
  const offer = JSON.parse(await readFile(row.advisory.index));
  assert.deepEqual(offer.releases.map(entry => entry.delivery.sha256.slice(7)),
    [...paragraphs].reverse().map(stanza => /^SHA256: (.+)$/m.exec(stanza)[1]));
  for (const invalid of ['', '0.1.0-02', '0.1.0-0', '0.1.0-2x', '00.1.0-2', '0.1.0-2.0', '0.1.0rc1-2', 2]) {
    assert.throws(() => linuxPlan({ ...report, apt_predecessor: { ...report.apt_predecessor, version: invalid } }, row.public, 'production'),
      /invalid_apt_package_version/);
  }
  const held = { version: '0.1.0-1', sha256: offer.releases[0].delivery.sha256.slice(7), size: offer.releases[0].delivery.bytes };
  assert.throws(() => linuxPlan({ ...report, apt_predecessor: { ...held, version: '0.0.9-10' } }, row.public, 'production'),
    /apt_upstream_version_differs/);
  await writeFile(row.repository, json({ ...report, apt_predecessor: held }));
  await assert.rejects(nativeFilePlan(json(third.input), '0.1.0/1', second.map), /most recent preceding package/);
  for (const [stanzas, error] of [
    [paragraphs.slice(0, 2), /stanzas must be preserved exactly/],
    [[...paragraphs.slice(0, 2), paragraphs[2].replace('Package: branespace', 'Package: branespace\nDescription: changed')], /stanzas must be preserved exactly/],
    [[...paragraphs, paragraphs[2]], /Repeated APT package version/],
    [[paragraphs[0], paragraphs[2], paragraphs[1]], /original order/],
    [[...paragraphs, paragraphs[2].replace('Version: 0.1.0-1', 'Version: 0.1.0-99')], /exactly the retained versions/],
  ]) {
    await replaceFixtureIndex(row, structuredClone(report), stanzas.join('\n\n') + '\n\n');
    await assert.rejects(nativeFilePlan(json(third.input), '0.1.0/1', second.map), error);
  }
});

test('CentOS native selection rejects a missing companion, mixed architectures and a swapped application/helper receipt', async t => {
  const f = await fixture(t, {includeAdvisories: false});
  const src = f.platforms.find(row => row.repository?.endsWith('centos/10/arm64/repository'));
  const report = JSON.parse(await readFile(src.repository,'utf8'));
  const plan = value => linuxPlan(value,src.public,'production');
  const app = linuxApplicationPackage(report,plan(report).files), helper = report.transaction_helper;
  assert.throws(()=>plan({...report, objects: report.objects.filter(row=>row.sha256 !== helper.signed_package_sha256)}));
  assert.throws(()=>plan({...report,transaction_helper:{...helper,architecture:'x86_64'}}));
  assert.throws(()=>plan({...report,dnf_plugin_sha256:sha('legacy plugin')}));
  const swapped = {...report,transaction_helper:{...helper,signed_package_sha256:app.sha256,signed_bytes:app.size}};
  await assert.rejects(verifyDnf4Catalog(swapped,plan(swapped)), /DNF 4 primary catalog/);
});

test('a DNF update retains the signed predecessor catalog, both older RPMs and the exact helper EVR', async t => {
  const f = await fixture(t, {includeAdvisories: false});
  const source = f.platforms.find(row => row.repository?.endsWith('centos/10/arm64/repository'));
  const r1 = JSON.parse(await readFile(source.repository, 'utf8'));
  const plan = report => linuxPlan(report, source.public, 'production');
  const files = plan(r1).files, active = new Map(files.map(file => [file.path, file]));
  const prefix = 'production/dnf/centos/10/arm64/';
  const oldPrimary = files.find(file => file.path.endsWith('-primary.xml.gz'));
  const oldCatalog = files.find(file => file.path.endsWith('/repomd.xml'));
  const repomd = await readFile(oldCatalog.file, 'utf8');
  const oldRows = gunzipSync(await readFile(oldPrimary.file)).toString().match(/<package type="rpm">[\s\S]*?<\/package>/g);
  assert.equal(oldRows.length, 2);
  const oldApp = linuxApplicationPackage(r1, files);
  const r2 = structuredClone(r1);
  Object.assign(r2.package_coordinates, { revision:2, deb_version:'0.1.0-2', rpm_release:'2' });
  Object.assign(r2, { dnf_predecessor:{revision:1, repomd}, signed_application_sha256:sha('new enterprise application') });
  const helper = 'new enterprise helper';
  Object.assign(r2.transaction_helper, {release:'2',signed_package_sha256:sha(helper),signed_bytes:Buffer.byteLength(helper)});
  async function add(path, body, role) {
    await writeFile(join(source.public, path),body);
    r2.objects = r2.objects.filter(o=>o.path!==path);
    r2.objects.push({path,role,sha256:sha(body),size:Buffer.byteLength(body)});
  }
  await add(prefix+'packages/'+r2.signed_application_sha256+'.rpm','new enterprise application','immutable');
  await add(prefix+'packages/'+sha(helper)+'.rpm',helper,'immutable');
  const currentRows = oldRows.map(node => {
    const isApp=node.includes('<name>branespace</name>');
    return node.replaceAll('rel="1"','rel="2"')
      .replaceAll(isApp ? oldApp.sha256 : r1.transaction_helper.signed_package_sha256, isApp ? r2.signed_application_sha256 : sha(helper))
      .replace(/<size package="\d+"/, '<size package="'+(isApp ? Buffer.byteLength('new enterprise application') : Buffer.byteLength(helper))+'"');
  });
  const oldXml=gunzipSync(await readFile(oldPrimary.file)).toString();
  async function primary(rows) {
    const xml=oldXml.replace('packages="2"', 'packages="'+rows.length+'"').replace(oldRows.join(''),rows.join(''));
    const bytes=gzipSync(xml);
    const path='repodata/'+sha(bytes)+'-primary.xml.gz';
    r2.objects=r2.objects.filter(o => !o.path.endsWith('-primary.xml.gz') || o.sha256===oldPrimary.sha256);
    await add(prefix+path, bytes, 'immutable');
    const before=repomd.replaceAll(oldPrimary.sha256,sha(bytes)).replace(sha(oldXml),sha(xml))
      .replace('<size>'+oldPrimary.size+'</size>', '<size>'+bytes.length+'</size>')
      .replace('<open-size>'+Buffer.byteLength(oldXml)+'</open-size>', '<open-size>'+Buffer.byteLength(xml)+'</open-size>');
    await add(prefix+'repodata/repomd.xml',before,'catalog');
  }
  await primary([...currentRows,...oldRows]);
  await verifyDnf4Catalog(r2,plan(r2),active);
  const changedBase=new Map(active);
  changedBase.set(oldCatalog.path,{...oldCatalog,sha256:sha('unrelated previous catalog')});
  await assert.rejects(verifyDnf4Catalog(r2,plan(r2),changedBase),/differs from the active signed catalog/);
  const missing=structuredClone(r2);
  missing.objects=missing.objects.filter(row => row.sha256!==oldApp.sha256);
  assert.throws(()=>plan(missing));
  const substituted=structuredClone(r2);
  substituted.dnf_predecessor.revision=2;
  assert.throws(()=>plan(substituted));
  await primary([...currentRows,...oldRows].map((row, i) => i===1 ? row.replace(/flags="EQ" epoch="0" ver="0.1.0" rel="2"/,'flags="EQ" epoch="0" ver="0.1.0" rel="1"') : row));
  await assert.rejects(verifyDnf4Catalog(r2,plan(r2),active), /DNF 4 primary catalog/);
});
