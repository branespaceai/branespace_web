import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APPS, configuration, origin, target, validateSource } from './targets.mjs';
import { ROOT, environment, inventory, json, verify } from './bundle.mjs';
import { deploy, validateSettings } from './deploy.mjs';
import { successfulRun } from './ci.mjs';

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

test('one deployment preserves a nonempty catalog and sends credentials only to Cloudflare', async t => {
  const { directory, config, outcome } = await fixture(t);
  let calls = 0, settingsReads = 0;
  const fetcher = async (url, options) => {
    assert.equal(options.redirect, 'error');
    if (url.startsWith('https://api.cloudflare.com/')) {
      settingsReads++; assert.equal(options.method, 'GET');
      assert.equal(options.headers.Authorization, 'Bearer inert-test-only');
      return Response.json({ success: true, result: remoteSettings(config) });
    }
    assert.equal(url, `${origin('site')}/`); assert.equal(options.headers, undefined);
    return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
  };
  const result = await deploy(directory, revision, outcome, { token: 'inert-test-only', fetcher,
    execute: async path => { calls++; const sent = await json(path);
      assert.equal(sent.keep_vars, true); assert.equal(Object.hasOwn(sent.vars, 'APPLICATION_DOWNLOADS'), false);
      assert.equal((await json(outcome)).state, 'outcome_unknown');
    } });
  assert.equal(calls, 1); assert.equal(settingsReads, 2);
  assert.equal(result.applicationDownloadsPreserved, true); assert.equal(result.state, 'deployed');
  assert.equal(result.qualified, false); assert.ok(!(await readFile(outcome, 'utf8')).includes('inert-test-only'));
  await verify(directory, revision, true);
});

for (const mode of ['transport', 'map-drift', 'health']) {
  test(`${mode} failure preserves the outcome without retry or rollback`, async t => {
    const { directory, config, outcome } = await fixture(t);
    let calls = 0, reads = 0;
    const fetcher = async url => {
      if (url.startsWith('https://api.cloudflare.com/')) {
        reads++;
        return Response.json({ success: true, result: remoteSettings(config,
          mode === 'map-drift' && reads > 1 ? '{"schemaVersion":1,"files":[]}' : nonemptyMap) });
      }
      return new Response('unavailable', { status: 503 });
    };
    await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only', fetcher,
      execute: () => { calls++; if (mode === 'transport') throw new Error('simulated lost upload response'); } }), /Inspect the receipt/);
    assert.equal(calls, 1);
    assert.equal((await json(outcome)).state, mode === 'transport' ? 'outcome_unknown' : 'deployed_checks_pending');
    await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only', fetcher,
      execute: () => assert.fail('an existing attempt cannot be retried') }), /EEXIST/);
  });
}

test('live resource drift fails before a deployment or outcome receipt', async t => {
  const { directory, config, outcome } = await fixture(t);
  const value = remoteSettings(config); value.bindings.find(b => b.type === 'r2_bucket').bucket_name = 'production';
  await assert.rejects(deploy(directory, revision, outcome, { token: 'inert-test-only',
    fetcher: async () => Response.json({ success: true, result: value }),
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
