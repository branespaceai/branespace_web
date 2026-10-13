import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import test from 'node:test';

const catalogScript = new URL('./development-catalog.mjs', import.meta.url).href;
// Exercise the real CLI while intercepting Python launch. Simulated branches
// establish path selection only, not a real Windows or Linux installation.
const probe = `
  import childProcess from 'node:child_process';
  import { writeFileSync } from 'node:fs';
  import { syncBuiltinESMExports } from 'node:module';
  const [script, platform, capture, ...args] = process.argv.slice(2);
  Object.defineProperty(process, 'platform', { value: platform });
  childProcess.spawnSync = (command, args, options) => {
    writeFileSync(capture, JSON.stringify({ command, args, cwd: options.cwd }));
    return { status: 0 };
  };
  syncBuiltinESMExports();
  process.argv = [process.execPath, script, ...args];
  await import(script);
`;

function selectedInterpreter(platform, explicitPython) {
  const directory = mkdtempSync(resolve(tmpdir(), 'registry-python-cli-'));
  try {
    const capture = resolve(directory, 'invocation.json');
    const probePath = resolve(directory, 'probe.mjs');
    writeFileSync(probePath, probe);
    const args = ['check', '--core-root', 'Core checkout', '--sources', 'sources.json',
      '--bundle', 'review bundle'];
    if (explicitPython !== undefined) args.push('--python', explicitPython);
    const result = spawnSync(process.execPath, [probePath,
      catalogScript, platform, capture, ...args], {
      encoding: 'utf8',
      env: { ...process.env, INIT_CWD: directory },
      timeout: 10_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    const invocation = JSON.parse(readFileSync(capture, 'utf8'));
    assert.equal(invocation.args[0], '-B');
    assert.equal(invocation.args[2], '--core-root');
    assert.equal(invocation.args[3], resolve(directory, 'Core checkout'));
    return { command: invocation.command, directory };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

for (const platform of ['darwin', 'linux', 'win32']) {
  test(`catalog CLI selects the ${platform} virtualenv interpreter`, () => {
    const { command, directory } = selectedInterpreter(platform);
    assert.equal(command, resolve(directory, 'Core checkout', '.venv',
      ...(platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python'])));
  });
}

for (const platform of ['linux', 'win32']) {
  test(`catalog CLI preserves --python on ${platform}`, () => {
    const { command, directory } = selectedInterpreter(platform, 'custom Python/interpreter');
    assert.equal(command, resolve(directory, 'custom Python/interpreter'));
  });
}
