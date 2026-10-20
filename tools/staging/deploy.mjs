/** Deploy one verified staging bundle once. Never signs, migrates or uploads releases. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseDownloadManifest } from '../../apps/site/src/worker/downloads.ts';
import { ACCOUNT, origin } from './targets.mjs';
import { command, environment, verify, WRANGLER } from './bundle.mjs';

async function settings(config, token, fetcher) {
  const response = await fetcher(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/workers/scripts/${config.name}/settings`, {
    method: 'GET', headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(30_000),
  });
  assert.ok(response.ok, `Cannot inspect existing staging Worker (HTTP ${response.status}).`);
  const value = await response.json();
  assert.equal(value.success, true, 'Staging settings inspection failed.');
  return validateSettings(config, value.result);
}

export function validateSettings(config, value) {
  assert.ok(Array.isArray(value?.bindings), 'Worker settings have no binding inventory.');
  const bindings = new Map(value.bindings.map(b => [b.name, b]));
  assert.equal(bindings.size, value.bindings.length, 'Duplicate Worker binding.');
  for (const [name, text] of Object.entries(config.vars)) {
    assert.equal(bindings.get(name)?.type, 'plain_text', 'Staging variable is absent or has changed type.');
    assert.ok(bindings.get(name).text === text, 'Staging identity/configuration drift; inspect before deployment.');
  }
  for (const db of config.d1_databases ?? []) {
    assert.equal(bindings.get(db.binding)?.type, 'd1');
    assert.ok(bindings.get(db.binding).id === db.database_id, 'Existing database differs.');
  }
  for (const bucket of config.r2_buckets ?? []) {
    assert.equal(bindings.get(bucket.binding)?.type, 'r2_bucket');
    assert.ok(bindings.get(bucket.binding).bucket_name === bucket.bucket_name, 'Existing bucket differs.');
  }
  const allowed = new Map([
    ['ASSETS', 'assets'], ...(config.send_email ? [['EMAIL', 'send_email']] : []),
    ...(config.d1_databases ?? []).map(db => [db.binding, 'd1']),
    ...(config.r2_buckets ?? []).map(bucket => [bucket.binding, 'r2_bucket']),
  ]);
  for (const binding of value.bindings) {
    if (['plain_text', 'json', 'secret_text', 'secret_key'].includes(binding.type)) continue;
    assert.ok(allowed.get(binding.name) === binding.type, 'An unrecognized live resource would be removed; inspect it first.');
  }
  if (config.name !== 'branespace-site-staging') return null;
  const map = bindings.get('APPLICATION_DOWNLOADS');
  assert.equal(map?.type, 'plain_text', 'Existing application download map is required.');
  try { parseDownloadManifest(map.text, 'staging'); }
  catch { throw new Error('Existing application download map is invalid; inspect it privately.'); }
  return createHash('sha256').update(map.text).digest('hex');
}

export async function health(app, fetcher) {
  const response = await fetcher(`${origin(app)}/`, { redirect: 'error', signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200, 'Staging homepage is not healthy.');
  assert.ok(response.headers.get('content-type')?.includes('text/html'), 'Staging homepage is not HTML.');
  if (app === 'id') {
    const discovery = await fetcher(`${origin(app)}/.well-known/openid-configuration`, {
      redirect: 'error', signal: AbortSignal.timeout(30_000),
    });
    assert.equal(discovery.status, 200); assert.equal((await discovery.json()).issuer, origin('id'));
  }
}

export async function deploy(output, revision, receiptPath, {
  token = process.env.CLOUDFLARE_API_TOKEN, fetcher = fetch,
  execute = (configPath) => command(process.execPath, [WRANGLER, 'deploy', '--config', configPath,
    '--keep-vars', '--experimental-auto-create=false'], { env: environment(true) }),
} = {}) {
  assert.ok(typeof token === 'string' && token.length > 0, 'A dedicated staging deployment token is required.');
  const { receipt, config, directory } = await verify(output, revision, true);
  const before = await settings(config, token, fetcher);
  const result = { app: receipt.app, revision, qualified: false, deploymentAttempted: false, state: 'prepared' };
  // External receipt: modifying a prepared bundle would invalidate its byte inventory.
  assert.ok(!resolve(receiptPath).startsWith(`${directory}/`), 'Keep deployment receipts outside the immutable bundle.');
  await writeFile(receiptPath, JSON.stringify(result, null, 2), { flag: 'wx', mode: 0o600 });
  try {
    result.deploymentAttempted = true; result.state = 'outcome_unknown';
    await writeFile(receiptPath, JSON.stringify(result, null, 2));
    await execute(join(directory, 'wrangler.json'));
    result.state = 'deployed_checks_pending';
    await writeFile(receiptPath, JSON.stringify(result, null, 2));
    const after = await settings(config, token, fetcher);
    assert.equal(after, before, 'Application download map changed; inspect concurrent publication. Do not roll it back automatically.');
    await health(receipt.app, fetcher);
    result.state = 'deployed'; result.homepageVerified = true;
    if (receipt.app === 'site') result.applicationDownloadsPreserved = true;
    await writeFile(receiptPath, JSON.stringify(result, null, 2));
    return result;
  } catch {
    // Never repeat a deployment or roll back independently published data after an uncertain result.
    await writeFile(receiptPath, JSON.stringify(result, null, 2));
    throw new Error(`Staging operation stopped (${result.state}). Inspect the receipt and current Worker version before another action.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    assert.equal(process.argv.length, 5, 'Use deploy.mjs BUNDLE EXPECTED_SHA NEW_RECEIPT.');
    console.log(JSON.stringify(await deploy(...process.argv.slice(2))));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
