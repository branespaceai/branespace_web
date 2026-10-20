/** Require the latest ordinary regression run for this exact, manually selected commit. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export function successfulRun(value, revision) {
  assert.match(revision, /^[a-f0-9]{40}$/);
  const runs = value.workflow_runs.filter(run => run.head_sha === revision &&
    run.head_repository?.full_name === 'branespaceai/branespace_web' &&
    ['push', 'workflow_dispatch'].includes(run.event) && run.path === '.github/workflows/ci.yml');
  runs.sort((a, b) => b.run_number - a.run_number || b.run_attempt - a.run_attempt);
  assert.ok(runs.length > 0, 'Run ordinary Web regression CI for this exact revision first.');
  assert.equal(runs[0].status, 'completed', 'Latest regression CI is still pending.');
  assert.equal(runs[0].conclusion, 'success', 'Latest regression CI did not pass.');
  return runs[0].id;
}

async function check() {
  assert.equal(process.env.GITHUB_REPOSITORY, 'branespaceai/branespace_web');
  assert.equal(process.env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  const revision = process.env.GITHUB_SHA;
  assert.match(revision, /^[a-f0-9]{40}$/);
  assert.ok(process.env.GITHUB_TOKEN);
  const response = await fetch(`https://api.github.com/repos/branespaceai/branespace_web/actions/workflows/ci.yml/runs?head_sha=${revision}&per_page=100`, {
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2026-03-10' }, redirect: 'error', signal: AbortSignal.timeout(30_000),
  });
  assert.equal(response.status, 200, 'Cannot inspect ordinary regression CI.');
  console.log(JSON.stringify({ revision, regressionRun: successfulRun(await response.json(), revision), qualified: false }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { await check(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
