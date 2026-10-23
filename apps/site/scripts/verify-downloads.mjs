/** Disposable local R2 rehearsal. No remote access, application package or publisher. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { getPlatformProxy } from 'wrangler';

process.env.WRANGLER_SEND_METRICS = 'false';
const directory = await mkdtemp(join(tmpdir(), 'branespace-download-rehearsal-'));
let proxy;
try {
  const configPath = join(directory, 'wrangler.json');
  await writeFile(configPath, JSON.stringify({
    name: 'branespace-download-local-rehearsal', compatibility_date: '2026-08-05',
    r2_buckets: [{ binding: 'APPLICATION_RELEASES', bucket_name: 'disposable-local-applications' }],
  }));
  const source = await readFile(new URL('../src/worker/downloads.ts', import.meta.url), 'utf8');
  await writeFile(join(directory, 'downloads.mjs'), ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText);
  const { applicationDownload, parseDownloadManifest } = await import(pathToFileURL(join(directory, 'downloads.mjs')));
  proxy = await getPlatformProxy({ configPath, envFiles: [], persist: false, remoteBindings: false });
  const bucket = proxy.env.APPLICATION_RELEASES;
  const bytes = new TextEncoder().encode('Inert local R2 delivery rehearsal. No application.\n');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const key = `sha256/${sha256}`;
  const first = await bucket.put(key, bytes, { sha256, onlyIf: { etagDoesNotMatch: '*' } });
  assert.ok(first);
  const replacement = await bucket.put(key, 'changed', { onlyIf: { etagDoesNotMatch: '*' } });
  assert.equal(replacement, null, 'Conditional publication must not overwrite an existing key.');
  await assert.rejects(bucket.put('wrong-checksum', bytes, { sha256: '0'.repeat(64) }));
  assert.equal(await bucket.head('wrong-checksum'), null);

  // Cover package filenames extracted from optional regex captures.
  const coordinates = [
    ['apt/arm64/dists/staging/Release', 'Release', false],
    ['apt/x86_64/dists/staging/main/binary-amd64/Packages.gz', 'Packages.gz', false],
    [`apt/arm64/dists/staging/main/binary-arm64/by-hash/SHA256/${sha256}`, sha256, true],
    [`dnf/x86_64/packages/${sha256}.rpm`, `${sha256}.rpm`, true],
    ['dnf/arm64/repodata/repomd.xml', 'repomd.xml', false],
    ['dnf/arm64/repodata/repomd.xml.asc', 'repomd.xml.asc', false],
    [`dnf/x86_64/repodata/${sha256}-primary.xml.gz`, `${sha256}-primary.xml.gz`, true],
  ];
  for (const [relative, filename, immutable] of coordinates) {
    const path = `/downloads/linux/staging/${relative}`;
    const manifest = JSON.stringify({ schemaVersion: 1, files: [{ path, sha256, size: bytes.length }] });
    const file = parseDownloadManifest(manifest, 'staging').get(path);
    assert.equal(file.filename, filename);
    assert.equal(file.immutable, immutable);
  }
  for (const relative of ['apt/arm64/dists/staging/main/binary-amd64/Packages',
    'apt/arm64/dists/staging/main/binary-arm64/', 'dnf/arm64/repodata/']) {
    const path = `/downloads/linux/staging/${relative}`;
    assert.throws(() => parseDownloadManifest(JSON.stringify({
      schemaVersion: 1, files: [{ path, sha256, size: bytes.length }],
    }), 'staging'));
  }

  const path = '/downloads/0.0.0rc1/macos-27.0.1/arm64/1/install.sh';
  const env = {
    APPLICATION_RELEASES: bucket,
    APPLICATION_DOWNLOADS: JSON.stringify({ schemaVersion: 1, files: [{ path, sha256, size: bytes.length }] }),
  };
  for (const method of ['GET', 'HEAD']) {
    const response = await applicationDownload(new Request(`https://example.invalid${path}`, { method }), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Length'), String(bytes.length));
    const body = new Uint8Array(await response.arrayBuffer());
    assert.deepEqual(body, method === 'HEAD' ? new Uint8Array() : bytes);
  }

  const catalog = '/downloads/linux/staging/apt/arm64/dists/staging/InRelease';
  const packagePath = `/downloads/linux/staging/apt/arm64/pool/${sha256}.deb`;
  env.APPLICATION_RELEASE_CHANNEL = 'staging';
  env.APPLICATION_DOWNLOADS = JSON.stringify({ schemaVersion: 1, files: [
    { path: catalog, sha256, size: bytes.length },
    { path: packagePath, sha256, size: bytes.length },
  ] });
  const request = value => new Request(`https://example.invalid${value}`);
  const initial = await applicationDownload(request(catalog), env);
  assert.equal(initial.status, 200);
  assert.equal(initial.headers.get('Cache-Control'), 'no-store, no-transform');
  assert.deepEqual(new Uint8Array(await initial.arrayBuffer()), bytes);
  const packaged = await applicationDownload(request(packagePath), env);
  assert.match(packaged.headers.get('Cache-Control'), /immutable/);
  assert.deepEqual(new Uint8Array(await packaged.arrayBuffer()), bytes);

  const windows = '/downloads/windows/staging/0.1.0rc1/x86_64/1/';
  const windowsFiles = ['install.ps1', 'payload.json', 'payload.cat', 'application.zip', 'BranespaceInstaller.exe'];
  env.APPLICATION_DOWNLOADS = JSON.stringify({ schemaVersion: 1, files: windowsFiles.map(name =>
    ({ path: windows + name, sha256, size: bytes.length })) });
  for (const name of windowsFiles) for (const method of ['GET', 'HEAD']) {
    const response = await applicationDownload(new Request(`https://example.invalid${windows}${name}`, { method }), env);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Cache-Control'), /immutable/);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), method === 'GET' ? bytes : new Uint8Array());
  }
  assert.equal((await applicationDownload(request(windows.replace('/staging/', '/production/') + 'install.ps1'), env)).status, 404);

  const nextBytes = new TextEncoder().encode('Inert replacement catalog. No application.\n');
  const nextHash = createHash('sha256').update(nextBytes).digest('hex');
  await bucket.put(`sha256/${nextHash}`, nextBytes, { sha256: nextHash, onlyIf: { etagDoesNotMatch: '*' } });
  env.APPLICATION_DOWNLOADS = JSON.stringify({ schemaVersion: 1, files: [
    { path: catalog, sha256: nextHash, size: nextBytes.length },
    { path: packagePath, sha256, size: bytes.length },
  ] });
  const updated = await applicationDownload(new Request(`https://example.invalid${catalog}`, {
    headers: { 'If-None-Match': initial.headers.get('ETag') },
  }), env);
  assert.equal(updated.status, 200);
  assert.equal(updated.headers.get('Cache-Control'), 'no-store, no-transform');
  assert.deepEqual(new Uint8Array(await updated.arrayBuffer()), nextBytes);
  assert.equal((await applicationDownload(request(catalog.replace('/staging/', '/production/')), env)).status, 404);
  assert.equal((await applicationDownload(request(catalog), { ...env, APPLICATION_RELEASE_CHANNEL: undefined })).status, 503);
  await bucket.delete(`sha256/${nextHash}`);
  assert.equal((await applicationDownload(request(catalog), env)).status, 503);
  await bucket.delete(key);
  assert.equal((await applicationDownload(request(packagePath), env)).status, 503);
  console.log(JSON.stringify({ mode: 'R&D', remote: false, checks: [
    'conditional-put-refuses-replacement', 'wrong-checksum-rejected',
    'R2-checksum-and-stream-roundtrip', 'HEAD-metadata-only', 'missing-object-fails-closed',
    'Linux-immutable-package-roundtrip', 'Linux-catalog-replacement-no-stale-response',
    'Linux-channel-isolation', 'Windows-five-file-GET-and-HEAD', 'Windows-channel-isolation',
  ] }));
} finally {
  await proxy?.dispose();
  await rm(directory, { recursive: true, force: true });
}
