/** Build with npm first. The coordinates below exist only for offline dry runs. */
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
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
try {
  for (const app of ['site', 'docs', 'id', 'registry', 'signer']) {
    const configPath = join(dir, app + '.json');
    await writeFile(configPath, JSON.stringify(await productionConfig(app, inputs)), { flag: 'wx', mode: 0o600 });
    const job = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'deploy', '--dry-run',
      '--config', configPath, '--outdir', join(dir, app)], { cwd: root, stdio: 'inherit',
      env: { PATH: process.env.PATH, HOME: dir, TMPDIR: dir, CI: 'true', WRANGLER_SEND_METRICS: 'false',
        CLOUDFLARE_CF_FETCH_ENABLED: 'false', WRANGLER_LOG_PATH: join(dir, 'wrangler.log') } });
    if (job.status !== 0) throw new Error('Wrangler dry run failed for ' + app);
    console.log(app + ' Worker bundle verified');
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
