const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { load } = require('./load-typescript.cjs');

const root = path.resolve(__dirname, '..');
const comingSoon = fs.readFileSync(path.join(root, 'src/worker/coming-soon.html'), 'utf8');
const metadata = fs.readFileSync(path.join(root, 'public/oauth/client-metadata.json'), 'utf8');
const downloads = load('src/worker/downloads.ts', { Request, Response, TextEncoder, TextDecoder, crypto: require('node:crypto').webcrypto });
const installers = load('src/worker/installers.ts', { Request, Response, TextEncoder, AbortSignal,
  fetch: () => { throw Error('Unexpected public tap request in fixture'); }, require: () => downloads });
const worker = load('src/worker/index.ts', {
  Request, Response, Headers, crypto: require('node:crypto').webcrypto,
  require(name) {
    if (name === '../lib/coreRelease') return load('src/lib/coreRelease.ts');
    if (name === './downloads') return downloads;
    if (name === './installers') return installers;
    assert.equal(name, './coming-soon.html');
    return { default: comingSoon };
  },
}).default;

function environment(mode) {
  const calls = [];
  return {
    calls,
    SITE_MODE: mode,
    ASSETS: {
      async fetch(request) {
        calls.push(request);
        const name = new URL(request.url).pathname;
        const asset = {
          '/': ['<html>Full Branespace site</html>', 'text/html'],
          '/index.html': ['<html>Full Branespace site</html>', 'text/html'],
          '/assets/app.js': ['console.log("Full site");', 'application/javascript'],
          '/oauth/client-metadata.json': [metadata, 'application/json'],
        }[name];
        if (!asset) return new Response('Not found', { status: 404 });
        return new Response(request.method === 'HEAD' ? null : asset[0], {
          headers: { 'Content-Type': asset[1], 'X-Content-Type-Options': 'nosniff' },
        });
      },
    },
  };
}

function page(pathname = '/', method = 'GET') {
  return new Request(`https://branespace.ai${pathname}`, {
    method, headers: { Accept: 'text/html' },
  });
}

test('the approved holding-page source stays fixed until an explicit copy change', () => {
  // Production deployment preservation is checked separately before/after staging.
  assert.equal(createHash('sha256').update(comingSoon).digest('hex'),
    'ad361a69e530e11a31507a5bc0d292676d4902e881d71c185ccb96fb4c02168f');
});

test('missing, invalid, or coming-soon mode serves only the existing holding page', async () => {
  for (const mode of [undefined, '', 'coming-soon', 'LIVE', 'typo']) {
    const env = environment(mode);
    for (const route of ['/', '/index.html', '/get-started', '/enterprise', '/unknown', '/?SITE_MODE=live']) {
      const response = await worker.fetch(page(route), env);
      assert.equal(response.status, 200);
      assert.equal(await response.text(), comingSoon);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.match(response.headers.get('Content-Security-Policy'), /default-src 'none'/);
    }
    assert.equal(env.calls.length, 0);
  }
});

test('unpublished bundles and sitemap are not served in coming-soon mode', async () => {
  const env = environment('coming-soon');
  for (const route of ['/assets/app.js', '/assets/app.js.map', '/sitemap.xml']) {
    const response = await worker.fetch(new Request(`https://branespace.ai${route}`), env);
    assert.equal(response.status, 404);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
  assert.equal(env.calls.length, 0);
});

test('OAuth metadata stays JSON and keeps the local callbacks in both modes', async () => {
  for (const mode of ['coming-soon', 'live']) {
    const response = await worker.fetch(page('/oauth/client-metadata.json'), environment(mode));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/json');
    assert.equal(await response.text(), metadata);
    assert.ok(JSON.parse(metadata).redirect_uris.includes('http://127.0.0.1:8774/api/v1/oauth/callback'));
  }
});

test('operational requests bypass the switch, including methods and navigation headers', async () => {
  for (const mode of ['coming-soon', 'live']) {
    const env = environment(mode);
    for (const route of ['/api', '/api/missing', '/oauth/missing', '/.well-known/missing']) {
      const request = page(route, 'POST');
      const response = await worker.fetch(request, env);
      assert.equal(response.status, 404);
      assert.equal(env.calls.at(-1), request);
      assert.equal(await response.text(), 'Not found');
    }
  }
});

test('live mode serves assets and SPA pages while missing JSON stays a 404', async () => {
  const env = environment('live');
  for (const route of ['/', '/get-started', '/enterprise']) {
    const response = await worker.fetch(page(route), env);
    assert.equal(await response.text(), '<html>Full Branespace site</html>');
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  }
  assert.equal((await worker.fetch(new Request('https://branespace.ai/missing.json'), env)).status, 404);
  assert.equal((await worker.fetch(new Request('https://branespace.ai/assets/app.js'), env)).status, 200);
});

test('HEAD and unsupported document methods have correct responses', async () => {
  for (const mode of ['coming-soon', 'live']) {
    const env = environment(mode);
    const head = await worker.fetch(page('/', 'HEAD'), env);
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    const post = await worker.fetch(page('/', 'POST'), env);
    assert.equal(post.status, 405);
    assert.equal(post.headers.get('Allow'), 'GET, HEAD');
  }
});

test('the same worker switches coming-soon to live and back without changing metadata', async () => {
  const env = environment('coming-soon');
  for (const mode of ['coming-soon', 'live', 'coming-soon']) {
    env.SITE_MODE = mode;
    const response = await worker.fetch(page(), env);
    assert.equal(await response.text(), mode === 'live' ? '<html>Full Branespace site</html>' : comingSoon);
    const identity = await worker.fetch(page('/oauth/client-metadata.json'), env);
    assert.equal(await identity.text(), metadata);
  }
});

test('deployment always runs the worker before assets and has no global SPA fallback', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8'));
  assert.equal(config.main, './src/worker/index.ts');
  assert.equal(config.assets.directory, './dist');
  assert.equal(config.assets.run_worker_first, true);
  assert.equal(config.assets.not_found_handling, 'none');
  assert.equal(config.vars.SITE_MODE, 'coming-soon');
});

const imagePath = '/downloads/0.1.0rc1/macos-27.0.1/arm64/17/Branespace.dmg';
const installerPath = '/downloads/0.1.0rc1/macos-27.0.1/arm64/17/install.sh';
const payload = Buffer.from('Inert delivery fixture. No application code.\n');
const digest = createHash('sha256').update(payload).digest('hex');

function downloadEnvironment(route = imagePath) {
  const env = environment('live');
  env.storageCalls = [];
  env.APPLICATION_DOWNLOADS = JSON.stringify({
    schemaVersion: 1, files: [{ path: route, sha256: digest, size: payload.length }],
  });
  env.object = {
    size: payload.length,
    checksums: { sha256: Uint8Array.from(Buffer.from(digest, 'hex')).buffer },
  };
  env.APPLICATION_RELEASES = {
    async head(key) { env.storageCalls.push(['head', key]); return env.object; },
    async get(key) {
      env.storageCalls.push(['get', key]);
      return env.object && { ...env.object, body: new Response(payload).body };
    },
  };
  return env;
}

test('unavailable installer paths never return a holding page or SPA HTML', async () => {
  for (const mode of ['coming-soon', 'live', undefined]) {
    const env = environment(mode);
    for (const route of ['/install.sh', '/script.sh', '/install.ps1', '/install', '/install/missing',
      '/downloads', '/downloads/', '/downloads/latest/install.sh', imagePath]) {
      const response = await worker.fetch(page(route), env);
      assert.equal(response.status, 404, route);
      assert.equal(response.headers.get('Content-Type'), 'text/plain; charset=utf-8');
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.doesNotMatch(await response.text(), /<html/i);
    }
    assert.equal(env.calls.length, 0);
  }
});

test('mapped downloads stream exact bytes from a content-addressed key in either presentation mode', async () => {
  for (const mode of ['coming-soon', 'live']) {
    const env = downloadEnvironment();
    env.SITE_MODE = mode;
    const response = await worker.fetch(page(imagePath), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/x-apple-diskimage');
    assert.equal(response.headers.get('Content-Length'), String(payload.length));
    assert.equal(response.headers.get('Content-Disposition'), 'attachment; filename="Branespace.dmg"');
    assert.equal(response.headers.get('ETag'), `"sha256:${digest}"`);
    assert.match(response.headers.get('Cache-Control'), /immutable/);
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(response.headers.get('Accept-Ranges'), 'none');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), payload);
    assert.deepEqual(env.storageCalls, [['get', `sha256/${digest}`]]);
    assert.equal(env.calls.length, 0);
  }
});

test('installer bytes are downloadable plain text and HEAD never opens a body', async () => {
  const env = downloadEnvironment(installerPath);
  const get = await worker.fetch(page(installerPath), env);
  assert.equal(get.headers.get('Content-Type'), 'text/plain; charset=utf-8');
  assert.equal(get.headers.get('Content-Disposition'), 'attachment; filename="install.sh"');
  const head = await worker.fetch(page(installerPath, 'HEAD'), env);
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('Content-Length'), String(payload.length));
  assert.equal(await head.text(), '');
  assert.deepEqual(env.storageCalls.at(-1), ['head', `sha256/${digest}`]);
});

test('the download surface never admits writes or arbitrary object queries', async () => {
  const env = downloadEnvironment();
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const response = await worker.fetch(page(imagePath, method), env);
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('Allow'), 'GET, HEAD');
  }
  for (const route of [imagePath + '?key=private', '/downloads/sha256/' + digest,
    imagePath.replace('Branespace.dmg', 'other.dmg')]) {
    assert.equal((await worker.fetch(page(route), env)).status, 404);
  }
  assert.deepEqual(env.storageCalls, []);
});

test('missing storage or mapped objects fail closed without disclosing internal errors', async () => {
  for (const fault of ['binding', 'object', 'throw']) {
    const env = downloadEnvironment();
    if (fault === 'binding') delete env.APPLICATION_RELEASES;
    if (fault === 'object') env.object = null;
    if (fault === 'throw') env.APPLICATION_RELEASES.get = async () => { throw new Error('private detail'); };
    const response = await worker.fetch(page(imagePath), env);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.doesNotMatch(await response.text(), /private detail/);
    assert.equal(env.calls.length, 0);
  }
});

test('changed size, missing checksum or wrong stored checksum cannot serve an advertised file', async () => {
  for (const fault of ['size', 'missing', 'changed']) {
    const env = downloadEnvironment();
    if (fault === 'size') env.object.size += 1;
    if (fault === 'missing') env.object.checksums = {};
    if (fault === 'changed') env.object.checksums.sha256 = new Uint8Array(32).buffer;
    let canceled = false;
    env.APPLICATION_RELEASES.get = async () => ({
      ...env.object, body: new ReadableStream({ cancel() { canceled = true; } }),
    });
    const response = await worker.fetch(page(imagePath), env);
    assert.equal(response.status, 503);
    assert.equal(canceled, true);
  }
});

test('invalid, ambiguous and unversioned maps cannot expose storage', async () => {
  const valid = { path: imagePath, sha256: digest, size: payload.length };
  for (const files of [
    [valid, valid], [{ ...valid, path: '/downloads/latest/Branespace.dmg' }],
    [{ ...valid, path: imagePath.replace('/arm64/', '/../../') }],
    [{ ...valid, key: 'arbitrary/private/key' }], [{ ...valid, sha256: 'unbound' }],
    [{ ...valid, size: 0 }], [{ ...valid, size: 2 * 1024 ** 3 + 1 }],
  ]) {
    const env = downloadEnvironment();
    env.APPLICATION_DOWNLOADS = JSON.stringify({ schemaVersion: 1, files });
    assert.equal((await worker.fetch(page(imagePath), env)).status, 503);
    assert.deepEqual(env.storageCalls, []);
  }
  const env = downloadEnvironment();
  env.APPLICATION_DOWNLOADS = '{broken';
  assert.equal((await worker.fetch(page(imagePath), env)).status, 503);
  assert.deepEqual(env.storageCalls, []);
});

test('range requests get a complete response without implying resume support', async () => {
  const request = new Request(`https://branespace.ai${imagePath}`, { headers: { Range: 'bytes=1-4' } });
  const response = await worker.fetch(request, downloadEnvironment());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Range'), null);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), payload);
});

test('application storage is staging-only and no release is advertised before signing', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8'));
  assert.equal(config.r2_buckets, undefined);
  assert.equal(config.vars.APPLICATION_DOWNLOADS, undefined);
  assert.equal(config.vars.APPLICATION_RELEASE_CHANNEL, undefined);
  assert.equal(config.env.staging.vars.APPLICATION_RELEASE_CHANNEL, 'staging');
  assert.deepEqual(config.env.staging.r2_buckets, [{
    binding: 'APPLICATION_RELEASES', bucket_name: 'branespace-app-releases-staging',
  }]);
  assert.deepEqual(JSON.parse(config.env.staging.vars.APPLICATION_DOWNLOADS), { schemaVersion: 1, files: [] });
  assert.deepEqual(config.env.staging.routes, []);
});

const linuxRoot = '/downloads/linux/staging';

test('Linux packages, indexes and scripts have exact content types and cache semantics', async () => {
  const cases = [
    ['application-key.asc', 'application/pgp-keys', false],
    ['install/0.1.0rc1/arm64/install.sh', 'text/plain; charset=utf-8', true],
    [`apt/arm64/pool/${digest}.deb`, 'application/vnd.debian.binary-package', true],
    ['apt/arm64/dists/staging/InRelease', 'text/plain; charset=utf-8', false],
    ['apt/arm64/dists/staging/Release', 'text/plain; charset=utf-8', false],
    ['apt/arm64/dists/staging/main/binary-arm64/Packages', 'text/plain; charset=utf-8', false],
    ['apt/arm64/dists/staging/main/binary-arm64/Packages.gz', 'application/gzip', false],
    [`apt/arm64/dists/staging/main/binary-arm64/by-hash/SHA256/${digest}`, 'application/octet-stream', true],
    [`dnf/arm64/packages/${digest}.rpm`, 'application/x-rpm', true],
    ['dnf/arm64/repodata/repomd.xml', 'application/xml', false],
    ['dnf/arm64/repodata/repomd.xml.asc', 'application/pgp-signature', false],
    [`dnf/arm64/repodata/${digest}-primary.xml.zst`, 'application/octet-stream', true],
    [`dnf/arm64/repodata/${digest}-filelists.xml.gz`, 'application/octet-stream', true],
    [`dnf/arm64/repodata/${digest}-other_db.sqlite.bz2`, 'application/octet-stream', true],
  ];
  for (const [relative, contentType, immutable] of cases) {
    for (const architecture of ['arm64', 'x86_64']) {
      const route = `${linuxRoot}/${relative.replaceAll('/arm64/', `/${architecture}/`)
        .replace('binary-arm64', architecture === 'arm64' ? 'binary-arm64' : 'binary-amd64')}`;
      const env = downloadEnvironment(route);
      env.APPLICATION_RELEASE_CHANNEL = 'staging';
      const response = await worker.fetch(page(route), env);
      assert.equal(response.status, 200, route);
      assert.equal(response.headers.get('Content-Type'), contentType, route);
      assert.equal(response.headers.get('Content-Encoding'), null, route);
      assert.equal(response.headers.get('Content-Disposition'), `attachment; filename="${route.split('/').at(-1)}"`);
      assert.equal(response.headers.get('Cache-Control'), immutable ?
        'public, max-age=31536000, immutable, no-transform' : 'no-store, no-transform');
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), payload);
      assert.deepEqual(env.storageCalls, [['get', `sha256/${digest}`]]);
      assert.equal(env.calls.length, 0);
    }
  }
});

test('Linux channel selection is explicit and cannot cross staging and production', async () => {
  const staging = `${linuxRoot}/application-key.asc`;
  const production = staging.replace('/staging/', '/production/');
  for (const [route, channel, expected] of [
    [staging, undefined, 503], [staging, 'unknown', 503], [staging, 'production', 503],
    [production, 'staging', 503], [production, 'production', 200],
  ]) {
    const env = downloadEnvironment(route);
    env.APPLICATION_RELEASE_CHANNEL = channel;
    assert.equal((await worker.fetch(page(route), env)).status, expected);
    if (expected !== 200) assert.deepEqual(env.storageCalls, []);
  }
});

test('Linux content-addressed paths must bind the mapped object digest before reading storage', async () => {
  for (const relative of [
    `apt/arm64/pool/${'0'.repeat(64)}.deb`,
    `apt/arm64/dists/staging/main/binary-arm64/by-hash/SHA256/${'0'.repeat(64)}`,
    `dnf/arm64/packages/${'0'.repeat(64)}.rpm`,
    `dnf/arm64/repodata/${'0'.repeat(64)}-primary.xml.gz`,
  ]) {
    const route = `${linuxRoot}/${relative}`;
    const env = downloadEnvironment(route);
    env.APPLICATION_RELEASE_CHANNEL = 'staging';
    assert.equal((await worker.fetch(page(route), env)).status, 503);
    assert.deepEqual(env.storageCalls, []);
  }
});

test('unsupported Linux paths and mixed native architectures never address R2', async () => {
  for (const relative of [
    'install/latest/arm64/install.sh', 'install/0.1.0rc1/i386/install.sh',
    'apt/arm64/dists/production/InRelease',
    'apt/arm64/dists/staging/main/binary-amd64/Packages',
    'apt/x86_64/dists/staging/main/binary-arm64/Packages',
    `apt/arm64/pool/${digest}.sh`, `apt/arm64/pool/${digest.toUpperCase()}.deb`,
    'dnf/arm64/repodata/.htaccess', `dnf/arm64/repodata/${digest}-arbitrary.xml.gz`,
    `dnf/arm64/packages/${digest}.rpm/private`,
  ]) {
    const route = `${linuxRoot}/${relative}`;
    const env = downloadEnvironment(route);
    env.APPLICATION_RELEASE_CHANNEL = 'staging';
    assert.equal((await worker.fetch(page(route), env)).status, 503, route);
    assert.deepEqual(env.storageCalls, []);
  }
});

test('Linux metadata HEAD and stale conditional requests preserve complete verification inputs', async () => {
  const route = `${linuxRoot}/apt/arm64/dists/staging/InRelease`;
  const env = downloadEnvironment(route);
  env.APPLICATION_RELEASE_CHANNEL = 'staging';
  const head = await worker.fetch(page(route, 'HEAD'), env);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.deepEqual(env.storageCalls, [['head', `sha256/${digest}`]]);
  const request = new Request(`https://example.invalid${route}`, {
    headers: { 'If-None-Match': `"sha256:${digest}"`, Range: 'bytes=0-5' },
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Range'), null);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), payload);
});

const windowsRoot = '/downloads/windows/staging/0.1.0rc1/x86_64/7';

test('Windows payload components remain exact immutable downloads in either presentation mode', async () => {
  for (const mode of ['coming-soon', 'live']) for (const [name, type] of [
    ['install.ps1', 'text/plain; charset=utf-8'], ['payload.json', 'application/json'],
    ['payload.cat', 'application/octet-stream'], ['application.zip', 'application/zip'],
    ['BranespaceInstaller.exe', 'application/octet-stream'],
  ]) for (const method of ['GET', 'HEAD']) {
    const route = `${windowsRoot}/${name}`, env = downloadEnvironment(route);
    env.SITE_MODE = mode; env.APPLICATION_RELEASE_CHANNEL = 'staging';
    const response = await worker.fetch(page(route, method), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), type);
    assert.equal(response.headers.get('Content-Disposition'), `attachment; filename="${name}"`);
    assert.match(response.headers.get('Cache-Control'), /immutable/);
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), method === 'GET' ? payload : Buffer.alloc(0));
    assert.deepEqual(env.storageCalls, [[method.toLowerCase(), `sha256/${digest}`]]);
    assert.equal(env.calls.length, 0);
  }
});

test('Windows channel mismatch and unsupported coordinates fail before storage access', async () => {
  for (const [route, channel] of [
    [`${windowsRoot}/install.ps1`, undefined], [`${windowsRoot}/install.ps1`, 'production'],
    [`${windowsRoot.replace('/staging/', '/production/')}/install.ps1`, 'staging'],
    [`${windowsRoot.replace('/x86_64/', '/ia32/')}/install.ps1`, 'staging'],
    [`${windowsRoot.replace('/7', '/0')}/install.ps1`, 'staging'],
    [`${windowsRoot.replace('/7', '/07')}/install.ps1`, 'staging'],
    [`${windowsRoot.replace('0.1.0rc1', 'latest')}/install.ps1`, 'staging'],
    [`${windowsRoot}/arbitrary.ps1`, 'staging'], [`${windowsRoot}/application.zip/extra`, 'staging'],
  ]) {
    const env = downloadEnvironment(route); env.APPLICATION_RELEASE_CHANNEL = channel;
    assert.equal((await worker.fetch(page(route), env)).status, 503);
    assert.deepEqual(env.storageCalls, []);
    assert.equal(env.calls.length, 0);
  }
  const production = `${windowsRoot.replace('/staging/', '/production/')}/install.ps1`;
  const env = downloadEnvironment(production); env.APPLICATION_RELEASE_CHANNEL = 'production';
  assert.equal((await worker.fetch(page(production), env)).status, 200);
});

test('Windows missing or mismatched objects never serve application bytes', async () => {
  const route = `${windowsRoot}/application.zip`;
  for (const change of [env => { env.object = null; }, env => { env.object.size++; },
    env => { env.object.checksums.sha256 = new Uint8Array(32).buffer; }]) {
    const env = downloadEnvironment(route); env.APPLICATION_RELEASE_CHANNEL = 'staging'; change(env);
    const response = await worker.fetch(page(route), env);
    assert.equal(response.status, 503); assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(env.calls.length, 0);
  }
});

const publicMacInstaller = '/downloads/0.1.0/macos-27.0.1/arm64/1/install.sh';
const publicLinuxInstaller = '/downloads/linux/production/install/0.1.0/x86_64/install.sh';
const publicWindowsPrefix = '/downloads/windows/production/0.1.0/x86_64/1/';

function publicRelease(paths) {
  const env = downloadEnvironment();
  env.APPLICATION_RELEASE_CHANNEL = 'production';
  env.APPLICATION_INSTALL_RELEASE = '0.1.0/1';
  env.APPLICATION_DOWNLOADS = JSON.stringify({ schemaVersion: 1, files: paths.map(path => ({
    path, sha256: digest, size: payload.length,
  })) });
  return env;
}

function distinguishPowerShellScripts(env, minimumBytes = 0) {
  const map = JSON.parse(env.APPLICATION_DOWNLOADS);
  const scripts = new Map();
  for (const file of map.files.filter(row => row.path.endsWith('/install.ps1'))) {
    const bytes = Buffer.from(('checked immutable script at ' + file.path).padEnd(minimumBytes));
    file.sha256 = createHash('sha256').update(bytes).digest('hex');
    file.size = bytes.length;
    scripts.set('sha256/' + file.sha256, { size:file.size, checksums:{ sha256:Uint8Array.from(Buffer.from(file.sha256,'hex')).buffer }, bytes });
  }
  const bucket = env.APPLICATION_RELEASES;
  env.APPLICATION_RELEASES = {
    head: key => scripts.get(key) ?? bucket.head(key),
    get(key) {
      const script = scripts.get(key);
      return script ? { ...script, body:new Response(script.bytes).body } : bucket.get(key);
    },
  };
  env.APPLICATION_DOWNLOADS = JSON.stringify(map);
}

test('public shell bootstrap names only the selected immutable installers and verifies them before execution', async () => {
  const env = publicRelease([publicMacInstaller, publicMacInstaller.replace('install.sh', 'Branespace.dmg'),
    publicLinuxInstaller, '/downloads/linux/production/application-key.asc', installerPath]);
  const get = await worker.fetch(page('/install.sh'), env);
  assert.equal(get.status, 200);
  assert.match(get.headers.get('Cache-Control'), /no-store/);
  const script = await get.text();
  assert.match(script, /Darwin\/arm64/);
  assert.match(script, /Linux\/x86_64/);
  assert.ok(script.includes('https://branespace.ai' + publicMacInstaller));
  assert.ok(script.includes(digest));
  assert.ok(!script.includes('rc1'));
  const bash = require('node:child_process').spawnSync;
  assert.equal(bash('bash', ['-n'], { input: script }).status, 0);
  assert.equal(bash('bash', ['-s', '--', '--version', '0.2.0'], { input: script }).status, 2);
  // Exercise the generated preflight without running the downloader. Supply the
  // terminal and /proc observations from direct and piped sudo-rs sessions.
  const guard = script.match(/^if \[\[ \$system == Linux[^]*?^fi$/m)?.[0];
  assert.ok(guard && script.indexOf(guard) < script.indexOf('work=$(mktemp'));
  function preflight(tty, foreground, apt = true) {
    const input = guard.replace('-t 0', tty ? '1' : "''")
      .replace('command -v apt-get', String(apt))
      .replace('$(</proc/self/stat)', `319 (bash) S 318 315 314 34817 ${foreground} 0`);
    return bash('bash', ['-s'], { input: 'set -eu\nPATH=/nonexistent\nsystem=Linux\nversion=0.1.0\n' + input, encoding: 'utf8' });
  }
  const stopped = preflight(true, 314);
  assert.equal(stopped.status, 1);
  assert.match(stopped.stderr, /sudo bash install\.sh --version 0\.1\.0/);
  assert.equal(preflight(true, 315).status, 0);
  assert.equal(preflight(false, 314).status, 0);
  assert.equal(preflight(true, 314, false).status, 0);
  const head = await worker.fetch(page('/install.sh', 'HEAD'), env);
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('Content-Length'), String(Buffer.byteLength(script)));
  assert.equal(await head.text(), '');
});

test('public PowerShell bootstrap serves the exact versioned bytes with mutable-alias cache policy', async () => {
  const files = ['payload.json', 'payload.cat', 'application.zip', 'BranespaceInstaller.exe', 'install.ps1']
    .map(name => publicWindowsPrefix + name);
  const env = publicRelease(files);
  const response = await worker.fetch(page('/install.ps1'), env);
  assert.equal(response.status, 200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), payload);
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  const head = await worker.fetch(page('/install.ps1','HEAD'), env);
  assert.equal(response.headers.get('ETag'), '"sha256:' + digest + '"');
  assert.equal(head.headers.get('ETag'), response.headers.get('ETag'));
  assert.equal(await head.text(), '');
  assert.equal((await worker.fetch(page('/install.ps1'), publicRelease(files.slice(1)))).status, 503);
  for (const [bytes, status] of [[66248, 200], [96 * 1024, 200], [96 * 1024 + 1, 503]]) {
    const padded = publicRelease(files);
    distinguishPowerShellScripts(padded, bytes);
    const reply = await worker.fetch(page('/install.ps1'), padded);
    assert.equal(reply.status, status);
    if (status === 200) assert.equal((await reply.arrayBuffer()).byteLength, bytes);
  }
});

test('the public shell selects each explicit Linux revision and keeps historical URLs directly readable', async () => {
  const prefix = '/downloads/linux/production/install/0.1.0/arm64/';
  const original = prefix + 'install.sh', current = prefix + 'current/install.sh', next = prefix + '2/install.sh';
  const ordinary = [publicMacInstaller, publicMacInstaller.replace('install.sh', 'Branespace.dmg'), publicLinuxInstaller,
    '/downloads/linux/production/application-key.asc', original];
  const env = publicRelease([...ordinary, next]);
  // An archived immutable revision alone cannot select itself.
  assert.ok((await (await worker.fetch(page('/install.sh'), env)).text()).includes(originUrl(original)));
  const map = JSON.parse(env.APPLICATION_DOWNLOADS);
  const replacement = Buffer.from('new ARM installer fixture\n'), version2 = createHash('sha256').update(replacement).digest('hex');
  Object.assign(map.files.find(row => row.path === next), { sha256: version2, size: replacement.length });
  map.files.push({ path: current, sha256: version2, size: replacement.length });
  env.APPLICATION_DOWNLOADS = JSON.stringify(map);
  const stockBucket = env.APPLICATION_RELEASES;
  const meta = { size: replacement.length, checksums: { sha256: Uint8Array.from(Buffer.from(version2, 'hex')).buffer } };
  env.APPLICATION_RELEASES = {
    head: key => key === 'sha256/' + version2 ? meta : stockBucket.head(key),
    get: key => key === 'sha256/' + version2 ? { ...meta, body: new Response(replacement).body } : stockBucket.get(key),
  };
  function originUrl(path) { return 'https://branespace.ai' + path; }
  const response = await worker.fetch(page('/install.sh'), env), body = await response.text();
  assert.equal(response.status, 200);
  assert.deepEqual(response.headers.get('Branespace-Installer-Targets').split(','), ['linux/arm64','linux/x86_64','macos/arm64']);
  for (const path of [publicMacInstaller, publicLinuxInstaller, next]) assert.ok(body.includes(originUrl(path)));
  for (const path of [original, current]) assert.ok(!body.includes(originUrl(path)));
  for (const [path, bytes, cache] of [[original,payload,/immutable/], [next,replacement,/immutable/], [current,replacement,/no-store/]]) {
    for (const method of ['GET','HEAD']) {
      const readback = await worker.fetch(page(path, method), env);
      assert.equal(readback.status, 200);
      assert.match(readback.headers.get('Cache-Control'), cache);
      assert.deepEqual(Buffer.from(await readback.arrayBuffer()), method === 'GET' ? bytes : Buffer.alloc(0));
    }
  }
  for (const files of [map.files.filter(file => file.path !== next),
    [...map.files, { ...map.files.find(file => file.path === next), path: prefix + '3/install.sh' }],
    map.files.map(file => file.path === current ? { ...file, size: file.size + 1 } : file)]) {
    env.APPLICATION_DOWNLOADS = JSON.stringify({ schemaVersion: 1, files });
    assert.equal((await worker.fetch(page('/install.sh'), env)).status, 503);
  }
});

test('aliases reject missing, ambiguous, unavailable and staging inputs without falling back to HTML', async () => {
  const macImage = publicMacInstaller.replace('install.sh', 'Branespace.dmg');
  const env = publicRelease([publicMacInstaller, macImage]);
  for (const release of [undefined, 'latest', '0.1.0rc1/1', '0.1.0/01']) {
    env.APPLICATION_INSTALL_RELEASE = release;
    assert.ok((await worker.fetch(page('/install.sh'), env)).status >= 400);
  }
  env.APPLICATION_INSTALL_RELEASE = '0.1.0/1';
  env.APPLICATION_RELEASE_CHANNEL = 'staging';
  assert.equal((await worker.fetch(page('/install.sh'), env)).status, 404);
  env.APPLICATION_RELEASE_CHANNEL = 'production';
  assert.equal((await worker.fetch(new Request('https://other.example/install.sh'), env)).status, 404);
  assert.equal((await worker.fetch(page('/install.sh?version=latest'), env)).status, 404);
  assert.equal((await worker.fetch(page('/install.sh', 'POST'), env)).status, 405);
  env.object = null;
  assert.equal((await worker.fetch(page('/install.sh'), env)).status, 503);
  assert.equal((await worker.fetch(page('/install.sh'), publicRelease([publicMacInstaller]))).status, 503);
  const second = publicMacInstaller.replace('27.0.1','26.0.0');
  assert.equal((await worker.fetch(page('/install.sh'), publicRelease([
    publicMacInstaller, macImage, second, second.replace('install.sh','Branespace.dmg'),
  ]))).status, 503);
});


test('production R2 map above 64 KiB is verified once for the bootstrap and accepts the native Linux architecture aliases', async () => {
  const armLinux = publicLinuxInstaller.replace('x86_64', 'arm64');
  const files = [armLinux, publicLinuxInstaller, '/downloads/linux/production/application-key.asc', publicMacInstaller,
    publicMacInstaller.replace('install.sh','Branespace.dmg')];
  const env = publicRelease(files);
  const map = JSON.parse(env.APPLICATION_DOWNLOADS);
  const indexPrefix = '/downloads/linux/production/apt/ubuntu/24.04/x86_64/dists/production/main/binary-amd64/by-hash/SHA256/';
  for (let index = 0; index < 280; index++) {
    const sha256 = createHash('sha256').update(String(index)).digest('hex');
    map.files.push({ path: indexPrefix + sha256, sha256, size: 123 });
  }
  const body = Buffer.from(JSON.stringify(map)), mapDigest = createHash('sha256').update(body).digest('hex');
  assert.ok(body.length > 64 * 1024);
  env.APPLICATION_DOWNLOADS = 'sha256:' + mapDigest;
  const get = env.APPLICATION_RELEASES.get;
  let mapReads = 0, observedBody = body, declaredSize = body.length;
  env.APPLICATION_RELEASES.get = async key => {
    if (key !== 'sha256/' + mapDigest) return get(key);
    mapReads++;
    return { size: declaredSize, checksums: { sha256: Uint8Array.from(Buffer.from(mapDigest,'hex')).buffer },
      body: new Response(observedBody).body };
  };
  const reply = await worker.fetch(page('/install.sh'), env);
  assert.equal(reply.status,200);
  assert.equal(mapReads,1);
  const script = await reply.text();
  const dispatch = script.match(/case "\$system\/\$\(uname -m\)" in[\s\S]+?\nesac/)[0];
  const bash = require('node:child_process').spawnSync;
  for (const [system,arch,installer] of [['Linux','arm64',armLinux],['Linux','aarch64',armLinux],
    ['Linux','amd64',publicLinuxInstaller],['Linux','x86_64',publicLinuxInstaller],['Darwin','arm64',publicMacInstaller]]) {
    const selected = bash('/bin/bash',['-c','system=$1; arch=$2; uname() { printf "%s" "$arch"; }; ' + dispatch +
      '\nprintf "%s" "$url"','test',system,arch], { encoding:'utf8' });
    assert.equal(selected.status,0);
    assert.equal(selected.stdout,'https://branespace.ai'+installer);
  }
  assert.equal((await worker.fetch(page(publicMacInstaller), env)).status,200);
  declaredSize = downloads.MAX_DOWNLOAD_MANIFEST_BYTES + 1;
  assert.equal((await worker.fetch(page('/install.sh'), env)).status,503);
  declaredSize = body.length;
  observedBody = Buffer.concat([body, Buffer.alloc(1)]);
  assert.equal((await worker.fetch(page('/install.sh'), env)).status,503);
  observedBody = Buffer.alloc(body.length);
  assert.equal((await worker.fetch(page('/install.sh'),env)).status,503);
  assert.equal((await worker.fetch(page(publicMacInstaller),env)).status,503);
  env.APPLICATION_RELEASE_CHANNEL='staging';
  const count=mapReads;
  assert.equal((await worker.fetch(page(publicMacInstaller),env)).status,503);
  assert.equal(mapReads,count);
});

test('production APT serves each admitted distribution and architecture without crossing channels or ABI labels', async () => {
  for (const distribution of ['ubuntu/24.04','ubuntu/26.04','debian/13']) {
    for (const [cpu,native] of [['arm64','arm64'],['x86_64','amd64']]) {
      const base='/downloads/linux/production/apt/'+distribution+'/'+cpu+'/';
      for (const relative of ['pool/'+digest+'.deb','dists/production/InRelease','dists/production/Release',
        'dists/production/main/binary-'+native+'/Packages','dists/production/main/binary-'+native+'/Packages.gz',
        'dists/production/main/binary-'+native+'/by-hash/SHA256/'+digest]) {
        const route=base+relative,env=downloadEnvironment(route);
        env.APPLICATION_RELEASE_CHANNEL='production';
        assert.equal((await worker.fetch(page(route),env)).status,200,route);
      }
      const wrong=base+'dists/production/main/binary-'+(native==='arm64'?'amd64':'arm64')+'/Packages';
      const mapped=downloadEnvironment(wrong);
      mapped.APPLICATION_RELEASE_CHANNEL='production';
      assert.equal((await worker.fetch(page(wrong),mapped)).status,503);
    }
  }
  for (const [channel,distribution] of [['staging','ubuntu/24.04'],['production','ubuntu/24.10'],
    ['production','debian/12'],['production','ubuntu/13'],['production','debian/26.04']]) {
    const route='/downloads/linux/'+channel+'/apt/'+distribution+'/arm64/pool/'+digest+'.deb';
    const env=downloadEnvironment(route); env.APPLICATION_RELEASE_CHANNEL=channel;
    assert.equal((await worker.fetch(page(route),env)).status,503);
  }
  // Existing unscoped production data can still be read under the original coordinate.
  const generic='/downloads/linux/production/apt/arm64/pool/'+digest+'.deb';
  const previous=downloadEnvironment(generic); previous.APPLICATION_RELEASE_CHANNEL='production';
  assert.equal((await worker.fetch(page(generic),previous)).status,200);
});

const { INSTALLATION } = load('../../packages/brand/src/index.ts');
const { installerAvailability } = load('src/lib/installerAvailability.ts', {
  AbortSignal, require(name) { assert.equal(name, '@branespace/brand'); return { INSTALLATION }; },
});
function probeRelease(platform, env) {
  return installerAvailability(platform, (path, options) => {
    assert.equal(options.method, path.startsWith('/downloads/updates/') ? 'GET' : 'HEAD');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    assert.ok(path.startsWith('/') && !path.startsWith('//'));
    return worker.fetch(new Request('https://branespace.ai' + path, options), env);
  });
}

test('Get Started checks actual platform routes in empty, partial and published production maps', async () => {
  const mac = [publicMacInstaller, publicMacInstaller.replace('install.sh', 'Branespace.dmg')];
  const linux = [publicLinuxInstaller, '/downloads/linux/production/application-key.asc'];
  for (const [paths, expectedMac, expectedLinux] of [
    [[], 'pending', 'pending'], [mac, 'available', 'pending'], [linux, 'pending', 'available'],
    [[...mac, ...linux], 'available', 'available'], [[publicMacInstaller], 'unavailable', 'unavailable'],
  ]) {
    const env = publicRelease(paths);
    const macOffer = await probeRelease('macos', env);
    assert.equal(macOffer.direct, expectedMac);
    assert.equal(macOffer.macImage, expectedMac === 'available' ? mac[1] : undefined);
    const linuxOffer = await probeRelease('linux', env);
    assert.equal(linuxOffer.direct, expectedLinux);
    assert.equal(linuxOffer.macImage, undefined);
  }
  const mixed = publicRelease([...mac, ...linux]);
  assert.deepEqual([...(await probeRelease('macos', mixed)).architectures], ['arm64']);
  assert.deepEqual([...(await probeRelease('linux', mixed)).architectures], ['x86_64']);
  const staged = publicRelease(mac); staged.APPLICATION_RELEASE_CHANNEL = 'staging';
  assert.equal((await probeRelease('macos', staged)).direct, 'pending');
  const otherVersion = publicRelease(mac.map(p => p.replace('0.1.0', '0.2.0')));
  otherVersion.APPLICATION_INSTALL_RELEASE = '0.2.0/1';
  assert.equal((await probeRelease('macos', otherVersion)).direct, 'unavailable');
});

test('the Mac download offers the selected direct disk image only while its published bytes exist', async () => {
  const image = publicMacInstaller.replace('install.sh', 'Branespace.dmg');
  const next = publicMacInstaller.replace('/1/install.sh', '/2/install.sh');
  const nextImage = next.replace('install.sh', 'Branespace.dmg');
  const env = publicRelease([publicMacInstaller, image, next, nextImage]);
  env.APPLICATION_INSTALL_RELEASE = '0.1.0/2';
  const offered = (await probeRelease('macos', env)).macImage;
  assert.equal(offered, nextImage);
  const downloaded = await worker.fetch(page(offered), env);
  assert.equal(downloaded.status, 200);
  assert.equal(downloaded.headers.get('Content-Type'), 'application/x-apple-diskimage');
  assert.equal(downloaded.headers.get('Content-Disposition'), 'attachment; filename="Branespace.dmg"');

  for (const files of [[image], [publicMacInstaller], [image.replace('/Branespace.dmg', '/homebrew/Branespace.dmg')]]) {
    assert.equal((await probeRelease('macos', publicRelease(files))).macImage, undefined);
  }
  env.object = null;
  assert.equal((await probeRelease('macos', env)).macImage, undefined);
  assert.equal((await worker.fetch(page(nextImage), env)).status, 503);

  for (const unsafe of ['https://example.invalid/Branespace.dmg', '//example.invalid/Branespace.dmg',
    image.replace('/0.1.0/', '/0.0.9/'), image.replace('/Branespace.dmg', '/homebrew/Branespace.dmg'), image + '?redirect=1']) {
    const reply = new Response(null, { headers: { 'Branespace-Installer-Version': INSTALLATION.version,
      'Branespace-Installer-Targets': 'macos/arm64', 'Branespace-Installer-MacOS-Image': unsafe } });
    assert.equal((await installerAvailability('macos', async () => reply)).macImage, undefined);
  }
});

test('Windows direct and Chocolatey read their own checked production bytes and companions independently', async () => {
  const files = ['payload.json', 'payload.cat', 'application.zip', 'BranespaceInstaller.exe'];
  const direct = [...files, 'install.ps1'].map(name => publicWindowsPrefix + name);
  const recipe = new URL(INSTALLATION.chocolateyPackage).pathname;
  const chocolatey = [recipe, ...files.map(name => publicWindowsPrefix + 'chocolatey/' + name)];
  for (const [paths, expectedDirect, expectedChocolatey] of [
    [[], 'pending', 'pending'], [direct, 'available', 'pending'], [chocolatey, 'pending', 'available'],
    [[...direct, ...chocolatey], 'available', 'available'], [[recipe], 'pending', 'unavailable'],
    [[...direct, ...chocolatey.filter(path => !path.endsWith('payload.cat'))], 'available', 'unavailable'],
    [[...direct.filter(path => !path.endsWith('application.zip')), ...chocolatey], 'unavailable', 'available'],
  ]) {
    const result = await probeRelease('windows', publicRelease(paths));
    assert.equal(result.direct, expectedDirect); assert.equal(result.chocolatey, expectedChocolatey);
  }
  const unavailable = publicRelease([...direct, ...chocolatey]); unavailable.object = null;
  const result = await probeRelease('windows', unavailable);
  assert.equal(result.direct, 'unavailable'); assert.equal(result.chocolatey, 'unavailable');
});

test('graphical x64 Setup is offered only with both complete deliveries for the selected release', async () => {
  const names = ['payload.json', 'payload.cat', 'application.zip', 'BranespaceInstaller.exe'];
  const direct = ['install.ps1', ...names].map(name => publicWindowsPrefix + name);
  const managed = [...names, 'branespace.0.1.0.1.nupkg'].map(name => publicWindowsPrefix + 'chocolatey/' + name);
  const setup = publicWindowsPrefix + 'BranespaceSetup.exe';
  const env = publicRelease([...direct, ...managed, setup]);
  const available = await probeRelease('windows', env);
  assert.equal(available.windowsSetup, setup);
  const binary = await worker.fetch(page(setup), env);
  assert.equal(binary.status, 200);
  assert.equal(binary.headers.get('Content-Disposition'), 'attachment; filename="BranespaceSetup.exe"');
  for (const omitted of [setup, direct[2], managed[2], managed.at(-1)]) {
    const partial = publicRelease([...direct, ...managed, setup].filter(path => path !== omitted));
    assert.equal((await probeRelease('windows', partial)).windowsSetup, undefined);
  }
  const otherBuild = publicRelease([...direct, ...managed, setup.replace('/x86_64/1/', '/x86_64/2/')]);
  assert.equal((await probeRelease('windows', otherBuild)).windowsSetup, undefined);
  const second = publicWindowsPrefix + 'setup/2/BranespaceSetup.exe';
  const tenth = publicWindowsPrefix + 'setup/10/BranespaceSetup.exe';
  const revised = publicRelease([...direct, ...managed, tenth, second, setup]);
  assert.equal((await probeRelease('windows', revised)).windowsSetup, tenth);
  for (const path of [setup, second, tenth]) {
    const reply = await worker.fetch(page(path), revised);
    assert.equal(reply.status, 200);
    assert.equal(reply.headers.get('Content-Disposition'), 'attachment; filename="BranespaceSetup.exe"');
  }
  for (const bad of [second.replace('/2/', '/1/'), second.replace('/2/', '/02/'),
    second.replace('/x86_64/', '/arm64/'), second.replace('Setup.exe', 'SetupXexe')]) {
    assert.throws(() => downloads.parseDownloadManifest(publicRelease([bad]).APPLICATION_DOWNLOADS, 'production'));
  }
});

test('Windows on Arm is offered only for its selected complete native revision', async () => {
  const armAlias = '/install/windows/arm64.ps1';
  const amdPrefix = publicWindowsPrefix;
  const armPrefix = amdPrefix.replace('/x86_64/1/', '/arm64/2/');
  const names = ['install.ps1', 'payload.json', 'payload.cat', 'application.zip', 'BranespaceInstaller.exe'];
  const paths = [amdPrefix, armPrefix].flatMap(prefix => names.map(name => prefix + name));
  const env = publicRelease(paths);
  distinguishPowerShellScripts(env);
  for (const binding of ['0.1.0/1', '0.1.0/1;macos=1;windows=1']) {
    env.APPLICATION_INSTALL_RELEASE = binding;
    assert.equal((await worker.fetch(page(armAlias, 'HEAD'), env)).status, 404);
    assert.deepEqual([...(await probeRelease('windows', env)).architectures], ['x86_64']);
  }
  const pair = { macos: 1, windows: 1, windowsArm64: 2 };
  const binding = downloads.installReleaseBinding('0.1.0/1', pair);
  assert.equal(binding, '0.1.0/1;macos=1;windows=1;windows-arm64=2');
  env.APPLICATION_INSTALL_RELEASE = binding;
  for (const [alias, arch, prefix] of [['/install.ps1', 'x86_64', amdPrefix], [armAlias, 'arm64', armPrefix]]) {
    const reply = await worker.fetch(page(alias), env);
    assert.equal(reply.status, 200);
    assert.equal(reply.headers.get('Branespace-Installer-Targets'), 'windows/' + arch);
    assert.equal(await reply.text(), 'checked immutable script at ' + prefix + 'install.ps1');
  }
  assert.deepEqual([...(await probeRelease('windows', env)).architectures], ['x86_64', 'arm64']);
  for (const name of names) {
    const partial = publicRelease(paths.filter(path => path !== armPrefix + name));
    partial.APPLICATION_INSTALL_RELEASE = binding;
    assert.deepEqual([...(await probeRelease('windows', partial)).architectures], ['x86_64']);
  }
  const armOnly = publicRelease(names.map(name => armPrefix + name));
  armOnly.APPLICATION_INSTALL_RELEASE = binding;
  assert.deepEqual([...(await probeRelease('windows', armOnly)).architectures], ['arm64']);
  assert.equal((await worker.fetch(page('/install.ps1', 'HEAD'), armOnly)).status, 404);
  assert.equal((await probeRelease('windows', armOnly)).chocolatey, 'pending');
  const wrongHeader = async (path, options) => {
    const reply = await worker.fetch(new Request('https://branespace.ai' + path, options), env);
    if (path === armAlias) reply.headers.set('Branespace-Installer-Targets', 'windows/x86_64');
    return reply;
  };
  assert.deepEqual([...(await installerAvailability('windows', wrongHeader)).architectures], ['x86_64']);
  for (const invalid of ['0', '01', '10000', '2;windows-arm64=1', '2\n']) {
    assert.equal(downloads.parseInstallRelease(binding.slice(0, -1) + invalid), undefined);
  }
  assert.throws(() => downloads.installReleaseBinding('0.1.0/1', { ...pair, windowsArm64: undefined }));
});

test('a presentation fallback, network failure or invalid release metadata never offers a command', async () => {
  for (const get of [() => new Response('<html>App</html>'), () => { throw Error('offline'); },
    () => new Response(null, { headers: { 'Branespace-Installer-Version': INSTALLATION.version, 'Branespace-Installer-Targets': 'other' } })]) {
    const result = await installerAvailability('windows', get);
    assert.equal(result.direct, 'unavailable'); assert.equal(result.chocolatey, 'unavailable');
  }
});

test('Core developer downloads preserve earlier builds and offer the verified hotfix 9', async () => {
  const { CORE_FILES, CORE_RELEASE_PATH, publishedCoreRelease } = load('src/lib/coreRelease.ts', { AbortSignal });
  const builds = [
    ['0.1.0', [10507808, '26ebd6c50d338d98faf07c2a30a76af95d15a0a17354de53c43e604573b57196'],
              [7803266, 'a446342158f4325ed675da501537af3a873e86672999477e62a1bdc0c25677a8']],
    ['0.1.0-hotfix.1', [10507786, 'bcd4d375a2eb971743487607b37b2ba9bce1947e8ec3eaf8781ad182f44d7f0f'],
                       [7803133, '668ffa15dfbba8f89a64a93c2f94035e5ac4cdb6820a2972c960897171b686b5']],
    ['0.1.0-hotfix.2', [10514174, '5ec011cb2162dfc05d478edbf6b4158d6174290091ce2b411ef397708b397dcc'],
                       [7808745, '135f68b56b24f6984426e9682d0ee0c52f8ef33eb0d9217a0025120771866916']],
    ['0.1.0-hotfix.3', [10537064, 'f7478b91f04c6d639df0bc44f11e47672c35e8e2e66e32ddd9162c5f9c63714d'],
                       [7826107, 'eaba34d38e85ded021f79972385ea65f123beeedb2258f7927753a2b398c1ff4']],
    ['0.1.0-hotfix.4', [10537215, 'cd75b0688d50ad03e11d6b12a530b847d3540567cbcb5b6223b1189b04ee9532'],
                       [7826205, '9d5eb04c559dc5d3ffdfaece5d1b25fbca2bb3e2e0e66cde980c30a7b1dc2921']],
    ['0.1.0-hotfix.5', [10471775, '3123b367e414f36514fc0c4b7cd252af847ecf577e519ba79cf5e245a0a65ddf'],
                       [7765300, '4941b99831b8b968db4ce59d917045e310cb0a59e592f1177a4a4e8ca17d49de']],
    ['0.1.0-hotfix.6', [10474689, '2f9fef7ca34cb2499b04784db4839188d3d538ad728c4d81e54bac5198da72b6'],
                       [7767564, 'b49d2c88257fd1b6e626b57dd0979d92b1aeb3758cfe2c8b24bc845aeec7f30e']],
    ['0.1.0-hotfix.7', [10266811, '368c93f75d7b933a636462a58e1f3f8b37ec201cef40927ca4fb08461abb890b'],
                       [7540511, '738acdbbc432f67699ca44adafe7107176767de385ef808c65e187981a55ca26']],
    ['0.1.0-hotfix.8', [10266811, '368c93f75d7b933a636462a58e1f3f8b37ec201cef40927ca4fb08461abb890b'],
                       [7540511, '738acdbbc432f67699ca44adafe7107176767de385ef808c65e187981a55ca26']],
    ['0.1.0-hotfix.9', [10267156, '470ebf974fff0d3a49d8e80605e995be1e3c0df3fdc45e6757a6bbc2044c7087'],
                       [7540825, 'fafaac98d494ea9dc7519ed8bf6bd33cc86317798b76c201ae6574b756f15bbd']],
    ['0.1.0-hotfix.10', [10269943, 'e5f89f7c2152f6a0f0c8ead6f1257405ce70c86c2979b36188d6246f971bd6bd'],
                       [7543367, 'a3e7170cc373c5b2564a0b8c3ba2404c79b5c2d21971f88adc4e995d176fbecd']],
  ];
  assert.equal(CORE_RELEASE_PATH, '/releases/core/0.1.0-hotfix.10/');
  const env = {
    SITE_MODE: 'live',
    ASSETS: { async fetch(request) {
      const file = path.join(root, 'public', new URL(request.url).pathname);
      if (!fs.existsSync(file)) return new Response(null, { status: 404 });
      return new Response(request.method === 'HEAD' ? null : fs.readFileSync(file), {
        headers: { 'Content-Length': String(fs.statSync(file).size) },
      });
    } },
  };
  const fetcher = (route, options) => worker.fetch(new Request('https://branespace.ai' + route, options), env);
  const requested = [];
  assert.equal(await publishedCoreRelease((route, options) => {
    requested.push([options.method, route]);
    return fetcher(route, options);
  }), true);
  assert.deepEqual(requested.sort(), Object.values(CORE_FILES).map(file => ['HEAD', CORE_RELEASE_PATH + file.name]).sort());
  assert.deepEqual(fs.readdirSync(path.join(root, 'public/releases/core')).sort(), builds.map(([build]) => build).sort());
  for (const [build, [wheelSize, wheelHash], [sourceSize, sourceHash]] of builds) {
    const prefix = `/releases/core/${build}/`;
    const files = [
      { name: 'branespace-0.1.0-py3-none-any.whl', size: wheelSize, sha256: wheelHash, type: 'application/octet-stream' },
      { name: 'branespace-0.1.0.tar.gz', size: sourceSize, sha256: sourceHash, type: 'application/gzip' },
    ];
    if (prefix === CORE_RELEASE_PATH) {
      assert.equal(CORE_FILES.wheel.sha256, wheelHash);
      assert.equal(CORE_FILES.source.sha256, sourceHash);
    } else {
      const oldMetadata = (route, options) => fetcher(route.replace(CORE_RELEASE_PATH, prefix), options);
      // A Web Shell update can leave both Python distributions byte-identical.
      const identical = files.every(file => Object.values(CORE_FILES).some(current =>
        current.name === file.name && current.type === file.type && current.size === file.size && current.sha256 === file.sha256));
      assert.equal(await publishedCoreRelease(oldMetadata), identical);
    }
    const dir = path.join(root, 'public', prefix);
    assert.deepEqual(fs.readdirSync(dir).sort(), files.map(file => file.name).sort());
    for (const file of files) {
      const route = prefix + file.name, reply = await fetcher(route);
      const original = fs.readFileSync(path.join(dir, file.name));
      assert.equal(reply.status, 200);
      assert.equal(createHash('sha256').update(original).digest('hex'), file.sha256);
      assert.equal(original.length, file.size);
      assert.deepEqual(Buffer.from(await reply.arrayBuffer()), original);
      const head = await fetcher(route, { method: 'HEAD' });
      assert.equal(head.status, 200);
      assert.equal(await head.text(), '');
      for (const response of [reply, head]) {
        assert.equal(response.headers.get('Content-Disposition'), 'attachment; filename="' + file.name + '"');
        assert.equal(response.headers.get('Content-Type'), file.type);
        assert.equal(response.headers.get('Content-Length'), String(file.size));
        assert.equal(response.headers.get('ETag'), '"sha256:' + file.sha256 + '"');
        assert.equal(response.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
        assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
      }
      for (const mode of ['coming-soon', undefined]) {
        assert.equal((await worker.fetch(page(route), { ...env, SITE_MODE: mode })).status, 404);
      }
      assert.equal((await fetcher(route, { method: 'POST' })).status, 405);
      const changed = Buffer.from(original);
      changed[0] ^= 1;
      const substitute = { SITE_MODE: 'live', ASSETS: { fetch: () => new Response(changed) } };
      assert.equal((await worker.fetch(page(route), substitute)).status, 503);
    }
    for (const name of ['', 'private.zip', 'branespace-0.1.1-py3-none-any.whl']) {
      assert.equal((await worker.fetch(page(prefix + name), env)).status, 404);
    }
  }
  assert.equal((await fetcher('/releases/core/0.1.0-hotfix.11/' + CORE_FILES.wheel.name)).status, 404);
  for (const unavailable of [404, 503]) {
    const missing = (route, options) => route.endsWith('.tar.gz') ? Promise.resolve(new Response(null, {status: unavailable})) : fetcher(route, options);
    assert.equal(await publishedCoreRelease(missing), false);
  }
  assert.equal(await publishedCoreRelease(() => Promise.resolve(new Response(null, {headers: {'Content-Type': 'text/html'}}))), false);
});

test('Mac-first and Windows-first promotions select the exact independent aliases and keep older immutable routes', async () => {
  const linux = [publicLinuxInstaller, '/downloads/linux/production/application-key.asc'];
  const mac = revision => publicMacInstaller.replace('/1/install.sh', '/' + revision + '/install.sh');
  const win = revision => publicWindowsPrefix.replace('/1/', '/' + revision + '/');
  const owners = ['payload.json','payload.cat','application.zip','BranespaceInstaller.exe'];
  for (const sequence of [[[1,1],[2,1],[2,2]], [[1,1],[1,2],[2,2]]]) {
    const paths = new Set(linux);
    for (const [macos,windows] of sequence) {
      const macScript = mac(macos), macImage = macScript.replace('install.sh','Branespace.dmg');
      paths.add(macScript); paths.add(macImage);
      const direct = win(windows);
      const recipe = direct + 'chocolatey/branespace.0.1.0.' + windows + '.nupkg';
      for (const name of owners) { paths.add(direct + name); paths.add(direct + 'chocolatey/' + name); }
      paths.add(direct + 'install.ps1'); paths.add(recipe);
      const env = publicRelease([...paths]);
      distinguishPowerShellScripts(env);
      env.APPLICATION_INSTALL_RELEASE = downloads.installReleaseBinding('0.1.0/1', { macos, windows });
      assert.equal((await probeRelease('macos',env)).macImage,macImage);
      const powershell = await worker.fetch(page('/install.ps1'),env);
      assert.equal(powershell.status,200); assert.equal(await powershell.text(),'checked immutable script at ' + direct + 'install.ps1');
      const selected = await probeRelease('windows',env);
      assert.equal(selected.direct,'available');
      assert.equal(selected.chocolatey,'available');
      assert.equal(selected.chocolateyPackage, recipe);
      assert.equal((await worker.fetch(page('/install/chocolatey','HEAD'),env)).headers.get('Link'), '<' + recipe + '>; rel="download"');
      assert.equal((await worker.fetch(page(publicMacInstaller,'HEAD'),env)).status,200);
      assert.equal((await worker.fetch(page(publicWindowsPrefix+'install.ps1','HEAD'),env)).status,200);
      assert.equal((await worker.fetch(page(publicWindowsPrefix+'chocolatey/branespace.0.1.0.1.nupkg','HEAD'),env)).status,200);
      assert.ok((await (await worker.fetch(page('/install.sh'),env)).text()).includes(publicLinuxInstaller));
    }
  }
});

test('invalid or unbound Windows package selections cannot fall through to a different project download', async () => {
  const binding = downloads.installReleaseBinding('0.1.0/1',{macos:1,windows:2});
  const env = publicRelease([new URL(INSTALLATION.chocolateyPackage).pathname]);
  env.APPLICATION_INSTALL_RELEASE = binding;
  assert.equal((await probeRelease('windows',env)).chocolatey,'pending');
  assert.equal((await worker.fetch(page('/install/chocolatey','GET'),env)).status,405);
  for (const value of ['0.1.0/1;macos=2','0.1.0/1;macos=02;windows=1','0.1.0/1;windows=1;macos=2','0.1.0/1;macos=2;windows=1\n']) {
    env.APPLICATION_INSTALL_RELEASE=value;
    assert.equal((await worker.fetch(page('/install/chocolatey','HEAD'),env)).status,503);
    assert.equal((await worker.fetch(page('/install.ps1','HEAD'),env)).status,503);
  }
  for(const path of ['/downloads/windows/production/0.1.0/x86_64/2/chocolatey/branespace.0.1.0.1.nupkg',
    '//attacker.invalid/downloads/windows/production/0.1.0/x86_64/2/chocolatey/branespace.0.1.0.2.nupkg']) {
    const offer=await installerAvailability('windows',async()=>new Response(null,{status:204,headers:{Link:'<'+path+'>; rel="download"'}}));
    assert.equal(offer.chocolatey,'unavailable');
    assert.equal(offer.chocolateyPackage,undefined);
  }
});
