import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { architectureLabel, publishedArchitectures } from '../src/api/published-architectures.ts';

const plugin = {
  id: 'ai.branespace.channel.imessage',
  currentVersion: '0.1.4',
  compatibility: { kernel: '0.1.0', platforms: ['darwin'] },
  versions: [{ version: '0.1.4', status: 'published', signatureStatus: 'registry-signed',
    manifestSha256: 'a'.repeat(64), artifactSha256: 'b'.repeat(64), artifactSizeBytes: 123 }],
};
const release = {
  schemaVersion: 1, profile: 'branespace.registry.package.v1', pluginId: plugin.id, version: plugin.currentVersion,
  manifestSha256: plugin.versions[0].manifestSha256,
  package: { target: `packages/${plugin.versions[0].artifactSha256}.bspkg`, sha256: plugin.versions[0].artifactSha256, sizeBytes: 123 },
  compatibility: { coreVersion: '0.1.0', platforms: ['darwin'], architectures: ['arm64'] },
};
const path = `releases/${plugin.id}/${plugin.currentVersion}.json`;
const prefix = '/api/registry/v1/tuf/';

function fixture(document = release, served = document) {
  const bytes = JSON.stringify(document);
  const digest = createHash('sha256').update(bytes).digest('hex');
  const routes = new Map([
    [prefix + 'metadata/targets.json', JSON.stringify({ signed: { _type: 'targets',
      targets: { [path]: { length: Buffer.byteLength(bytes), hashes: { sha256: digest } } } } })],
    [prefix + `targets/releases/${plugin.id}/${digest}.${plugin.currentVersion}.json`, JSON.stringify(served)],
  ]);
  const reads = [];
  const read = async (url, options) => {
    assert.equal(options.credentials, 'omit');
    reads.push(url);
    return new Response(routes.get(url), { status: routes.has(url) ? 200 : 404 });
  };
  return { read, reads, routes };
}

test('the detail page reads only the selected committed descriptor and distinguishes Apple silicon', async () => {
  const api = fixture();
  assert.deepEqual(await publishedArchitectures(plugin, api.read), ['arm64']);
  assert.deepEqual(api.reads, [...api.routes.keys()]);
  assert.equal(architectureLabel('arm64', ['darwin']), 'Apple silicon (ARM64)');
  assert.equal(architectureLabel('x86_64', ['darwin']), 'Intel (x86-64)');
});

test('a multiplatform release displays both declared architectures without a machine-specific name', async () => {
  const platforms = ['darwin', 'linux', 'win32'];
  const api = fixture({ ...release, compatibility: { ...release.compatibility, platforms, architectures: ['arm64', 'x86_64'] } });
  const arch = await publishedArchitectures({ ...plugin, compatibility: { ...plugin.compatibility, platforms } }, api.read);
  assert.deepEqual(arch?.map(item => architectureLabel(item, platforms)), ['ARM64', 'x86-64']);
});

test('missing, corrupt, mismatched and undeclared releases provide no architecture label', async () => {
  const absent = fixture();
  absent.routes.clear();
  assert.equal(await publishedArchitectures(plugin, absent.read), undefined);
  const corrupt = fixture(release, { ...release, pluginId: 'ai.branespace.channel.imessagf' });
  assert.equal(await publishedArchitectures(plugin, corrupt.read), undefined);
  for (const document of [
    { ...release, schemaVersion: 2 },
    { ...release, profile: 'unsupported' },
    { ...release, pluginId: 'ai.branespace.other' },
    { ...release, version: '0.1.5' },
    { ...release, manifestSha256: 'c'.repeat(64) },
    { ...release, package: { ...release.package, sha256: 'd'.repeat(64) } },
    { ...release, package: { ...release.package, target: 'packages/a-different-release.bspkg' } },
    { ...release, package: { ...release.package, sizeBytes: 999 } },
    { ...release, compatibility: { ...release.compatibility, platforms: ['linux'] } },
    { ...release, compatibility: { ...release.compatibility, architectures: [] } },
    { ...release, compatibility: { ...release.compatibility, architectures: ['arm64','arm64'] } },
    { ...release, compatibility: { ...release.compatibility, architectures: ['unknown'] } },
  ]) assert.equal(await publishedArchitectures(plugin, fixture(document).read), undefined);
});

test('unpublished, absent and unsigned current versions make no TUF requests', async () => {
  const api = fixture();
  for (const versions of [[], [{...plugin.versions[0], status: 'yanked'}],
    [{...plugin.versions[0], signatureStatus: 'prototype-unsigned'}]]) {
    assert.equal(await publishedArchitectures({...plugin, versions}, api.read), undefined);
  }
  assert.deepEqual(api.reads, []);
});
