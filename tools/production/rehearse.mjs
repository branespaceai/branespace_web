/** Build with npm first. The coordinates below exist only for offline dry runs. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productionConfig } from './config.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const inputs = {
  CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
  ID_D1_ID: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', REGISTRY_D1_ID: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
  REGISTRY_TUF_ROOT_SHA256: 'c'.repeat(64), REGISTRY_ID_CLIENT_ID: 'offline-rehearsal',
};
const dir = await mkdtemp(join(tmpdir(), 'branespace-worker-bundles-'));
function wrangler(args, json = false) {
  const job = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...args], {
    cwd: root, stdio: json ? ['ignore', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: dir, TMPDIR: dir, CI: 'true', WRANGLER_SEND_METRICS: 'false',
      CLOUDFLARE_CF_FETCH_ENABLED: 'false', WRANGLER_LOG_PATH: join(dir, 'wrangler.log') },
  });
  if (job.error) throw job.error;
  assert.equal(job.status, 0, 'Local Wrangler ' + args.slice(0, 3).join(' ') + ' failed');
  return json ? JSON.parse(job.stdout) : undefined;
}

try {
  for (const app of ['site', 'docs', 'id', 'registry', 'signer']) {
    const configPath = join(dir, app + '.json');
    const config = await productionConfig(app, inputs);
    await writeFile(configPath, JSON.stringify(config), { flag: 'wx', mode: 0o600 });
    wrangler(['deploy', '--dry-run', '--config', configPath, '--outdir', join(dir, app)]);
    console.log(app + ' Worker bundle verified');
    if (app === 'id' || app === 'registry') {
      const database = config.d1_databases[0];
      const local = ['--local', '--config', configPath, '--persist-to', join(dir, app + '-database')];
      wrangler(['d1', 'migrations', 'apply', database.binding, ...local]);
      // A second deployment must find the same initialized database.
      wrangler(['d1', 'migrations', 'apply', database.binding, ...local]);
      const sql = app === 'id'
        ? 'SELECT (SELECT COUNT(*) FROM d1_migrations) AS migrations, (SELECT COUNT(*) FROM "user") AS visible'
        : `SELECT (SELECT COUNT(*) FROM d1_migrations) AS migrations,
           (SELECT COUNT(*) FROM plugin_versions WHERE status='published') AS visible,
           (SELECT generation FROM registry_publication_head WHERE singleton=1) AS generation`;
      const [read] = wrangler(['d1', 'execute', database.binding, ...local, '--json', '--command', sql], true);
      const files = (await readdir(database.migrations_dir)).filter(name => name.endsWith('.sql'));
      const expected = { migrations: files.length, visible: 0 };
      if (app === 'registry') expected.generation = '';
      assert.equal(read.success, true);
      assert.deepEqual(read.results, [expected]);
      console.log(app + ' database initialized and verified across two migration runs');
    }
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
