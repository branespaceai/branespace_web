/** Verify an independently accepted native-file receipt and the exact Site deployment being advanced. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MAX_DOWNLOAD_PATHS, parseDownloadManifest, validDesktopRevisions } from '../../apps/site/src/worker/downloads.ts';

const digest = value => createHash('sha256').update(value).digest('hex');
const hash = /^[a-f0-9]{64}$/;
const id = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const release = /^(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})\/[1-9][0-9]{0,3}$/;
const emptyMap = '{"schemaVersion":1,"files":[]}';

export function assertAptCurrent(validUntil) {
  assert.ok(validUntil === null || (Number.isSafeInteger(validUntil) && validUntil > Date.now()),
    'Refresh and reapprove the expired signed APT distribution catalogs before activation.');
}

export function siteSelection(approvedSha256, selectionText, receiptText) {
  assert.ok(hash.test(approvedSha256) && digest(selectionText) === approvedSha256, 'The protected approval differs from the selected release.');
  const selected = JSON.parse(selectionText), result = JSON.parse(receiptText);
  const split = selected?.schemaVersion === 2;
  const selectionKeys = split ? 'baseSha256,desktopRevisions,installRelease,mapSha256,schemaVersion' : 'baseSha256,installRelease,mapSha256,schemaVersion';
  assert.ok(selected && Object.keys(selected).sort().join() === selectionKeys &&
    (selected.schemaVersion === 1 || (split && validDesktopRevisions(selected.desktopRevisions))) &&
    release.test(selected.installRelease) && hash.test(selected.baseSha256) && hash.test(selected.mapSha256), 'Invalid native release selection.');
  const receiptKeys = ['aptValidUntil','baseSha256','bucket','deployed','downloadMapBinding','installRelease','mapSha256','schemaVersion','selectionSha256','verifiedObjects','verifiedPaths'];
  if (split) receiptKeys.push('desktopRevisions');
  assert.ok(result && Object.keys(result).sort().join() === receiptKeys.sort().join() &&
    result.schemaVersion === selected.schemaVersion && (!split || (validDesktopRevisions(result.desktopRevisions) &&
      ['macos','windows','windowsArm64'].every(platform => result.desktopRevisions[platform] === selected.desktopRevisions[platform]))) &&
    result.bucket === 'branespace-app-releases' && result.deployed === false &&
    result.selectionSha256 === approvedSha256 && result.baseSha256 === selected.baseSha256 &&
    result.mapSha256 === selected.mapSha256 && result.installRelease === selected.installRelease &&
    result.downloadMapBinding === 'sha256:' + selected.mapSha256 &&
    Number.isSafeInteger(result.verifiedPaths) && result.verifiedPaths > 0 && result.verifiedPaths <= MAX_DOWNLOAD_PATHS &&
    Number.isSafeInteger(result.verifiedObjects) && result.verifiedObjects > 0 && result.verifiedObjects <= result.verifiedPaths + 1,
    'The completed production store receipt differs from the selected release.');
  assertAptCurrent(result.aptValidUntil);
  return selected;
}

export function activeSiteMap(version, account) {
  assert.match(account, /^[a-f0-9]{32}$/);
  const bindings = version.resources?.bindings;
  assert.ok(Array.isArray(bindings), 'The Site version has no inspectable bindings.');
  const byName = new Map(bindings.map(row => [row.name, row]));
  assert.equal(byName.size, bindings.length);
  // First activation may advance the original holding Worker before it had a release store.
  const store = byName.get('APPLICATION_RELEASES');
  if (store) assert.ok(store.type === 'r2_bucket' && store.bucket_name === 'branespace-app-releases',
    'Unexpected application bucket.');
  const binding = byName.get('APPLICATION_DOWNLOADS');
  if (!binding) return digest(emptyMap);
  assert.equal(binding.type, 'plain_text');
  if (typeof binding.text === 'string' && /^sha256:[a-f0-9]{64}$/.test(binding.text)) {
    assert.ok(store, 'A referenced map requires its immutable production bucket.');
    return binding.text.slice(7);
  }
  assert.equal(typeof binding.text, 'string');
  parseDownloadManifest(binding.text, 'production');
  return digest(binding.text);
}

export async function readWorker(path, account, token, fetcher = fetch) {
  assert.match(account, /^[a-f0-9]{32}$/);
  assert.ok(token, 'An explicit Cloudflare Worker credential is required.');
  const response = await fetcher('https://api.cloudflare.com/client/v4/accounts/' + account +
    '/workers/scripts/branespace-site/' + path, { headers: { Authorization: 'Bearer ' + token },
      redirect: 'error', signal: AbortSignal.timeout(30000) });
  assert.ok(response.ok, 'Cloudflare could not confirm the Site Worker state.');
  const body = await response.json();
  assert.equal(body.success, true);
  return body.result;
}

export async function readActiveSite(account, token, fetcher = fetch) {
  const { deployments } = await readWorker('deployments', account, token, fetcher);
  const current = deployments?.[0];
  assert.ok(current && id.test(current.id) && Array.isArray(current.versions) && current.versions.length === 1);
  const active = current.versions[0];
  assert.ok(active.percentage === 100 && id.test(active.version_id), 'The release requires one fully active Site version.');
  const version = await readWorker('versions/' + active.version_id, account, token, fetcher);
  assert.equal(version.id, active.version_id);
  return { deployment: current.id, versionId: active.version_id, version, mapSha256: activeSiteMap(version, account) };
}
