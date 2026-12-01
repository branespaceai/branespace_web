const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, webcrypto } = require('node:crypto');
const { load } = require('./load-typescript.cjs');

const { INSTALLATION } = load('../../packages/brand/src/index.ts');
const { installerAvailability, publishedHomebrew } = load('src/lib/installerAvailability.ts', {
  AbortSignal, require: () => ({ INSTALLATION }),
});
const downloads = load('src/worker/downloads.ts', { Request, Response, TextDecoder, TextEncoder, crypto: webcrypto });
const tapHash = 'c6d899637b84d56b9d1d5f754551ec21bb77de5ffe755276e534a7c2776d68db';
const managedHash = 'sha256:b9ba6cf2c23ed45a2e3a69182eaf4218f76cf74b6a536c1985e2f2c51b71054d';

function linuxFetcher(offers) {
  return async (path, options) => {
    assert.equal(options.cache, 'no-store');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    if (path === '/install.sh') {
      assert.equal(options.method, 'HEAD');
      return new Response(null, { headers: {
        'Branespace-Installer-Version': INSTALLATION.version,
        'Branespace-Installer-Targets': 'linux/arm64,linux/x86_64',
      } });
    }
    const match = /^\/downloads\/updates\/v1\/stable\/linux\/(apt|dnf)\/(.+)\/(x86_64|arm64)\.json$/.exec(path);
    assert.ok(match);
    assert.equal(options.method, 'GET');
    const [, owner, distro, arch] = match;
    const value = offers[distro + '/' + arch];
    if (!value) return new Response(null, { status: 404 });
    if (typeof value === 'number') return new Response(null, { status: value });
    const body = JSON.stringify({ schema: 'branespace.application_updates.v1', channel: 'production',
      track: 'stable', platform: 'linux', architecture: arch, linux_distribution: distro,
      releases: [{ installation_owner: owner, version: INSTALLATION.version, revision: INSTALLATION.revision }], ...value });
    return new Response(body, { headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body),
      ETag: '"sha256:' + createHash('sha256').update(body).digest('hex') + '"' } });
  };
}

test('Linux lists only each signed distribution, architecture and current revision with a complete public advisory', async () => {
  const available = await installerAvailability('linux', linuxFetcher({
    'ubuntu/24.04/arm64': {}, 'ubuntu/24.04/x86_64': 503, 'centos/10/x86_64': {}, 'rhel/10.3/x86_64': {},
    'ubuntu/26.04/x86_64': { releases: [{ installation_owner: 'apt', version: '0.1.0', revision: 2 }] },
    'ubuntu/26.04/arm64': { linux_distribution: 'ubuntu/24.04' },
    'centos/10/arm64': { releases: [{ installation_owner: 'apt', version: '0.1.0', revision: 1 }] },
  }));
  assert.deepEqual(JSON.parse(JSON.stringify(available.linuxPackages)), [
    { manager: 'APT', label: 'Ubuntu 24.04', architectures: ['arm64'] },
    { manager: 'DNF', label: 'CentOS Stream 10', architectures: ['x86_64'] },
    { manager: 'DNF', label: 'Red Hat Enterprise Linux 10.3', architectures: ['x86_64'] },
  ]);
  assert.equal((await installerAvailability('linux', linuxFetcher({}))).linuxPackages.length, 0);
});

function homebrewRoute(index, verifier = downloads.verifiedMetadataBytes) {
  const { homebrewAvailability } = load('src/worker/installers.ts', {
    Request, Response, AbortSignal, require: () => ({ ...downloads,
      applicationDownload: async request => {
        assert.equal(request.url, 'https://branespace.ai/downloads/updates/v1/stable/macos/arm64.json');
        return index === undefined ? new Response(null, { status: 404 }) : Response.json({ releases: index });
      },
      verifiedMetadataBytes: verifier,
    }),
  });
  return (fetcher, method = 'HEAD') => homebrewAvailability(new Request('https://branespace.ai/install/homebrew', { method }),
    { APPLICATION_INSTALL_RELEASE: '0.1.0/1', APPLICATION_RELEASE_CHANNEL: 'production' }, fetcher);
}
const managed = { installation_owner: 'homebrew', version: '0.1.0', revision: 1, delivery: { sha256: managedHash } };

test('Homebrew requires the selected managed image and its separate exact anonymous tap', async () => {
  let reads = 0;
  const noTap = async () => { reads++; return new Response(null, { status: 404 }); };
  for (const index of [undefined, [], [{ ...managed, installation_owner: 'direct' }], [{ ...managed, revision: 2 }],
    [{ ...managed, delivery: { sha256: 'sha256:' + '1'.repeat(64) } }]]) {
    assert.equal((await homebrewRoute(index)(noTap)).status, 404);
  }
  assert.equal(reads, 0);
  assert.equal((await homebrewRoute([managed])(noTap)).status, 404);
  assert.equal(reads, 1);
  assert.equal((await homebrewRoute([managed])(async () => new Response('wrong cask'))).status, 503);
  assert.equal((await homebrewRoute([managed])(async () => new Response('x'.repeat(12997)))).status, 503);
  assert.equal((await homebrewRoute([managed])(async () => new Response('x'.repeat(13000)))).status, 503);
  assert.equal((await homebrewRoute([managed])(noTap, 'POST')).status, 405);

  // The byte verifier itself is independently exercised above and in the native artifact tests.
  const route = homebrewRoute([managed], async (body, selected) => {
    assert.equal(await body.text(), 'fixture');
    assert.equal(selected.size, 12997);
    assert.equal(selected.sha256, tapHash);
  });
  const result = await route(async (url, options) => {
    assert.equal(url, 'https://raw.githubusercontent.com/branespaceai/homebrew-tap/main/Casks/branespace.rb');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.headers, undefined);
    return new Response('fixture');
  });
  assert.equal(result.status, 204);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  assert.equal(await publishedHomebrew(async (path, options) => {
    assert.equal(path, '/install/homebrew'); assert.equal(options.method, 'HEAD'); return result;
  }), true);
  assert.equal(await publishedHomebrew(async () => new Response('<html>fallback</html>')), false);
});
