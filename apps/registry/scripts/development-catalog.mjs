import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, cpSync, rmSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const registryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(registryRoot, '../..');
const wrangler = resolve(repoRoot, 'node_modules/wrangler/bin/wrangler.js');
const generator = resolve(registryRoot, 'scripts/development_catalog.py');
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    'core-root': { type: 'string' },
    sources: { type: 'string' },
    output: { type: 'string' },
    bundle: { type: 'string' },
    python: { type: 'string' },
    'persist-to': { type: 'string' },
  },
});
const [operation] = positionals;
if (positionals.length !== 1 || !['prepare', 'import', 'check'].includes(operation) || !values['core-root']) {
  throw new Error('Use prepare --core-root PATH --sources FILE --output DIR, import --core-root PATH --bundle DIR [--persist-to DIR], or check --core-root PATH --sources FILE --bundle DIR.');
}
// npm workspace scripts run in the Registry directory. Paths consistently resolve
// from the invoking terminal rather than depending on the selected npm workspace.
const invocationRoot = process.env.INIT_CWD || process.cwd();
const absolute = (path) => resolve(invocationRoot, path);
const coreRoot = absolute(values['core-root']);
const python = values.python ? absolute(values.python) : resolve(coreRoot,
  process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python');

function run(command, args, acceptedStatuses = [0]) {
  const result = spawnSync(command, args, {
    cwd: registryRoot,
    stdio: 'inherit',
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', WRANGLER_SEND_METRICS: 'false' },
    timeout: 120_000,
  });
  if (result.error || !acceptedStatuses.includes(result.status)) {
    throw new Error(`Catalog ${operation} stopped; no automatic retry. Inspect the command output. ${result.error?.message ?? ''}`);
  }
  return result.status;
}

if (operation === 'check') {
  if (!values.sources || !values.bundle || values.output || values['persist-to']) {
    throw new Error('Check needs explicit --sources and the previously imported --bundle. It never changes Registry state.');
  }
  process.exitCode = run(python, ['-B', generator, '--core-root', coreRoot, '--sources', absolute(values.sources), '--check', absolute(values.bundle)], [0, 1]);
} else if (operation === 'prepare') {
  if (!values.sources || !values.output || values.bundle || values['persist-to']) {
    throw new Error('Preparation needs --sources and a new --output directory; it never touches Registry state.');
  }
  run(python, ['-B', generator, '--core-root', coreRoot, '--sources', absolute(values.sources), '--output', absolute(values.output)]);
} else {
  if (!values.bundle || values.sources || values.output) {
    throw new Error('Import needs a reviewed --bundle directory.');
  }
  const persistTo = values['persist-to'] ? absolute(values['persist-to']) : resolve(repoRoot, '.wrangler/state/registry');
  // Freeze the review bundle before verification, uploads and the D1 transaction.
  // This is an explicit local command; no remote option or startup hook exists.
  const frozen = mkdtempSync(resolve(tmpdir(), 'registry-import-'));
  try {
    cpSync(absolute(values.bundle), frozen, {
      recursive: true,
      dereference: true,
      filter(source) {
        if (lstatSync(source).isSymbolicLink()) throw new Error('Review bundles must contain regular files, not symlinks.');
        return true;
      },
    });
    run(python, ['-B', generator, '--verify', frozen]);
    const bundle = JSON.parse(readFileSync(resolve(frozen, 'catalog.json'), 'utf8'));
    const local = ['--local', '--env', 'development', '--config', resolve(registryRoot, 'wrangler.jsonc'), '--persist-to', persistTo];
    console.log(`Importing ${bundle.plugins.length} non-publishable snapshots into local D1/R2 at ${persistTo}`);
    run(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'REGISTRY_DB', ...local]);
    for (const plugin of bundle.plugins) {
      run(process.execPath, [wrangler, 'r2', 'object', 'put',
        `branespace-registry-packages-development/packages/${plugin.artifactSha256}.bspkg`,
        '--file', resolve(frozen, `${plugin.artifactSha256}.bspkg`),
        '--content-type', 'application/vnd.branespace.plugin+zip', ...local]);
    }
    // D1 executes this SQL file as one transaction. Objects are uploaded first;
    // interrupted uploads cannot expose a partial catalog. A failed import may
    // leave unreferenced local objects, never a published pointer to missing bytes.
    run(process.execPath, [wrangler, 'd1', 'execute', 'REGISTRY_DB', '--file', resolve(frozen, 'catalog.sql'), ...local]);
    console.log('Local catalog import complete. Use Check for updates in the Web Shell.');
  } finally {
    rmSync(frozen, { recursive: true, force: true });
  }
}
