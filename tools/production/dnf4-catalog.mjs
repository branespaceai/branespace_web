/** Bind each served DNF4 index and every retained application/helper pair to the selected native output. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { gunzipSync, zstdDecompressSync } from 'node:zlib';
import { linuxApplicationPackage } from '../../apps/site/scripts/prepare-linux-release.mjs';
import { readReleaseMetadata } from '../../apps/site/scripts/stage-application-object.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const utf8 = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const inspector = fileURLToPath(new URL('dnf4-catalog.py', import.meta.url));

function inspect(document, args = []) {
  return execFileSync('/usr/bin/python3', ['-I', '-S', '-B', inspector, ...args], { input: JSON.stringify(document),
    maxBuffer: 65536, timeout: 15000, env: { PATH: '/usr/bin:/bin', LC_ALL: 'C' }, stdio: ['pipe', 'pipe', 'pipe'] });
}

export async function verifyDnf4Catalog(report, plan, active) {
  const prefix = '/downloads/linux/production/dnf/' + report.dnf_distribution + '/' + report.architecture + '/';
  const files = new Map(plan.files.map(file => [file.path.slice(prefix.length), file]));
  const root = files.get('repodata/repomd.xml'), previous = report.dnf_predecessor;
  assert.ok(root, 'Missing signed DNF 4 catalog.');
  const metadata = [...files.entries()].filter(([name]) => name.startsWith('repodata/') &&
    name !== 'repodata/repomd.xml' && name !== 'repodata/repomd.xml.asc').map(([path, file]) => ({ path, size: file.size, sha256: file.sha256 }));
  const read = async file => {
    const bytes = await readReleaseMetadata(file.file);
    assert.ok(bytes.length === file.size && sha(bytes) === file.sha256, 'Selected DNF 4 metadata changed.');
    return bytes;
  };
  async function index(repomd) {
    const result = JSON.parse(inspect({ repomd, metadata }, ['--root']));
    const file = files.get(result.primary.path);
    const expand = file.path.endsWith('.gz') ? gunzipSync : zstdDecompressSync;
    const xml = expand(await read(file), { maxOutputLength: 1024 * 1024 });
    assert.ok(xml.length === result.primary.size && sha(xml) === result.primary.openSha, 'Opened DNF 4 primary differs.');
    return { text: utf8(xml), paths: result.paths };
  }
  const current = await index(utf8(await read(root)));
  const oldRoot = active?.get(root.path);
  const same = oldRoot && oldRoot.sha256 === root.sha256;
  if (oldRoot && !same) assert.ok(previous, 'An update needs the active DNF 4 predecessor.');
  const allowed = new Set(current.paths);
  let old;
  if (previous) {
    assert.ok(active && oldRoot, 'The DNF 4 predecessor requires the active distribution.');
    if (!same) assert.ok(sha(previous.repomd) === oldRoot.sha256 && Buffer.byteLength(previous.repomd) === oldRoot.size,
      'The original DNF 4 predecessor differs from the active signed catalog.');
    old = await index(previous.repomd);
    for (const [path, original] of active) {
      if (!path.startsWith(prefix + 'packages/') && !/^repodata\/[a-f0-9]{64}-/.test(path.slice(prefix.length))) continue;
      if (!path.startsWith(prefix)) continue;
      const name = path.slice(prefix.length), held = files.get(name);
      assert.ok(held && original.sha256 === held.sha256 && original.size === held.size,
        'All previously mapped DNF 4 packages and immutable indexes must remain available.');
      if (name.startsWith('repodata/')) allowed.add(name);
    }
    for (const name of old.paths) assert.ok(active.get(prefix + name)?.sha256 === files.get(name).sha256,
      'An earlier signed catalog references an unrecognized immutable index.');
  }
  assert.deepEqual(new Set(metadata.map(file => file.path)), allowed, 'Unexpected DNF 4 metadata.');
  const app = linuxApplicationPackage(report, plan.files), helper = report.transaction_helper;
  inspect({ primary: current.text, arch: helper.architecture, version: helper.version, release: helper.release, helper: helper.name,
    ...(old ? { previous: { revision: previous.revision, primary: old.text } } : {}),
    packages: Object.fromEntries([...files.entries()].filter(([p]) => p.startsWith('packages/')).map(([, f]) => [f.sha256, f.size])),
    current: { branespace: { sha256: app.sha256, size: app.size }, [helper.name]: { sha256: helper.signed_package_sha256, size: helper.signed_bytes } } });
}
