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
  const { applicationDownload } = await import(pathToFileURL(join(directory, 'downloads.mjs')));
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
  await bucket.delete(key);
  assert.equal((await applicationDownload(new Request(`https://example.invalid${path}`), env)).status, 503);
  console.log(JSON.stringify({ mode: 'R&D', remote: false, checks: [
    'conditional-put-refuses-replacement', 'wrong-checksum-rejected',
    'R2-checksum-and-stream-roundtrip', 'HEAD-metadata-only', 'missing-object-fails-closed',
  ] }));
} finally {
  await proxy?.dispose();
  await rm(directory, { recursive: true, force: true });
}
