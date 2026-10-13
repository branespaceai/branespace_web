import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const map = JSON.parse(await readFile(resolve(root, 'scripts/artifact-map.json'), 'utf8'));
let failed = false;
for (const [pluginId, artifact] of Object.entries(map)) {
  const file = resolve(root, 'public/packages', artifact.file);
  const content = await readFile(file);
  const digest = createHash('sha256').update(content).digest('hex');
  const okay = digest === artifact.sha256 && content.byteLength === artifact.sizeBytes;
  console.log(`${okay ? '✓' : '✗'} ${pluginId} ${digest} ${content.byteLength} bytes`);
  if (!okay) failed = true;
}
if (failed) process.exitCode = 1;
