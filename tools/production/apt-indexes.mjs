/** Check the native signer's distro-specific, clearsigned APT catalog against its actual package bytes. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { compareAptRevisions } from '../../apps/site/scripts/prepare-linux-release.mjs';
import { readReleaseMetadata, verifySource } from '../../apps/site/scripts/stage-application-object.mjs';
import { isProductionAptDistribution } from '../../apps/site/src/worker/downloads.ts';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const utf8 = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
function field(text, name) {
  const values = text.split('\n').filter(line => line.startsWith(name + ':'));
  assert.equal(values.length, 1, 'Missing or repeated APT control field.');
  return values[0].slice(name.length + 1).trim();
}

function packageStanzas(bytes) {
  const result = new Map();
  for (const stanza of utf8(bytes).replace(/\n{1,2}$/, '').split('\n\n')) {
    const version = field(stanza, 'Version');
    assert.ok(!result.has(version), 'Repeated APT package version.');
    result.set(version, stanza);
  }
  return result;
}

/** Read only the native dpkg-deb builder's gzip control member. Keep the package payload on disk. */
async function debianControl(handle, archiveSize) {
  async function read(offset, length) {
    assert.ok(offset + length <= archiveSize, 'Truncated Debian archive.');
    const buffer = Buffer.alloc(length);
    let done = 0;
    while (done < length) {
      const { bytesRead } = await handle.read(buffer, done, length - done, offset + done);
      assert.ok(bytesRead, 'Truncated Debian archive.');
      done += bytesRead;
    }
    return buffer;
  }
  assert.equal((await read(0, 8)).toString('ascii'), '!<arch>\n', 'Invalid Debian archive.');
  let offset = 8, compressed;
  for (const name of ['debian-binary', 'control.tar.gz', 'data.tar.gz']) {
    const header = (await read(offset, 60)).toString('ascii');
    assert.equal(header.slice(58), '\x60\n', 'Invalid Debian archive member.');
    assert.equal(header.slice(0, 16).trimEnd().replace(/\/$/, ''), name, 'Unexpected Debian archive member.');
    const length = header.slice(48, 58).trim();
    assert.match(length, /^[0-9]{1,10}$/);
    const size = Number(length);
    offset += 60;
    assert.ok(size > 0 && size <= archiveSize - offset, 'Invalid Debian archive member size.');
    if (name === 'debian-binary') {
      assert.ok(size === 4 && (await read(offset, size)).toString('ascii') === '2.0\n', 'Expected Debian binary format 2.0.');
    } else if (name === 'control.tar.gz') {
      assert.ok(size <= 16 * 1024 ** 2, 'Oversized Debian control archive.');
      compressed = await read(offset, size);
    }
    offset += size + (size % 2);
  }
  assert.equal(offset, archiveSize, 'Unexpected trailing Debian archive members.');
  const input = gunzipSync(compressed, { maxOutputLength: 64 * 1024 ** 2 });
  return utf8(execFileSync('/usr/bin/tar', ['-xOf', '-', './control'], {
    input, maxBuffer: 65536, timeout: 30000, env: { PATH: '/usr/bin:/bin', LC_ALL: 'C' }, stdio: ['pipe', 'pipe', 'pipe'],
  }));
}

export async function verifyDebControl(file, expected) {
  const control = await verifySource(file, debianControl);
  for (const key of ['Package', 'Version', 'Architecture', 'X-Branespace-APT-Distribution']) {
    assert.equal(field(control, key), expected[key], 'The native DEB belongs to a different package, architecture or distribution.');
  }
}

export function aptCatalogScope(path) {
  const match = /^\/downloads\/linux\/production\/apt\/([^/]+\/[^/]+)\/(arm64|x86_64)\/dists\/production\/InRelease$/.exec(path);
  if (!match || !isProductionAptDistribution(match[1])) return null;
  return { distribution: match[1], arch: match[2] === 'arm64' ? 'arm64' : 'amd64', dist: path.slice(0, -'InRelease'.length) };
}

// The native authority verifies the signature. Decode the exact approved signed cleartext for the object store readback.
function signedCatalog(signed) {
  const wrapper = /^-----BEGIN PGP SIGNED MESSAGE-----\n(?:Hash: [^\n]+\n)+\n([\s\S]+?\n)-----BEGIN PGP SIGNATURE-----\n[\s\S]+\n-----END PGP SIGNATURE-----\n?$/.exec(signed.replaceAll('\r\n', '\n'));
  assert.ok(wrapper, 'Invalid clearsigned APT release.');
  return wrapper[1].replace(/^- /gm, '');
}

/** Check the current signed root and index objects in this feed, including previously selected files. */
export function validateAptCatalog(signed, scope, names) {
  const release = signedCatalog(signed);
  assert.equal(sha(Buffer.from(release)), names.get(scope.dist + 'Release')?.sha256,
    'Clearsigned release does not contain the selected catalog.');
  for (const [key, value] of Object.entries({ Suite: 'production', Codename: 'production', Architectures: scope.arch,
    Components: 'main', 'Acquire-By-Hash': 'yes', 'X-Branespace-APT-Distribution': scope.distribution })) {
    assert.equal(field(release, key), value, 'APT release coordinate differs.');
  }
  const now = Date.now(), issued = Date.parse(field(release, 'Date')), expires = Date.parse(field(release, 'Valid-Until'));
  assert.ok(Number.isFinite(issued) && issued <= now && Number.isFinite(expires) && expires > now,
    'The signed APT catalog must be current before publication.');
  const sections = release.split('\nSHA256:\n');
  assert.equal(sections.length, 2, 'One signed SHA-256 index inventory is required.');
  const entries = sections[1].trimEnd().split('\n').sort();
  const relative = 'main/binary-' + scope.arch + '/';
  const expectedEntries = ['Packages', 'Packages.gz'].map(name => {
    const alias = names.get(scope.dist + relative + name);
    const immutable = names.get(scope.dist + relative + 'by-hash/SHA256/' + alias?.sha256);
    assert.ok(alias && immutable && alias.sha256 === immutable.sha256 && alias.size === immutable.size,
      'The signed distribution index requires its own immutable by-hash file.');
    return ' ' + alias.sha256 + ' ' + alias.size + ' ' + relative + name;
  }).sort();
  assert.deepEqual(entries, expectedEntries, 'Signed APT catalog and selected indexes differ.');
  return expires;
}

export async function verifyAptIndexes(report, plan, active) {
  const arch = report.architecture === 'arm64' ? 'arm64' : 'amd64';
  const feed = '/downloads/linux/production/apt/' + report.apt_distribution + '/' + report.architecture + '/';
  const dist = feed + 'dists/production/';
  const names = new Map(plan.files.map(row => [row.path, row]));
  async function bytes(path) {
    const file = names.get(path);
    assert.ok(file, 'Missing local APT metadata.');
    const raw = await readReleaseMetadata(file.file);
    assert.ok(raw.length === file.size && sha(raw) === file.sha256, 'APT metadata bytes changed.');
    return raw;
  }

  const indexRel = 'main/binary-' + arch + '/';
  const index = await bytes(dist + indexRel + 'Packages');
  const compressed = await bytes(dist + indexRel + 'Packages.gz');
  assert.deepEqual(gunzipSync(compressed, { maxOutputLength: 65536 }), index, 'Compressed APT index disagrees.');
  const stanzas = packageStanzas(index);
  const prior = report.apt_predecessor;
  const currentVersion = report.package_coordinates.deb_version;
  const currentStanza = stanzas.get(currentVersion);
  assert.ok(currentStanza && field(currentStanza, 'SHA256') === report.input_package_sha256,
    'The selected native DEB must match its signed package version and digest.');
  const retainedVersions = new Set([currentVersion]);
  let previousPackages;
  if (prior) {
    assert.ok(active, 'The prior signed distribution index requires its active map.');
    // Both earlier by-hash objects must survive. Only the authenticated preceding plain index determines its history.
    for (const name of ['Packages', 'Packages.gz']) {
      const path = dist + indexRel, previous = active.get(path + name);
      const previousHash = path + 'by-hash/SHA256/' + previous?.sha256;
      const retained = names.get(previousHash), original = active.get(previousHash);
      assert.ok(previous && original && retained && original.sha256 === previous.sha256 && retained.sha256 === previous.sha256 &&
        original.size === previous.size && retained.size === previous.size, 'The prior signed distribution index must remain available by hash.');
      if (name === 'Packages') {
        previousPackages = await bytes(previousHash);
        const old = packageStanzas(previousPackages);
        const predecessor = old.get(prior.version);
        assert.ok(predecessor && field(predecessor, 'SHA256') === prior.sha256 &&
          field(predecessor, 'Size') === String(prior.size), 'The retained predecessor differs from the signed active package.');
        for (const [version, stanza] of old) {
          assert.equal(stanzas.get(version), stanza, 'The preceding signed APT package stanzas must be preserved exactly.');
          assert.ok(version === currentVersion || compareAptRevisions(version, prior.version) <= 0,
            'The selected predecessor must be the most recent preceding package.');
          const hash = field(stanza, 'SHA256'), mapped = active.get(feed + 'pool/' + hash + '.deb');
          assert.ok(mapped && mapped.sha256 === hash && String(mapped.size) === field(stanza, 'Size'),
            'Every preceding DEB must match its current protected distribution mapping.');
          retainedVersions.add(version);
        }
      }
    }
  }
  assert.equal(stanzas.size, retainedVersions.size, 'The APT index must contain exactly the retained versions and current candidate.');
  if (previousPackages) {
    assert.ok(index.length >= previousPackages.length && index.subarray(index.length - previousPackages.length).equals(previousPackages),
      'The previous signed APT index must remain an exact suffix in its original order.');
  }
  const packages = plan.files.filter(file => file.path.startsWith(feed + 'pool/'));
  assert.equal(packages.length, stanzas.size, 'The APT pool must match all signed package stanzas.');
  for (const [version, stanza] of stanzas) {
    const packageFile = names.get(feed + 'pool/' + field(stanza, 'SHA256') + '.deb');
    assert.ok(packageFile, 'The native package is absent from its distribution feed.');
    const expected = { Package: 'branespace', Version: version, Architecture: arch,
      'X-Branespace-APT-Distribution': report.apt_distribution,
      Filename: 'pool/' + packageFile.sha256 + '.deb', Size: String(packageFile.size), SHA256: packageFile.sha256 };
    for (const [key, value] of Object.entries(expected)) assert.equal(field(stanza, key), value, 'APT package coordinate differs.');
    await verifyDebControl(packageFile, expected);
  }

  await bytes(dist + 'Release');
  validateAptCatalog(utf8(await bytes(dist + 'InRelease')), aptCatalogScope(dist + 'InRelease'), names);
}
