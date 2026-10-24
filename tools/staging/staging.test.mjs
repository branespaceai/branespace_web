import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { publicationPlan } from '../../apps/site/scripts/stage-application-release.mjs';
import { writeFileSync } from 'node:fs';
import { chmod, mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APPS, configuration, origin, target, validateSource } from './targets.mjs';
import { ROOT, environment, inventory, json, verify } from './bundle.mjs';
import { deploy, validateSettings } from './deploy.mjs';
import { successfulRun } from './ci.mjs';
import { uploadAndDeploy, uploadedVersion } from './versions.mjs';

const revision = 'a'.repeat(40);
const nonemptyMap = JSON.stringify({ schemaVersion: 1, files: [{
  path: '/downloads/linux/staging/install/0.1.0rc1/x86_64/install.sh', sha256: 'f'.repeat(64), size: 42,
}] });

async function fixture(t, app = 'site') {
  const root = await mkdtemp(join(tmpdir(), 'brane-staging-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, 'bundle');
  await mkdir(join(directory, 'assets'), { recursive: true });
  await writeFile(join(directory, 'assets/index.html'), '<!DOCTYPE html><title>Inert staging fixture</title>');
  await writeFile(join(directory, 'assets/.assetsignore'), '**/.DS_Store\n/packages/*\n');
  if (app !== 'docs') {
    await mkdir(join(directory, 'worker'));
    await writeFile(join(directory, 'worker/index.js'), 'export default { fetch: () => new Response("inert") };');
  }
  const config = configuration(app, './assets', app !== 'docs' ? './worker/index.js' : undefined);
  if (config.main) {
    config.no_bundle = true; config.find_additional_modules = true;
    config.rules = [
    { type: 'ESModule', globs: ['**/*.js', '**/*.mjs'], fallthrough: true },
    { type: 'Text', globs: ['**/*.html'], fallthrough: true },
    ];
  }
  await writeFile(join(directory, 'wrangler.json'), JSON.stringify(config));
  await writeFile(join(directory, 'receipt.json'), JSON.stringify({ schemaVersion: 1, app, revision,
    dirty: false, qualified: false, files: await inventory(directory) }));
  return { directory, config, outcome: join(root, 'outcome.json') };
}

function remoteSettings(config, map = nonemptyMap) {
  return { bindings: [
    ...Object.entries(config.vars).map(([name, text]) => ({ name, text, type: 'plain_text' })),
    ...(config.d1_databases ?? []).map(db => ({ name: db.binding, id: db.database_id, type: 'd1' })),
    ...(config.r2_buckets ?? []).map(b => ({ name: b.binding, bucket_name: b.bucket_name, type: 'r2_bucket' })),
    { name: 'ASSETS', type: 'assets' },
    ...(config.send_email ? [{ name: 'EMAIL', type: 'send_email' }] : []),
    ...(config.name === 'branespace-site-staging' ? [{ name: 'APPLICATION_DOWNLOADS', text: map, type: 'plain_text' }] : []),
  ] };
}

const versionId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const priorVersionId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const oldDeployment = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const newDeployment = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
function remoteMetadata(config, url, { active = false, catalog = nonemptyMap, candidateCatalog = nonemptyMap,
  deployment = active ? newDeployment : oldDeployment, preview = false, schedules = config.triggers?.crons ?? [],
  selectedVersion = active ? versionId : priorVersionId, sourceTag = revision } = {}) {
  const base = `https://api.cloudflare.com/client/v4/accounts/${config.account_id}/workers/scripts/${config.name}/`;
  assert.ok(url.startsWith(base), 'Only the selected Worker API may receive credentials.');
  const path = url.slice(base.length);
  let result;
  if (path === 'settings') result = remoteSettings(config, catalog);
  else if (path === 'subdomain') result = { enabled: true, previews_enabled: preview };
  else if (path === 'schedules') result = { schedules: schedules.map(cron => ({ cron })) };
  else if (path === 'deployments') result = { deployments: [{ id: deployment,
    versions: [{ version_id: selectedVersion, percentage: 100 }] }] };
  else if (path === `versions/${priorVersionId}`) result = { id: priorVersionId,
    resources: remoteSettings(config, catalog) };
  else if (path === `versions/${versionId}`) result = { id: versionId,
    annotations: { 'workers/tag': sourceTag }, resources: remoteSettings(config, active ? catalog : candidateCatalog) };
  else assert.fail(`Unexpected Worker metadata path: ${path}`);
  return Response.json({ success: true, result });
}

for (const app of APPS) {
  test(`${app}: source selects only its existing staging resources`, async () => {
    const source = await json(join(ROOT, target(app).config));
    validateSource(app, source);
    for (const [key, value] of [['name', 'production'], ['account_id', '0'.repeat(32)],
      ['routes', ['*.branespace.ai/*']], ['workers_dev', false], ['services', [{ binding: 'ADMIN', service: 'other' }]]]) {
      const changed = structuredClone(source); changed.env.staging[key] = value;
      assert.throws(() => validateSource(app, changed));
    }
  });
  test(`${app}: portable bytes and bindings survive relocation`, async t => {
    const { directory, config } = await fixture(t, app);
    assert.equal((await verify(directory, revision, true)).receipt.app, app);
    validateSettings(config, remoteSettings(config));
    assert.equal(config.keep_vars, true);
    assert.equal(Object.hasOwn(config.vars, 'APPLICATION_DOWNLOADS'), false);
  });
}

test('production Registry output, database, and issuer are refused', async () => {
  const source = await json(join(ROOT, target('registry').config));
  const generated = { ...source, ...source.env.staging };
  validateSource('registry', source, generated);
  for (const mutate of [
    x => { x.name = 'branespace-official-registry'; },
    x => { x.d1_databases[0].database_id = '0'.repeat(32); },
    x => { x.vars.REGISTRY_ID_ISSUER = 'https://id.branespace.ai'; },
  ]) {
    const changed = structuredClone(generated); mutate(changed);
    assert.throws(() => validateSource('registry', source, changed));
  }
});

test('changed bytes, extra files, links, and a different commit cannot deploy', async t => {
  const { directory } = await fixture(t);
  await assert.rejects(verify(directory, 'b'.repeat(40)), /revision differs/);
  await writeFile(join(directory, 'worker/index.js'), 'changed');
  await assert.rejects(verify(directory, revision), /bytes changed/);
  await symlink('/does-not-exist', join(directory, 'assets/link'));
  await assert.rejects(verify(directory, revision), /links and special/);
  await rm(join(directory, 'assets/link'));
  await writeFile(join(directory, 'assets/.env'), 'INERT_FIXTURE_ONLY=1');
  await assert.rejects(verify(directory, revision), /Environment files/);
});

test('a self-consistent changed map or production route is still refused', async t => {
  const { directory, config } = await fixture(t);
  config.vars.APPLICATION_DOWNLOADS = nonemptyMap;
  await writeFile(join(directory, 'wrangler.json'), JSON.stringify(config));
  const receipt = await json(join(directory, 'receipt.json')); receipt.files = await inventory(directory);
  await writeFile(join(directory, 'receipt.json'), JSON.stringify(receipt));
  await assert.rejects(verify(directory, revision), /fixed staging/);
});

test('dirty development bundles are inspectable but not deployable', async t => {
  const { directory, outcome } = await fixture(t);
  const receipt = await json(join(directory, 'receipt.json')); receipt.dirty = true;
  await writeFile(join(directory, 'receipt.json'), JSON.stringify(receipt));
  await verify(directory, revision);
  await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only',
    fetcher: () => assert.fail('must not contact Cloudflare'), execute: () => assert.fail('must not deploy') }), /dirty source/);
});

test('one exact version preserves a nonempty catalog and sends credentials only to its Worker API', async t => {
  const { directory, config, outcome } = await fixture(t);
  let calls = 0, active = false;
  const fetcher = async (url, options) => {
    assert.equal(options.redirect, 'error');
    if (url.startsWith('https://api.cloudflare.com/')) {
      assert.equal(options.method, 'GET');
      assert.equal(options.headers.Authorization, 'Bearer inert-test-only');
      return remoteMetadata(config, url, { active });
    }
    assert.equal(url, `${origin('site')}/`); assert.equal(options.headers, undefined);
    return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
  };
  const result = await deploy(directory, revision, outcome, { token: 'inert-test-only', fetcher,
    execute: async (path, worker, source, output, beforeActivate) => {
      calls++; const sent = await json(path);
      assert.equal(worker, config.name); assert.equal(source, revision);
      assert.equal(output, `${outcome}.wrangler.jsonl`);
      assert.equal(sent.keep_vars, true); assert.equal(Object.hasOwn(sent.vars, 'APPLICATION_DOWNLOADS'), false);
      assert.equal((await json(outcome)).state, 'outcome_unknown');
      await beforeActivate(versionId); active = true; return versionId;
    } });
  assert.equal(calls, 1);
  assert.equal(result.applicationDownloadsPreserved, true); assert.equal(result.state, 'deployed');
  assert.equal(result.uploadedVersion, versionId); assert.equal(result.deployment, newDeployment);
  assert.equal(result.previousDeployment, oldDeployment); assert.match(result.applicationDownloadsSha256, /^[0-9a-f]{64}$/);
  assert.equal(result.qualified, false); assert.ok(!(await readFile(outcome, 'utf8')).includes('inert-test-only'));
  await verify(directory, revision, true);
});

for (const mode of ['upload-response', 'activation-response', 'map-drift', 'health', 'wrong-active-version']) {
  test(`${mode} failure preserves the outcome without retry or rollback`, async t => {
    const { directory, config, outcome } = await fixture(t);
    let calls = 0, active = false;
    const fetcher = async url => {
      if (url.startsWith('https://api.cloudflare.com/')) return remoteMetadata(config, url, { active,
        catalog: mode === 'map-drift' && active ? '{"schemaVersion":1,"files":[]}' : nonemptyMap,
        selectedVersion: mode === 'wrong-active-version' && active ? priorVersionId : active ? versionId : priorVersionId });
      return new Response('unavailable', { status: 503 });
    };
    await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only', fetcher,
      execute: async (_path, _worker, _source, _output, beforeActivate) => {
        calls++;
        if (mode === 'upload-response') throw new Error('simulated lost upload response');
        await beforeActivate(versionId); active = true;
        if (mode === 'activation-response') throw new Error('simulated lost activation response');
        return versionId;
      } }), /Inspect the receipt/);
    assert.equal(calls, 1);
    assert.equal((await json(outcome)).state, mode.endsWith('-response') ? 'outcome_unknown' : 'deployed_checks_pending');
    await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only', fetcher,
      execute: () => assert.fail('an existing attempt cannot be retried') }), /EEXIST/);
  });
}

for (const mode of ['candidate-catalog', 'source-tag', 'concurrent-deployment']) {
  test(`${mode} drift after upload prevents activation`, async t => {
    const { directory, config, outcome } = await fixture(t);
    let uploaded = false, activated = false;
    const fetcher = async url => remoteMetadata(config, url, {
      candidateCatalog: mode === 'candidate-catalog' ? '{"schemaVersion":1,"files":[]}' : nonemptyMap,
      sourceTag: mode === 'source-tag' ? 'b'.repeat(40) : revision,
      deployment: uploaded && mode === 'concurrent-deployment' ? newDeployment : oldDeployment,
    });
    await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only', fetcher,
      execute: async (_path, _worker, _source, _output, beforeActivate) => {
        uploaded = true; await beforeActivate(versionId); activated = true; return versionId;
      } }), /Inspect the receipt/);
    assert.equal(activated, false); assert.equal((await json(outcome)).state, 'uploaded');
    assert.equal((await json(outcome)).uploadedVersion, versionId);
  });
}

for (const mode of ['preview', 'schedule']) {
  test(`existing ${mode} drift prevents uploading or changing a trigger`, async t => {
    const { directory, config, outcome } = await fixture(t);
    await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only',
      fetcher: async url => remoteMetadata(config, url, { preview: mode === 'preview', schedules: ['0 * * * *'] }),
      execute: () => assert.fail('must not upload') }));
    await assert.rejects(readFile(outcome), { code: 'ENOENT' });
  });
}

test('live resource drift fails before a deployment or outcome receipt', async t => {
  const { directory, config, outcome } = await fixture(t);
  const value = remoteSettings(config); value.bindings.find(b => b.type === 'r2_bucket').bucket_name = 'production';
  await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only',
    fetcher: async url => url.endsWith('/versions/' + priorVersionId)
      ? Response.json({ success: true, result: { id: priorVersionId, resources: value } })
      : remoteMetadata(config, url),
    execute: () => assert.fail('must not deploy') }), /bucket differs/);
  await assert.rejects(readFile(outcome), { code: 'ENOENT' });
});

test('latest exact-commit regression must pass; old success and forks do not authorize deployment', () => {
  const passed = { id: 1, head_sha: revision, head_repository: { full_name: 'branespaceai/branespace_web' },
    event: 'push', path: '.github/workflows/ci.yml', run_number: 1, run_attempt: 1, status: 'completed', conclusion: 'success' };
  assert.equal(successfulRun({ workflow_runs: [passed] }, revision), 1);
  for (const change of [{ status: 'in_progress' }, { conclusion: 'failure' }]) {
    assert.throws(() => successfulRun({ workflow_runs: [passed, { ...passed, ...change, run_number: 2 }] }, revision));
  }
  for (const change of [{ head_sha: 'b'.repeat(40) }, { event: 'pull_request' }, { path: '.github/workflows/other.yml' },
    { event: 'workflow_dispatch', path: '.github/workflows/application-delivery.yml' },
    { head_repository: { full_name: 'someone/fork' } }]) {
    assert.throws(() => successfulRun({ workflow_runs: [{ ...passed, ...change }] }, revision), /this exact revision/);
  }
});

test('build and dry-run children receive no inherited deployment or GitHub credential', () => {
  const names = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_API_KEY', 'CF_API_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN'];
  const previous = names.map(name => process.env[name]);
  try {
    names.forEach(name => { process.env[name] = 'inert-test-only'; });
    for (const name of names) assert.equal(environment()[name], undefined);
    assert.equal(environment().CLOUDFLARE_ENV, undefined);
  } finally { names.forEach((name, i) => { if (previous[i] === undefined) delete process.env[name]; else process.env[name] = previous[i]; }); }
});


test('metadata links and lost fixture exclusions are refused', async t => {
  const { directory } = await fixture(t);
  await writeFile(join(directory, 'assets/.assetsignore'), '**/.DS_Store\n');
  const receipt = await json(join(directory, 'receipt.json'));
  await writeFile(join(directory, 'assets/.assetsignore'), '');
  receipt.files = await inventory(directory);
  await writeFile(join(directory, 'receipt.json'), JSON.stringify(receipt));
  await assert.rejects(verify(directory, revision), /asset exclusion/);
  await rm(join(directory, 'receipt.json'));
  await symlink(join(directory, 'wrangler.json'), join(directory, 'receipt.json'));
  await assert.rejects(verify(directory, revision), /regular files without links/);
});

test('an unexpected live resource is not silently removed', () => {
  const config = configuration('site', './assets', './worker/index.js');
  const settings = remoteSettings(config);
  settings.bindings.push({ name: 'UNREVIEWED', type: 'service', service: 'another-worker' });
  assert.throws(() => validateSettings(config, settings), /unrecognized live resource/);
});

test('configuration failures do not print a misplaced credential value', () => {
  const config = configuration('site', './assets', './worker/index.js');
  const settings = remoteSettings(config);
  settings.bindings.find(b => b.name === 'SITE_MODE').text = 'INERT_MISPLACED_SECRET_SENTINEL';
  try { validateSettings(config, settings); assert.fail('changed variable must be refused'); }
  catch (error) { assert.match(error.message, /configuration drift/); assert.ok(!String(error).includes('INERT_MISPLACED_SECRET_SENTINEL')); }
});

test('Wrangler uploads once, selects the returned UUID at 100%, and never deploys triggers', async t => {
  const { config, directory, outcome } = await fixture(t);
  const output = `${outcome}.wrangler.jsonl`, calls = [];
  const result = await uploadAndDeploy(join(directory, 'wrangler.json'), config.name, revision, output,
    async id => { assert.equal(id, versionId); assert.equal(calls.length, 1); },
    (_program, args, options) => {
      calls.push(args); assert.equal(options.env.WRANGLER_OUTPUT_FILE_PATH, output);
      if (args[2] === 'upload') writeFileSync(output, JSON.stringify({ type: 'version-upload', version: 1,
        worker_name: config.name, version_id: versionId }) + '\n');
    });
  assert.equal(result, versionId); assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].slice(1, 3), ['versions', 'upload']);
  assert.ok(calls[0].includes('--keep-vars')); assert.ok(calls[0].includes('--experimental-auto-create=false'));
  assert.deepEqual(calls[1].slice(1, 4), ['versions', 'deploy', `${versionId}@100%`]);
  assert.ok(calls[1].includes('--yes')); assert.ok(!calls.flat().includes('triggers'));
});

test('invalid upload metadata cannot select an arbitrary or previous version', () => {
  const receipt = { type: 'version-upload', version: 1, worker_name: 'branespace-site-staging', version_id: versionId };
  assert.equal(uploadedVersion(JSON.stringify(receipt), receipt.worker_name), versionId);
  for (const text of ['{}', 'invalid', JSON.stringify({ ...receipt, version_id: '--unsafe' }),
    JSON.stringify({ ...receipt, worker_name: 'production' }), JSON.stringify(receipt) + '\n' + JSON.stringify(receipt)]) {
    assert.throws(() => uploadedVersion(text, receipt.worker_name));
  }
});

test('an unconfirmed upload stops before activation without retrying', async t => {
  const { directory, config, outcome } = await fixture(t);
  let calls = 0;
  await assert.rejects(uploadAndDeploy(join(directory, 'wrangler.json'), config.name, revision,
    `${outcome}.wrangler.jsonl`, () => assert.fail('must not activate'), () => { calls++; throw new Error('lost response'); }));
  assert.equal(calls, 1);
});


const hash = text => createHash('sha256').update(text).digest('hex');
async function preparedDownloads(directory, { base = nonemptyMap } = {}) {
  const attempt = join(await realpath(join(directory, '..')), 'release-attempt');
  await mkdir(attempt, { mode: 0o700 });
  const plan = { schemaVersion: 1, channel: 'staging', files: [{
    path: '/downloads/linux/staging/install/0.1.0rc2/x86_64/install.sh',
    file: join(attempt, 'inert.sh'), sha256: hash('inert fixture'), size: 13,
  }] };
  const planText = JSON.stringify(plan), prepared = publicationPlan(planText, base);
  const result = { schemaVersion: 1, scope: 'staging-application-map',
    bucket: 'branespace-app-releases-staging', baseSha256: prepared.baseSha256,
    candidateSha256: prepared.candidateSha256, paths: prepared.candidate.files.length,
    selectedObjects: prepared.objects.length, objectsPresentVerified: true,
    deployed: false, publicationEligible: false };
  for (const [name, text] of [['plan.json', planText], ['base.json', base],
    ['result.json', JSON.stringify(result)], ['APPLICATION_DOWNLOADS.json', prepared.candidateText]]) {
    await writeFile(join(attempt, name), text, { mode: 0o600 });
  }
  return { attempt, text: prepared.candidateText, result };
}

test('explicit application publication binds the successful upload to the unchanged live map', async t => {
  const { directory, config, outcome } = await fixture(t);
  const publication = await preparedDownloads(directory);
  let active = false, uploads = 0, objectChecks = 0;
  const result = await deploy(directory, revision, outcome, {
    token: 'inert-test-only', applicationRelease: publication.attempt,
    inspectDownloads: async text => { assert.equal(text, publication.text); objectChecks++; },
    fetcher: async url => url.startsWith('https://api.cloudflare.com/')
      ? remoteMetadata(config, url, { active, catalog: active ? publication.text : nonemptyMap,
          candidateCatalog: publication.text })
      : new Response('<html></html>', { headers: { 'content-type': 'text/html' } }),
    execute: async (_path, _worker, _source, _output, beforeActivate, _run, downloads) => {
      uploads++; assert.equal(downloads, publication.text);
      await beforeActivate(versionId); active = true; return versionId;
    },
  });
  assert.equal(uploads, 1); assert.equal(objectChecks, 2);
  assert.equal(result.state, 'deployed'); assert.equal(result.applicationDownloadsPublished, true);
  assert.equal(result.previousApplicationDownloadsSha256, hash(nonemptyMap));
  assert.equal(result.applicationDownloadsSha256, hash(publication.text));
  assert.equal(result.qualified, false); assert.equal(result.applicationDownloadsPreserved, undefined);
  await verify(directory, revision, true);
});


for (const mode of ['stopped', 'missing-result', 'different-map', 'different-result', 'production', 'link', 'public-control', 'public-directory']) {
  test(`application publication refuses ${mode} preparation before contacting a service`, async t => {
    const { directory, outcome } = await fixture(t);
    const { attempt } = await preparedDownloads(directory);
    const resultFile = join(attempt, 'result.json');
    if (mode === 'stopped') await writeFile(join(attempt, 'stopped.json'), '{}', { mode: 0o600 });
    if (mode === 'missing-result') await rm(resultFile);
    if (mode === 'different-map') await writeFile(join(attempt, 'APPLICATION_DOWNLOADS.json'), nonemptyMap);
    if (mode === 'different-result') await writeFile(resultFile, JSON.stringify({ ...await json(resultFile), objectsPresentVerified: false }));
    if (mode === 'production') {
      const plan = await json(join(attempt, 'plan.json')); plan.channel = 'production';
      await writeFile(join(attempt, 'plan.json'), JSON.stringify(plan));
    }
    if (mode === 'link') { await rm(resultFile); await symlink(join(attempt, 'base.json'), resultFile); }
    if (mode === 'public-control') await chmod(resultFile, 0o644);
    if (mode === 'public-directory') await chmod(attempt, 0o755);
    await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only', applicationRelease: attempt,
      fetcher: () => assert.fail('invalid preparation must not contact Cloudflare'),
      inspectDownloads: () => assert.fail('invalid preparation must not read R2'),
      execute: () => assert.fail('invalid preparation must not upload') }));
    await assert.rejects(readFile(outcome), { code: 'ENOENT' });
  });
}

for (const mode of ['different-live-base', 'missing-object', 'wrong-app']) {
  test(`application publication refuses ${mode} before creating a deployment attempt`, async t => {
    const { directory, config, outcome } = await fixture(t, mode === 'wrong-app' ? 'docs' : 'site');
    const { attempt } = await preparedDownloads(directory);
    let objectChecks = 0;
    await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only', applicationRelease: attempt,
      fetcher: async url => remoteMetadata(config, url, { catalog: mode === 'different-live-base' ? '{"schemaVersion":1,"files":[]}' : nonemptyMap }),
      inspectDownloads: async () => { objectChecks++; throw new Error('object disappeared'); },
      execute: () => assert.fail('invalid selection must not upload') }));
    assert.equal(objectChecks, mode === 'missing-object' ? 1 : 0);
    await assert.rejects(readFile(outcome), { code: 'ENOENT' });
  });
}

for (const mode of ['candidate-map', 'live-map', 'missing-object', 'lost-upload', 'lost-activation', 'post-map']) {
  test(`application publication ${mode} failure retains its one attempt without replay`, async t => {
    const { directory, config, outcome } = await fixture(t);
    const { attempt, text } = await preparedDownloads(directory);
    let uploads = 0, objectChecks = 0, active = false;
    await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only', applicationRelease: attempt,
      inspectDownloads: async () => {
        objectChecks++;
        if (mode === 'missing-object' && objectChecks === 2) throw new Error('object disappeared after upload');
      },
      fetcher: async url => remoteMetadata(config, url, {
        active, catalog: mode === 'live-map' && uploads ? '{"schemaVersion":1,"files":[]}'
          : active && mode !== 'post-map' ? text : nonemptyMap,
        candidateCatalog: mode === 'candidate-map' ? nonemptyMap : text,
      }),
      execute: async (_path, _worker, _source, _output, beforeActivate) => {
        uploads++;
        if (mode === 'lost-upload') throw new Error('unknown upload');
        await beforeActivate(versionId); active = true;
        if (mode === 'lost-activation') throw new Error('unknown activation');
        return versionId;
      },
    }), /Inspect the receipt/);
    assert.equal(uploads, 1);
    const saved = await json(outcome);
    assert.equal(saved.applicationDownloadsSha256, hash(text));
    assert.equal(saved.previousApplicationDownloadsSha256, hash(nonemptyMap));
    assert.equal(saved.state, mode.startsWith('lost-') ? 'outcome_unknown'
      : mode === 'post-map' ? 'deployed_checks_pending' : 'uploaded');
    assert.equal(active, ['lost-activation', 'post-map'].includes(mode));
    await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only', applicationRelease: attempt,
      inspectDownloads: async () => {}, fetcher: async url => remoteMetadata(config, url),
      execute: () => assert.fail('an existing receipt cannot be replayed') }), /EEXIST/);
    assert.deepEqual(await json(outcome), saved);
  });
}

test('Wrangler receives only the explicit staging map override as one literal argument', async t => {
  const { config, directory, outcome } = await fixture(t);
  const { text } = await preparedDownloads(directory);
  const output = `${outcome}.wrangler.jsonl`, calls = [];
  await uploadAndDeploy(join(directory, 'wrangler.json'), config.name, revision, output, async () => {},
    (_program, args) => {
      calls.push(args);
      if (args[2] === 'upload') writeFileSync(output, JSON.stringify({ type: 'version-upload', version: 1,
        worker_name: config.name, version_id: versionId }) + '\n');
    }, text);
  assert.deepEqual(calls[0].slice(-2), ['--var', `APPLICATION_DOWNLOADS:${text}`]);
  assert.equal(calls[1].includes('--var'), false);
  for (const worker of ['branespace-site', 'branespace-id-staging']) {
    await assert.rejects(uploadAndDeploy('', worker, revision, `${outcome}-${worker}`, async () => {},
      () => assert.fail('unselected Worker must not execute'), text), /Only the staging Site/);
  }
});


test('publication checks the active version when settings already describe the unactivated upload', async t => {
  const { directory, config, outcome } = await fixture(t);
  const publication = await preparedDownloads(directory);
  const priorVersion = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  let uploaded = false, active = false, uploads = 0;
  const result = await deploy(directory, revision, outcome, {
    token: 'inert-test-only', applicationRelease: publication.attempt,
    inspectDownloads: async text => assert.equal(text, publication.text),
    fetcher: async url => {
      if (!url.startsWith('https://api.cloudflare.com/')) {
        return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
      }
      if (url.endsWith('/settings')) return Response.json({ success: true,
        result: remoteSettings(config, uploaded ? publication.text : nonemptyMap) });
      if (url.endsWith('/versions/' + priorVersion)) return Response.json({ success: true,
        result: { id: priorVersion, resources: remoteSettings(config, nonemptyMap) } });
      return remoteMetadata(config, url, { active, catalog: active ? publication.text : nonemptyMap,
        candidateCatalog: publication.text, selectedVersion: active ? versionId : priorVersion });
    },
    execute: async (_path, _worker, _source, _output, beforeActivate) => {
      uploads++; uploaded = true;
      await beforeActivate(versionId); active = true; return versionId;
    },
  });
  assert.equal(uploads, 1); assert.equal(result.state, 'deployed');
  assert.equal(result.applicationDownloadsPublished, true);
});


for (const mode of ['split', 'partial', 'wrong-id']) {
  test(`active version ${mode} refuses before upload`, async t => {
    const { directory, config, outcome } = await fixture(t);
    await assert.rejects(deploy(directory, revision, outcome, {
      token: 'inert-test-only',
      fetcher: async url => {
        const response = await remoteMetadata(config, url);
        const value = await response.json();
        if (url.endsWith('/deployments')) {
          if (mode === 'split') value.result.deployments[0].versions.push({ version_id: versionId, percentage: 0 });
          if (mode === 'partial') value.result.deployments[0].versions[0].percentage = 50;
        }
        if (url.endsWith('/versions/' + priorVersionId) && mode === 'wrong-id') value.result.id = versionId;
        return Response.json(value);
      },
      execute: () => assert.fail('unclear active state must not upload'),
    }), mode === 'wrong-id' ? /different version/ : /single fully active/);
    await assert.rejects(readFile(outcome), { code: 'ENOENT' });
  });
}
