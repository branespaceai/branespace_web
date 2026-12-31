const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { load } = require('./load-typescript.cjs');

const { INSTALLATION } = load('../../packages/brand/src/index.ts');
const { installerAvailability, publishedHomebrew } = load('src/lib/installerAvailability.ts', {
  AbortSignal, require: () => ({ INSTALLATION }),
});
const managedHash = 'sha256:ba8e873ef25212add92dfc7509cd83e8d16303fea654728f34e7dc3caccba9ca';

test('Windows installation commands verify the same publisher for each CPU-specific download', () => {
  const x64 = 'https://branespace.ai/install.ps1';
  const arm64 = 'https://branespace.ai/install/windows/arm64.ps1';
  assert.ok(INSTALLATION.windows.includes("$url = '" + x64 + "'"));
  assert.ok(INSTALLATION.windowsArm64.includes("$url = '" + arm64 + "'"));
  assert.equal(INSTALLATION.windowsArm64.replace(arm64, x64), INSTALLATION.windows);
  for (const check of ['Get-FileHash', 'Get-AuthenticodeSignature', 'TimeStamperCertificate',
    'C64F3415A57F2D893B92976F8313C69C5D481D44F11EFB7DC0C5891106C225AF']) {
    assert.ok(INSTALLATION.windows.includes(check));
  }
});

test('Windows recommends the submitted Community version only when the matching local package is offered', async () => {
  for (const [revision, community] of [[3, true], [2, false], [4, false]]) {
    const version = '0.1.0.' + revision;
    const path = '/downloads/windows/production/0.1.0/x86_64/' + revision + '/chocolatey/branespace.' + version + '.nupkg';
    const result = await installerAvailability('windows', async (url) => url === '/install/chocolatey'
      ? new Response(null, { status: 204, headers: { Link: '<' + path + '>; rel="download"' } })
      : new Response(null, { status: 404 }));
    assert.equal(result.chocolateyCommunity, community);
    assert.equal(result.chocolateyPackage, path);
    if (community) assert.equal(INSTALLATION.chocolateyCommunity, 'choco install branespace --version=' + version);
  }
  const missing = await installerAvailability('windows', async () => new Response(null, { status: 404 }));
  assert.equal(missing.chocolatey, 'pending');
  assert.equal(missing.chocolateyCommunity, undefined);
});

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

function homebrewRoute(index, { status = 200, method = 'HEAD', channel = 'production', release = '0.1.0/19' } = {}) {
  const { homebrewAvailability } = load('src/worker/installers.ts', {
    Request, Response, require: () => ({
      parseInstallRelease: load('src/worker/downloads.ts').parseInstallRelease,
      applicationDownload: async request => {
        assert.equal(request.url, 'https://branespace.ai/downloads/updates/v1/stable/macos/arm64.json');
        return status === 200 ? Response.json({ releases: index }) : new Response(null, { status });
      },
    }),
  });
  return homebrewAvailability(new Request('https://branespace.ai/install/homebrew', { method }),
    { APPLICATION_INSTALL_RELEASE: release, APPLICATION_RELEASE_CHANNEL: channel });
}
const managed = { installation_owner: 'homebrew', version: '0.1.0', revision: 19, delivery: { sha256: managedHash } };

test('Homebrew exposes the published immutable recipe only for its available managed image, without external fetch', async () => {
  for (const index of [[], [{ ...managed, installation_owner: 'direct' }], [{ ...managed, revision: 1 }],
    [{ ...managed, delivery: { sha256: 'sha256:' + '1'.repeat(64) } }]]) {
    assert.equal((await homebrewRoute(index)).status, 404);
  }
  assert.equal((await homebrewRoute([managed], { channel: 'staging' })).status, 404);
  assert.equal((await homebrewRoute([managed], { release: '0.1.0/1' })).status, 404);
  assert.equal((await homebrewRoute([managed], { status: 404 })).status, 404);
  assert.equal((await homebrewRoute([managed], { status: 503 })).status, 503);
  assert.equal((await homebrewRoute([managed], { method: 'POST' })).status, 405);
  const result = await homebrewRoute([managed]);
  assert.equal(result.status, 204);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  assert.equal(result.headers.get('Link'), '<https://raw.githubusercontent.com/branespaceai/homebrew-tap/6e1ec29781d74a5beacbd8ce1f2ccab43adbc1fa/Casks/branespace.rb>; rel="describedby"');
  assert.equal(await publishedHomebrew(async (path, options) => {
    assert.equal(path, '/install/homebrew'); assert.equal(options.method, 'HEAD'); return result;
  }), true);
  assert.equal(await publishedHomebrew(async () => new Response('<html>fallback</html>')), false);
});

test('independent desktop updates preserve the public Homebrew tap only while its exact managed image remains offered', async () => {
  assert.equal((await homebrewRoute([managed],{release:'0.1.0/1;macos=1;windows=2'})).status,404);
  assert.equal((await homebrewRoute([managed],{release:'0.1.0/1;macos=2;windows=1'})).status,404);
  assert.equal((await homebrewRoute([managed],{release:'0.1.0/1;macos=5;windows=2'})).status,404);
  assert.equal((await homebrewRoute([managed],{release:'0.1.0/1;macos=6;windows=3'})).status,404);
  assert.equal((await homebrewRoute([managed],{release:'0.1.0/1;macos=7;windows=3'})).status,404);
  assert.equal((await homebrewRoute([managed],{release:'0.1.0/1;macos=8;windows=8'})).status,404);
  assert.equal((await homebrewRoute([managed],{release:'0.1.0/1;macos=9;windows=9'})).status,404);
  assert.equal((await homebrewRoute([managed],{release:'0.1.0/1;macos=10;windows=10'})).status,404);
  for (const release of ['0.1.0/1;macos=11;windows=13','0.1.0/1;macos=12;windows=13',
    '0.1.0/1;macos=13;windows=15','0.1.0/1;macos=14;windows=15',
    '0.1.0/1;macos=15;windows=13','0.1.0/1;macos=15;windows=15;windows-arm64=15',
    '0.1.0/1;macos=16;windows=13','0.1.0/1;macos=16;windows=15;windows-arm64=15',
    '0.1.0/1;macos=16;windows=16;windows-arm64=16',
    '0.1.0/1;macos=17;windows=13','0.1.0/1;macos=17;windows=15;windows-arm64=15',
    '0.1.0/1;macos=17;windows=16;windows-arm64=16','0.1.0/1;macos=17;windows=17;windows-arm64=17',
    '0.1.0/1;macos=18;windows=13','0.1.0/1;macos=18;windows=15;windows-arm64=15',
    '0.1.0/1;macos=18;windows=16;windows-arm64=16','0.1.0/1;macos=18;windows=17;windows-arm64=17',
    '0.1.0/1;macos=18;windows=18;windows-arm64=18']) {
    assert.equal((await homebrewRoute([managed], { release })).status, 404);
  }
  const previous = { ...managed, revision: 18, delivery: { sha256: 'sha256:29dd7c46f39d6d4d42b20e0082d0828fbe42b9f99534f3c918ef5868c6cd0f25' } };
  for (const release of ['0.1.0/1;macos=19;windows=13','0.1.0/1;macos=19;windows=15;windows-arm64=15',
    '0.1.0/1;macos=19;windows=16;windows-arm64=16','0.1.0/1;macos=19;windows=17;windows-arm64=17',
    '0.1.0/1;macos=19;windows=18;windows-arm64=18','0.1.0/1;macos=19;windows=19;windows-arm64=19',
    '0.1.0/1;macos=20;windows=19;windows-arm64=19']) {
    assert.equal((await homebrewRoute([previous, managed], { release })).status, 204);
    assert.equal((await homebrewRoute([previous], { release })).status, 404);
    assert.equal((await homebrewRoute([{ ...managed, revision: 1 }], { release })).status, 404);
    assert.equal((await homebrewRoute([{ ...managed, delivery: { sha256: 'sha256:' + '1'.repeat(64) } }], { release })).status, 404);
  }
});

test('the Windows switch guide shares the verified signer and policy with both first-party installers', () => {
  const security = load('../../packages/brand/src/index.ts');
  const { windowsSwitchToChocolatey: block } = load('../docs/src/lib/windowsSwitchToChocolatey.ts', { require: () => security });
  for (const fragment of [security.windowsInstallerFileVerification, security.windowsPowerShellPolicy]) {
    for (const command of [block, INSTALLATION.windows, INSTALLATION.windowsArm64]) assert.ok(command.includes(fragment));
  }
  assert.doesNotMatch(block, /Invoke-Expression|\biex\b|\bBypass\b|\bUnblock-File\b|\.\s*inspect_pending\.ps1/i);
  assert.match(block, /MaximumRedirection=0/);
  assert.match(block, /\$status\.RecoveryInstaller -cne "\$base\/\$revision\/install\.ps1"/);
  assert.match(block, /\$repair\.request_id -cne \$request/);
  assert.match(block, /\$receipt\.completed -isnot \[bool\]/);
});

test('the Windows switch command stages the exact local package before repair and prints the next command only after confirmed removal', () => {
  const shared = load('../../packages/brand/src/index.ts');
  const { windowsSwitchToChocolatey: block, chocolateyAfterRemoval } = load('../docs/src/lib/windowsSwitchToChocolatey.ts', { require: () => shared });
  assert.equal(chocolateyAfterRemoval, 'choco install branespace --source . --yes');
  assert.equal(block.split(chocolateyAfterRemoval).length, 2);
  const steps = ["'MSVCP140.dll'", 'Save-OfficialFile "$base/11/chocolatey/branespace.0.1.0.11.nupkg"',
    'Length -ne 30526', "Invoke-SignedAction $installer 'Repair' $request", "Confirm-Receipt $repair 'repair'",
    "Invoke-SignedAction $installer 'Uninstall' ''", "Confirm-Receipt $removed 'remove'", 'Set-Location -LiteralPath $stage',
    "Write-Output '" + chocolateyAfterRemoval + "'"];
  let previous = -1;
  for (const step of steps) {
    const index = block.indexOf(step);
    assert.ok(index > previous, step);
    previous = index;
  }
  assert.match(block, /09354106c5276abb6f64b51907dd1d539fdfdfe66bd74fdb20efa2965371ed16/);
  assert.doesNotMatch(block, /Remove-Item|-Recurse|\[IO\.Directory\]::Delete\([^)]*\$true\)/i);
});
