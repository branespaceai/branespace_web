/** Read an explicit successful staging upload. It grants no signing or release authority. */
import assert from 'node:assert/strict';
import { lstat, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { publicationPlan } from '../../apps/site/scripts/stage-application-release.mjs';
import { readPrivateControl, STAGING_BUCKET } from '../../apps/site/scripts/stage-application-object.mjs';

export async function preparedDownloads(attempt) {
  const directory = resolve(attempt);
  const info = await lstat(directory);
  assert.ok(info.isDirectory() && info.uid === process.getuid() && !(info.mode & 0o077) &&
    await realpath(directory) === directory, 'The upload attempt must be a private, direct owner directory.');
  try {
    await lstat(join(directory, 'stopped.json'));
    throw new Error('A failed upload attempt cannot publish a download map.');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const [plan, base, text, resultText] = await Promise.all([
    'plan.json', 'base.json', 'APPLICATION_DOWNLOADS.json', 'result.json',
  ].map(name => readPrivateControl(join(directory, name))));
  const prepared = publicationPlan(plan, base);
  assert.ok(text === prepared.candidateText, 'The selected map differs from the complete staged plan.');
  const expected = { schemaVersion: 1, scope: 'staging-application-map', bucket: STAGING_BUCKET,
    baseSha256: prepared.baseSha256, candidateSha256: prepared.candidateSha256,
    paths: prepared.candidate.files.length, selectedObjects: prepared.objects.length,
    objectsPresentVerified: true, deployed: false, publicationEligible: false };
  let result;
  try { result = JSON.parse(resultText); }
  catch { throw new Error('The upload result is not a complete staging result.'); }
  // Report no control contents: misplaced input must not reach logs.
  assert.ok(result && Object.keys(result).length === Object.keys(expected).length &&
    Object.entries(expected).every(([key, value]) => result[key] === value),
  'The upload result does not bind this complete staging plan.');
  return { text, baseSha256: prepared.baseSha256, candidateSha256: prepared.candidateSha256 };
}
