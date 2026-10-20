/** Build a movable staging bundle without cloud credentials or remote mutation. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { cp, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ACCOUNT, buildEnvironment, configuration, target, validateSource } from './targets.mjs';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const WRANGLER = join(ROOT, 'node_modules/wrangler/bin/wrangler.js');
export async function json(path) {
  const entry = await lstat(path);
  assert.ok(entry.isFile() && entry.nlink === 1, 'JSON inputs must be regular files without links.');
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch { throw new Error(`Invalid JSON in ${basename(path)}.`); }
}

export function command(program, args, options = {}) {
  const result = spawnSync(program, args, { cwd: ROOT, stdio: 'inherit', timeout: 300_000, ...options });
  assert.equal(result.status, 0, `${basename(program)} did not complete; inspect the retained output.`);
}

export function environment(authority = false) {
  const env = { ...process.env, ...buildEnvironment };
  delete env.CLOUDFLARE_ENV; // Always use our explicit flattened config for Wrangler.
  delete env.CF_API_BASE_URL; delete env.CF_ACCOUNT_ID;
  env.CLOUDFLARE_ACCOUNT_ID = ACCOUNT;
  env.CLOUDFLARE_API_BASE_URL = 'https://api.cloudflare.com/client/v4';
  for (const key of Object.keys(env)) {
    if (/^(CLOUDFLARE_|CF_).*(TOKEN|KEY|EMAIL)$/.test(key) || key === 'GITHUB_TOKEN' || key === 'GH_TOKEN') delete env[key];
  }
  if (authority) env.CLOUDFLARE_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
  return env;
}

export async function inventory(directory, prefix = '') {
  const result = [];
  assert.ok((await lstat(directory)).isDirectory(), 'A regular bundle directory is required.');
  for (const name of (await readdir(directory)).sort()) {
    if (!prefix && name === 'receipt.json') continue;
    assert.ok(!['.env', '.dev.vars'].includes(name) && !name.startsWith('.env.'), 'Environment files do not belong in a deployment bundle.');
    const path = join(directory, name), entry = await lstat(path), key = `${prefix}${name}`;
    if (entry.isDirectory()) result.push(...await inventory(path, `${key}/`));
    else {
      assert.ok(entry.isFile() && entry.nlink === 1, 'Bundle links and special files are refused.');
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(path)) hash.update(chunk);
      result.push({ path: key, size: entry.size, sha256: hash.digest('hex') });
    }
  }
  return result;
}

async function assetExclusions(app, directory) {
  const required = app === 'site' ? '**/.DS_Store' : app === 'registry' ? '/packages/*' : null;
  if (required) {
    const lines = (await readFile(join(directory, '.assetsignore'), 'utf8')).split(/\r?\n/).map(line => line.trim());
    assert.ok(lines.includes(required), 'Required private/fixture asset exclusion is missing.');
  }
}

function git(...args) {
  const result = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, 'Cannot inspect the source checkout.');
  return result.stdout.trim();
}

export async function prepare(app, output) {
  const t = target(app), directory = resolve(output);
  assert.ok(relative(ROOT, directory).startsWith(`..${sep}`), 'Place staging outputs outside the source checkout.');
  const revision = git('rev-parse', 'HEAD');
  assert.match(revision, /^[a-f0-9]{40}$/);
  const dirty = git('status', '--porcelain', '--untracked-files=normal') !== '';
  const source = await json(join(ROOT, t.config));
  validateSource(app, source);
  await mkdir(directory, { recursive: false, mode: 0o700 });
  command('npm', ['run', `build:${app}`], { env: { ...environment(), ...buildEnvironment } });
  if (t.generated) validateSource(app, source, await json(join(ROOT, t.generated)));
  const assets = join(ROOT, t.assets);
  await inventory(assets);
  await assetExclusions(app, assets);
  await cp(assets, join(directory, 'assets'), { recursive: true, dereference: false, errorOnExist: true, force: false });
  const compile = configuration(app, './assets', t.main ? join(ROOT, t.main) : undefined);
  const compilePath = join(directory, 'compile.json');
  await writeFile(compilePath, JSON.stringify(compile, null, 2), { flag: 'wx' });
  command(process.execPath, [WRANGLER, 'deploy', '--dry-run', '--config', compilePath,
    '--outdir', join(directory, 'worker')], { env: environment() });
  // The compiler config has absolute source paths and is never a deployable input.
  const { unlink } = await import('node:fs/promises');
  await unlink(compilePath);
  let main;
  if (t.main) {
    const entries = (await readdir(join(directory, 'worker'))).filter(name => /^index\.(m?js)$/.test(name));
    assert.equal(entries.length, 1, 'Wrangler must emit exactly one recognized entrypoint.');
    main = `./worker/${entries[0]}`;
  }
  const config = configuration(app, './assets', main);
  delete config.rules; // Modules are already bundled; no source build hooks execute on deployment.
  if (main) {
    config.no_bundle = true;
    config.find_additional_modules = true;
    config.rules = [
      { type: 'ESModule', globs: ['**/*.js', '**/*.mjs'], fallthrough: true },
      { type: 'Text', globs: ['**/*.html'], fallthrough: true },
    ];
  }
  await writeFile(join(directory, 'wrangler.json'), JSON.stringify(config, null, 2), { flag: 'wx' });
  await writeFile(join(directory, 'receipt.json'), JSON.stringify({
    schemaVersion: 1, app, revision, dirty: dirty || git('status', '--porcelain', '--untracked-files=normal') !== '',
    qualified: false, files: await inventory(directory),
  }, null, 2), { flag: 'wx' });
  const verified = await verify(directory, revision);
  command(process.execPath, [WRANGLER, 'versions', 'upload', '--dry-run', '--config', join(directory, 'wrangler.json')], { env: environment() });
  return { app, revision, dirty: verified.receipt.dirty, qualified: false, directory };
}

export async function verify(output, revision, clean = false) {
  const directory = resolve(output), receipt = await json(join(directory, 'receipt.json'));
  assert.deepEqual(Object.keys(receipt).sort(), ['app', 'dirty', 'files', 'qualified', 'revision', 'schemaVersion']);
  target(receipt.app);
  assert.equal(receipt.schemaVersion, 1); assert.equal(receipt.qualified, false);
  assert.match(revision, /^[a-f0-9]{40}$/); assert.equal(receipt.revision, revision, 'Source revision differs.');
  assert.equal(typeof receipt.dirty, 'boolean');
  if (clean) assert.equal(receipt.dirty, false, 'A dirty source bundle cannot deploy.');
  const config = await json(join(directory, 'wrangler.json'));
  assert.ok(receipt.app === 'docs' ? !config.main : /^\.\/worker\/index\.(m?js)$/.test(config.main));
  const expected = configuration(receipt.app, './assets', config.main);
  if (config.main) {
    expected.no_bundle = true; expected.find_additional_modules = true;
    expected.rules = [
      { type: 'ESModule', globs: ['**/*.js', '**/*.mjs'], fallthrough: true },
      { type: 'Text', globs: ['**/*.html'], fallthrough: true },
    ];
  }
  assert.deepEqual(config, expected, 'Only the fixed staging deployment configuration is accepted.');
  await assetExclusions(receipt.app, join(directory, 'assets'));
  assert.deepEqual(await inventory(directory), receipt.files, 'Staging bundle bytes changed.');
  return { receipt, config, directory };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [operation, appOrOutput, outputOrRevision, ...extra] = process.argv.slice(2);
    assert.equal(extra.length, 0);
    if (operation === 'prepare') console.log(JSON.stringify(await prepare(appOrOutput, outputOrRevision)));
    else if (operation === 'verify') {
      const { receipt } = await verify(appOrOutput, outputOrRevision);
      console.log(JSON.stringify({ app: receipt.app, revision: receipt.revision, verified: true, qualified: false }));
    } else throw new Error('Use prepare APP NEW_OUTPUT or verify OUTPUT EXPECTED_SHA.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
