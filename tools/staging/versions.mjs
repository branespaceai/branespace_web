/** Use per-Worker version APIs without changing routes, schedules or account settings. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { command, environment, WRANGLER } from './bundle.mjs';
import { parseDownloadManifest } from '../../apps/site/src/worker/downloads.ts';

export const VERSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function uploadedVersion(text, worker) {
  let entries;
  try { entries = text.trim().split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line)); }
  catch { throw new Error('Wrangler upload metadata is invalid.'); }
  const uploads = entries.filter(entry => entry.type === 'version-upload');
  assert.equal(uploads.length, 1, 'Exactly one version upload receipt is required.');
  const entry = uploads[0];
  assert.equal(entry.version, 1); assert.equal(entry.worker_name, worker);
  assert.match(entry.version_id ?? '', VERSION_ID, 'The uploaded version ID is missing or invalid.');
  return entry.version_id;
}

export async function uploadAndDeploy(config, worker, revision, output, beforeActivate, run = command, downloads) {
  const selection = [];
  if (downloads !== undefined) {
    assert.equal(worker, 'branespace-site-staging', 'Only the staging Site accepts a download map.');
    parseDownloadManifest(downloads, 'staging');
    selection.push('--var', `APPLICATION_DOWNLOADS:${downloads}`);
  }
  await writeFile(output, '', { flag: 'wx', mode: 0o600 });
  const env = { ...environment(true), WRANGLER_OUTPUT_FILE_PATH: output };
  run(process.execPath, [WRANGLER, 'versions', 'upload', '--config', config,
    '--keep-vars', '--experimental-auto-create=false', '--tag', revision, ...selection], { env });
  const version = uploadedVersion(await readFile(output, 'utf8'), worker);
  // The caller records this ID and checks the uploaded bindings and unchanged live state.
  await beforeActivate(version);
  run(process.execPath, [WRANGLER, 'versions', 'deploy', `${version}@100%`,
    '--config', config, '--yes', '--message', `Staging source ${revision}`], { env });
  return version;
}
