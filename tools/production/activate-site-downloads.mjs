/** Advance one existing production Site version after receipt and active-version readbacks. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { open, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertAptCurrent, readActiveSite, readWorker, siteSelection } from './site-selection.mjs';
import { uploadedVersion } from '../staging/versions.mjs';
import { installReleaseBinding, parseInstallRelease } from '../../apps/site/src/worker/downloads.ts';
import { APPLICATION_ACCOUNT } from '../../apps/site/scripts/stage-application-object.mjs';

export async function activateSiteDownloads({ config, receipt, selectionText, storeReceiptText, approved, revision, token },
  { readActive = readActiveSite, readVersion = readWorker, run = wrangler } = {}) {
  const selected = siteSelection(approved, selectionText, storeReceiptText);
  assert.match(revision, /^[a-f0-9]{40}$/);
  const cfg = JSON.parse(await readFile(config, 'utf8'));
  assert.ok(cfg.name === 'branespace-site' && cfg.workers_dev === false && cfg.preview_urls === false &&
    cfg.keep_vars === true && cfg.vars.APPLICATION_RELEASE_CHANNEL === 'production' &&
    cfg.r2_buckets?.length === 1 && cfg.r2_buckets[0].bucket_name === 'branespace-app-releases' &&
    cfg.r2_buckets[0].binding === 'APPLICATION_RELEASES' && cfg.routes?.length === 1 &&
    cfg.routes[0].pattern === 'branespace.ai' && cfg.routes[0].custom_domain === true);
  const account = cfg.account_id;
  assert.equal(account, APPLICATION_ACCOUNT, 'Native objects and Site must use the same production account.');
  const before = await readActive(account, token);
  const old = before.version?.resources.bindings.find(row => row.name === 'APPLICATION_INSTALL_RELEASE');
  if (old) assert.ok(old.type === 'plain_text' && parseInstallRelease(old.text), 'The current installer selection cannot be read.');
  let installBinding = installReleaseBinding(selected.installRelease, selected.desktopRevisions);
  const previous = parseInstallRelease(old?.text);
  if (!selected.desktopRevisions && previous?.independent) {
    // A legacy store receipt binds the next map. Only a separate explicit selection can change these aliases.
    assert.equal(selected.installRelease, previous.version + '/' + previous.revision, 'Select both desktop revisions for a new base release.');
    installBinding = old.text;
  } else if (previous?.windowsArm64 !== undefined && selected.desktopRevisions?.windowsArm64 === undefined) {
    // Two-platform approvals cannot replace the retained Arm64 advisory or its immutable files.
    assert.equal(selected.installRelease.split('/')[0], previous.version, 'Select the Windows Arm64 revision for a new release version.');
    installBinding = installReleaseBinding(selected.installRelease, { ...selected.desktopRevisions, windowsArm64: previous.windowsArm64 });
  }
  assert.equal(before.mapSha256, selected.baseSha256, 'The active download map changed. Reconcile its current bytes.');
  const result = { selectionSha256: approved, source: revision, previousVersion: before.versionId,
    previousDeployment: before.deployment, state: 'ready' };
  const output = await open(receipt, 'wx', 0o600);
  async function note(state) {
    result.state = state;
    const row = JSON.stringify(result);
    await output.writeFile(row + '\n');
    await output.sync();
    console.log(row);
  }
  const versionReceipt = receipt + '.wrangler';
  try {
    await writeFile(versionReceipt, '', { flag: 'wx', mode: 0o600 });
    await note('upload_intent');
    await run(['versions','upload','--config',config,'--keep-vars','--experimental-auto-create=false','--tag',revision,
      '--var','APPLICATION_DOWNLOADS:sha256:' + selected.mapSha256,
      '--var','APPLICATION_INSTALL_RELEASE:' + installBinding], versionReceipt);
    const versionId = uploadedVersion(await readFile(versionReceipt,'utf8'), cfg.name);
    result.uploadedVersion = versionId;
    await note('uploaded');
    function assertCandidate(version) {
      assert.equal(version.id, versionId);
      assert.equal(version.annotations?.['workers/tag'], revision);
      const bindings = new Map(version.resources.bindings.map(row => [row.name,row]));
      assert.equal(bindings.size, version.resources.bindings.length);
      for (const [field, expected] of [['APPLICATION_DOWNLOADS','sha256:' + selected.mapSha256],
        ['APPLICATION_INSTALL_RELEASE',installBinding],['APPLICATION_RELEASE_CHANNEL','production'],['SITE_MODE','live']]) {
        assert.equal(bindings.get(field)?.type, 'plain_text');
        assert.equal(bindings.get(field)?.text, expected);
      }
      assert.equal(bindings.get('APPLICATION_RELEASES')?.type, 'r2_bucket');
      assert.equal(bindings.get('APPLICATION_RELEASES')?.bucket_name, 'branespace-app-releases');
    }
    assertCandidate(await readVersion('versions/' + versionId, account, token));
    const current = await readActive(account, token);
    assert.equal(current.deployment, before.deployment);
    assert.equal(current.versionId, before.versionId);
    assert.equal(current.mapSha256, selected.baseSha256);
    assertAptCurrent(JSON.parse(storeReceiptText).aptValidUntil);
    await note('activation_intent');
    await run(['versions','deploy',versionId + '@100%','--config',config,'--yes','--message','Branespace ' + revision]);
    const after = await readActive(account, token);
    assert.equal(after.versionId, versionId);
    assert.equal(after.mapSha256, selected.mapSha256);
    assertCandidate(after.version);
    result.activeDeployment = after.deployment;
    await note('active_version_verified');
    return result;
  } finally { await output.close(); }
}

function wrangler(args, resultPath) {
  const env = { ...process.env, WRANGLER_SEND_METRICS:'false', CLOUDFLARE_CF_FETCH_ENABLED:'false' };
  if (resultPath) env.WRANGLER_OUTPUT_FILE_PATH = resultPath;
  execFileSync(process.execPath, [fileURLToPath(new URL('../../node_modules/wrangler/bin/wrangler.js', import.meta.url)), ...args],
    { env, stdio:'inherit', timeout:300000 });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert.ok(process.argv.length === 3 && process.env.RUNNER_TEMP && process.env.GITHUB_REF === 'refs/heads/main');
    const encoded = process.env.SITE_APPROVED_SELECTION_BASE64;
    assert.ok(typeof encoded === 'string' && encoded.length <= 4096);
    const raw = Buffer.from(encoded,'base64');
    assert.equal(raw.toString('base64'),encoded);
    await activateSiteDownloads({ config:resolve(process.argv[2]), receipt:join(process.env.RUNNER_TEMP,'native-site-activation.jsonl'),
      selectionText:raw.toString('utf8'), storeReceiptText:process.env.SITE_NATIVE_STORE_RECEIPT,
      approved:process.env.SITE_SELECTION_SHA256, revision:process.env.GITHUB_SHA, token:process.env.CLOUDFLARE_API_TOKEN });
  } catch { console.error('Production Site activation was not confirmed. Inspect the recorded version IDs and active deployment before any further action.'); process.exitCode=1; }
}
