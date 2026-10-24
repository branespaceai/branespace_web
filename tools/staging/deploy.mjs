/** Deploy one verified staging bundle once. Optional explicit application-map publication; never signs, migrates or uploads packages. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseDownloadManifest } from '../../apps/site/src/worker/downloads.ts';
import { ACCOUNT, origin } from './targets.mjs';
import { verify } from './bundle.mjs';
import { uploadAndDeploy, VERSION_ID } from './versions.mjs';
import { preparedDownloads } from './downloads.mjs';
import { verifyStoredDownloads } from '../../apps/site/scripts/stage-application-release.mjs';

async function metadata(config, path, token, fetcher) {
  const response = await fetcher(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/workers/scripts/${config.name}/${path}`, {
    method: 'GET', headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(30_000),
  });
  assert.ok(response.ok, `Cannot inspect existing staging Worker (HTTP ${response.status}).`);
  const value = await response.json();
  assert.equal(value.success, true, 'Staging settings inspection failed.');
  return value.result;
}

export async function inspectDeployment(config, token, fetcher) {
  const { deployments } = await metadata(config, 'deployments', token, fetcher);
  assert.ok(Array.isArray(deployments) && deployments.length > 0, 'An existing deployment is required.');
  const deployment = deployments[0];
  assert.match(deployment.id ?? '', VERSION_ID);
  assert.ok(Array.isArray(deployment.versions) && deployment.versions.length === 1,
    'A single fully active staging version is required.');
  const selected = deployment.versions[0];
  assert.equal(selected.percentage, 100, 'A single fully active staging version is required.');
  assert.match(selected.version_id ?? '', VERSION_ID);
  // Script settings can describe the latest upload before it serves any traffic.
  // Read bindings from the immutable version selected by the active deployment.
  const active = await metadata(config, `versions/${selected.version_id}`, token, fetcher);
  assert.equal(active.id, selected.version_id, 'Active version inspection returned a different version.');
  const catalog = validateSettings(config, active.resources);
  const subdomain = await metadata(config, 'subdomain', token, fetcher);
  assert.equal(subdomain.enabled, true, 'The staging workers.dev endpoint must already be enabled.');
  assert.equal(subdomain.previews_enabled, false, 'Version preview URLs must already be disabled.');
  const { schedules } = await metadata(config, 'schedules', token, fetcher);
  assert.ok(Array.isArray(schedules), 'Worker schedules are missing.');
  assert.deepEqual(schedules.map(item => item.cron).sort(), [...(config.triggers?.crons ?? [])].sort(),
    'Existing schedules differ; this operator does not change triggers.');
  return { catalog, deployment };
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
  execute = uploadAndDeploy, applicationRelease, inspectDownloads = verifyStoredDownloads,
} = {}) {
  assert.ok(typeof token === 'string' && token.length > 0, 'A dedicated staging deployment token is required.');
  const { receipt, config, directory } = await verify(output, revision, true);
  const publication = applicationRelease === undefined ? null : await preparedDownloads(applicationRelease);
  if (publication) assert.equal(receipt.app, 'site', 'Only the staging Site may publish application downloads.');
  const before = await inspectDeployment(config, token, fetcher);
  if (publication) {
    assert.equal(before.catalog, publication.baseSha256, 'The live download map changed; prepare from its current base.');
    await inspectDownloads(publication.text);
  }
  const expectedCatalog = publication?.candidateSha256 ?? before.catalog;
  const result = { app: receipt.app, revision, qualified: false, deploymentAttempted: false, state: 'prepared',
    previousDeployment: before.deployment.id, applicationDownloadsSha256: expectedCatalog };
  if (publication) result.previousApplicationDownloadsSha256 = before.catalog;
  // External receipt: modifying a prepared bundle would invalidate its byte inventory.
  assert.ok(!resolve(receiptPath).startsWith(`${directory}/`), 'Keep deployment receipts outside the immutable bundle.');
  await writeFile(receiptPath, JSON.stringify(result, null, 2), { flag: 'wx', mode: 0o600 });
  try {
    result.deploymentAttempted = true; result.state = 'outcome_unknown';
    await writeFile(receiptPath, JSON.stringify(result, null, 2));
    const version = await execute(join(directory, 'wrangler.json'), config.name, revision,
      `${receiptPath}.wrangler.jsonl`, async versionId => {
        assert.match(versionId, VERSION_ID);
        result.uploadedVersion = versionId; result.state = 'uploaded';
        await writeFile(receiptPath, JSON.stringify(result, null, 2));
        const candidate = await metadata(config, `versions/${versionId}`, token, fetcher);
        assert.equal(candidate.id, versionId);
        assert.equal(candidate.annotations?.['workers/tag'], revision, 'Uploaded version has a different source tag.');
        assert.equal(validateSettings(config, candidate.resources), expectedCatalog, 'Uploaded catalog differs from the selected catalog.');
        if (publication) await inspectDownloads(publication.text);
        const current = await inspectDeployment(config, token, fetcher);
        assert.equal(current.deployment.id, before.deployment.id, 'Live deployment changed during upload; inspect before activation.');
        assert.equal(current.catalog, before.catalog, 'Live catalog changed during upload; inspect before activation.');
        result.state = 'outcome_unknown';
        await writeFile(receiptPath, JSON.stringify(result, null, 2));
      }, undefined, publication?.text);
    result.state = 'deployed_checks_pending';
    await writeFile(receiptPath, JSON.stringify(result, null, 2));
    const after = await inspectDeployment(config, token, fetcher);
    assert.deepEqual(after.deployment.versions, [{ version_id: version, percentage: 100 }],
      'The current deployment does not select the uploaded version exclusively.');
    result.deployment = after.deployment.id;
    assert.equal(after.catalog, expectedCatalog, 'Application download map differs; inspect concurrent publication. Do not roll it back automatically.');
    await health(receipt.app, fetcher);
    result.state = 'deployed'; result.homepageVerified = true;
    if (publication) result.applicationDownloadsPublished = true;
    else if (receipt.app === 'site') result.applicationDownloadsPreserved = true;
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
    assert.ok(process.argv.length === 5 || (process.argv.length === 7 && process.argv[5] === '--application-release'),
      'Use deploy.mjs BUNDLE EXPECTED_SHA NEW_RECEIPT [--application-release SUCCESSFUL_UPLOAD_DIRECTORY].');
    console.log(JSON.stringify(await deploy(...process.argv.slice(2, 5), { applicationRelease: process.argv[6] })));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
