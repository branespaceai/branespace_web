/** Focused tests use the real SDK against a disposable loopback S3 protocol fixture. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { chmod, link, mkdtemp, open, readFile, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { S3Client } from '@aws-sdk/client-s3';
import { inspectReceipt, readStagingCredentials, stageObject, STAGING_BUCKET } from './stage-application-object.mjs';

async function fixture({ size = 1009, mode = 'normal' } = {}) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'brane-upload-test-'));
  const file = join(root, 'inert-package');
  const handle = await open(file, 'wx', 0o600);
  const hash = createHash('sha256');
  const block = Buffer.alloc(65536, 'inert application upload fixture\n');
  for (let position = 0; position < size; position += block.length) {
    const part = block.subarray(0, Math.min(block.length, size - position));
    await handle.write(part); hash.update(part);
  }
  await handle.close();
  const sha256 = hash.digest('hex');
  const facts = { file, sha256, size, receipt: join(root, 'receipt.jsonl') };
  const state = { heads: 0, puts: 0, bodyBytes: 0, object: null, headers: null };
  const server = createServer(async (request, response) => {
    assert.equal(request.url.split('?')[0], `/${STAGING_BUCKET}/sha256/${sha256}`);
    assert.match(request.headers.authorization, /^AWS4-HMAC-SHA256 /);
    if (request.method === 'HEAD') {
      state.heads++;
      if (!state.object) { response.writeHead(404).end(); return; }
      const headers = { 'Content-Length': String(state.object.size), ETag: '"' + 'a'.repeat(32) + '"' };
      if (state.object.checksum) headers['x-amz-checksum-sha256'] = state.object.checksum;
      response.writeHead(200, headers).end(); return;
    }
    assert.equal(request.method, 'PUT');
    state.puts++; state.headers = request.headers;
    const incoming = createHash('sha256');
    for await (const part of request) { incoming.update(part); state.bodyBytes += part.length; }
    const actual = incoming.digest('base64');
    assert.equal(state.bodyBytes, size);
    assert.equal(request.headers['content-length'], String(size));
    assert.equal(request.headers['if-none-match'], '*');
    assert.equal(request.headers['x-amz-checksum-sha256'], actual);
    state.object = { size, checksum: actual };
    if (mode === 'drop-after-store') { request.socket.destroy(); return; }
    if (mode === 'source-change') await writeFile(file, Buffer.alloc(size, 'changed'));
    if (mode === 'conflict') {
      response.writeHead(412, { 'Content-Type': 'application/xml' });
      response.end('<Error><Code>PreconditionFailed</Code></Error>'); return;
    }
    response.writeHead(200, { 'x-amz-checksum-sha256': actual }).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const client = new S3Client({ endpoint: `http://127.0.0.1:${server.address().port}`, region: 'auto',
    forcePathStyle: true, credentials: { accessKeyId: 'fixture-access', secretAccessKey: 'fixture-secret' },
    maxAttempts: 1, requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
  });
  return { root, facts, state, client,
    async close() { client.destroy(); await new Promise(resolve => server.close(resolve)); await rm(root, { recursive: true, force: true }); },
  };
}

const streamMiB = Number(process.env.BRANESPACE_UPLOAD_TEST_MIB ?? 8);
assert.ok([8, 300].includes(streamMiB), 'Select the focused 8 MiB or full-size 300 MiB rehearsal.');
test(`the SDK streams ${streamMiB} MiB with an exact checksum and absent-key condition`, async () => {
  const f = await fixture({ size: streamMiB * 1024 ** 2 + 17 });
  try {
    const result = await stageObject(f.facts, f.client);
    assert.equal(result.present, true);
    assert.equal(result.publicationEligible, false);
    assert.equal(result.writeOutcome, 'acknowledged');
    assert.equal(f.state.puts, 1);
    assert.equal(f.state.bodyBytes, f.facts.size);
    assert.equal((await stat(f.facts.receipt)).mode & 0o777, 0o600);
    const lines = (await readFile(f.facts.receipt, 'utf8')).trimEnd().split('\n').map(JSON.parse);
    assert.deepEqual(lines.map(item => item.phase), ['input_verified', 'put_intent', 'put_returned', 'present_verified']);
    assert.ok(lines.every(item => item.sha256 === f.facts.sha256));
  } finally { await f.close(); }
});

test('an existing exact object is reused without uploading or replacing it', async () => {
  const f = await fixture();
  try {
    f.state.object = { size: f.facts.size, checksum: Buffer.from(f.facts.sha256, 'hex').toString('base64') };
    assert.equal((await stageObject(f.facts, f.client)).writeOutcome, 'not_attempted');
    assert.equal(f.state.puts, 0);
  } finally { await f.close(); }
});

test('missing, different and composite stored checksums cannot authorize reuse', async () => {
  for (const checksum of [undefined, 'bad-checksum', 'bad-checksum-2']) {
    const f = await fixture();
    try {
      f.state.object = { size: f.facts.size, checksum };
      await assert.rejects(stageObject(f.facts, f.client), { code: 'stored_object_not_verified' });
      assert.equal(f.state.puts, 0);
    } finally { await f.close(); }
  }
});

test('wrong source bytes or size cause no network effect', async () => {
  const f = await fixture();
  try {
    await assert.rejects(stageObject({ ...f.facts, sha256: '0'.repeat(64) }, f.client), { code: 'input_checksum_mismatch' });
    await assert.rejects(stageObject({ ...f.facts, size: 1 }, f.client), { code: 'input_size_mismatch' });
    assert.equal(f.state.heads, 0); assert.equal(f.state.puts, 0);
  } finally { await f.close(); }
});

test('indirect, shared and writable inputs are refused before network access', async () => {
  const f = await fixture();
  try {
    const alias = join(f.root, 'alias');
    await symlink(f.facts.file, alias);
    await assert.rejects(stageObject({ ...f.facts, file: alias }, f.client), { code: 'indirect_input_path' });
    await rm(alias);
    await link(f.facts.file, alias);
    await assert.rejects(stageObject(f.facts, f.client), { code: 'input_custody_invalid' });
    await rm(alias);
    await chmod(f.facts.file, 0o666);
    await assert.rejects(stageObject(f.facts, f.client), { code: 'input_custody_invalid' });
    assert.equal(f.state.heads, 0); assert.equal(f.state.puts, 0);
  } finally { await f.close(); }
});

test('existing receipts are never overwritten', async () => {
  const f = await fixture();
  try {
    await writeFile(f.facts.receipt, 'retain this evidence', { mode: 0o600 });
    await assert.rejects(stageObject(f.facts, f.client));
    assert.equal(await readFile(f.facts.receipt, 'utf8'), 'retain this evidence');
    assert.equal(f.state.puts, 0);
  } finally { await f.close(); }
});

test('a concurrent conditional refusal is resolved by exact metadata, without another PUT', async () => {
  const f = await fixture({ mode: 'conflict' });
  try {
    assert.equal((await stageObject(f.facts, f.client)).writeOutcome, 'conditional_refusal');
    assert.equal(f.state.puts, 1);
  } finally { await f.close(); }
});

test('an uncertain write is not retried; receipt inspection observes it without claiming its outcome', async () => {
  const f = await fixture({ mode: 'drop-after-store' });
  try {
    await assert.rejects(stageObject(f.facts, f.client), { code: 'put_outcome_unknown_inspect_receipt' });
    assert.equal(f.state.puts, 1);
    const observed = await inspectReceipt(f.facts.receipt, f.client);
    assert.equal(observed.observation, 'present_verified');
    assert.equal(observed.lastRecordedPhase, 'put_outcome_unknown');
    assert.equal(observed.publicationEligible, false);
    assert.equal(f.state.puts, 1);
    const journal = await readFile(f.facts.receipt, 'utf8');
    assert.ok(!journal.includes('fixture-secret') && !journal.includes('Authorization'));
    f.state.object = null;
    assert.equal((await inspectReceipt(f.facts.receipt, f.client)).observation, 'absent_at_observation');
  } finally { await f.close(); }
});

test('changing the source during upload is recorded even if the remote bytes match', async () => {
  const f = await fixture({ mode: 'source-change' });
  try {
    await assert.rejects(stageObject(f.facts, f.client), { code: 'input_changed_after_upload' });
    assert.match(await readFile(f.facts.receipt, 'utf8'), /"phase":"source_changed"/);
    assert.equal(f.state.puts, 1);
  } finally { await f.close(); }
});

test('receipt inspection rejects truncation and a changed bucket without network access', async () => {
  const f = await fixture();
  try {
    await writeFile(f.facts.receipt, '{"unfinished":', { mode: 0o600 });
    await assert.rejects(inspectReceipt(f.facts.receipt, f.client), { code: 'incomplete_upload_receipt' });
    await writeFile(f.facts.receipt, JSON.stringify({ schemaVersion: 1, scope: 'staging-application-object',
      bucket: 'production', key: `sha256/${f.facts.sha256}`, sha256: f.facts.sha256, size: f.facts.size }) + '\n');
    await assert.rejects(inspectReceipt(f.facts.receipt, f.client), { code: 'invalid_upload_receipt' });
    assert.equal(f.state.heads, 0);
  } finally { await f.close(); }
});

test('credential loading selects only a private static R2 profile without process or role fallback', async () => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'brane-credentials-test-'));
  const file = join(root, 'credentials');
  const profile = '[branespace-releases-staging]\n';
  const accessKeyId = 'a'.repeat(32);
  const secretAccessKey = 'b'.repeat(64);
  const staticFields = `aws_access_key_id=${accessKeyId}\naws_secret_access_key=${secretAccessKey}\n`;
  try {
    await writeFile(file, `[unrelated]\ncredential_process=must-not-execute\n${profile}${staticFields}`, { mode: 0o600 });
    assert.deepEqual(await readStagingCredentials(file), { accessKeyId, secretAccessKey });
    for (const invalid of [
      `[default]\n${staticFields}`, `${profile}credential_process=must-not-execute\n`,
      `${profile}${staticFields}role_arn=must-not-assume\n`,
      `${profile}${staticFields}${profile}${staticFields}`,
      `${profile}${staticFields}aws_access_key_id=${accessKeyId}\n`,
    ]) {
      await writeFile(file, invalid);
      await assert.rejects(readStagingCredentials(file));
    }
    await writeFile(file, profile + staticFields);
    await chmod(file, 0o644);
    await assert.rejects(readStagingCredentials(file), { code: 'input_custody_invalid' });
  } finally { await rm(root, { recursive: true, force: true }); }
});
