/** Match the selected CentOS metadata and exact signed package pair from the native signing operation. */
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

export async function verifyDnf4Catalog(report, plan) {
  const prefix = '/downloads/linux/production/dnf/' + report.dnf_distribution + '/' + report.architecture + '/';
  const root = plan.files.find(file => file.path === prefix + 'repodata/repomd.xml');
  const primary = plan.files.filter(file => file.path.startsWith(prefix + 'repodata/') && /-primary\.xml\.(gz|zst)$/.test(file.path));
  assert.ok(root && primary.length === 1, 'Expected one DNF4 repomd and primary catalog.');
  const read = async file => {
    const bytes = await readReleaseMetadata(file.file);
    assert.ok(bytes.length === file.size && sha(bytes) === file.sha256, 'Selected DNF4 metadata changed.');
    return bytes;
  };
  const compressed = await read(primary[0]);
  const expand = primary[0].path.endsWith('.gz') ? gunzipSync : zstdDecompressSync;
  const xml = expand(compressed, { maxOutputLength: 1024 * 1024 });
  const app = linuxApplicationPackage(report, plan.files), helper = report.transaction_helper;
  const metadata = plan.files.filter(file => file.path.startsWith(prefix + 'repodata/') &&
    !file.path.endsWith('repomd.xml') && !file.path.endsWith('repomd.xml.asc'));
  const expected = {
    repomd: utf8(await read(root)), primary: utf8(xml), openedSha256: sha(xml), openedSize: xml.length,
    metadata: metadata.map(file => ({ path: file.path.slice(prefix.length), size: file.size, sha256: file.sha256 })),
    arch: helper.architecture, version: helper.version, release: helper.release, helper: helper.name,
    packages: { branespace: { sha256: app.sha256, size: app.size },
      [helper.name]: { sha256: helper.signed_package_sha256, size: helper.signed_bytes } },
  };
  execFileSync('/usr/bin/python3', ['-I', '-S', '-B', inspector], { input: JSON.stringify(expected),
    maxBuffer: 4096, timeout: 15000, env: { PATH: '/usr/bin:/bin', LC_ALL: 'C' }, stdio: ['pipe', 'pipe', 'pipe'] });
}
