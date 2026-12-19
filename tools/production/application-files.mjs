/** Store exact qualified native bytes in production R2. Never activate a Worker or qualify an input. */
import { createHash } from 'node:crypto';
import { lstat, mkdir, open, realpath } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { chocolateyPackageVersion, isUpdateIndexPath, MAX_SIGNED_WINDOWS_BOOTSTRAP_BYTES, MAX_UPDATE_BYTES, parseDownloadManifest, parseUpdateIndex, validDesktopRevisions } from '../../apps/site/src/worker/downloads.ts';
import { createProductionClient, inspectProductionReceipt, PRODUCTION_BUCKET, readDownloadManifest, readPrivateControl,
  storeProductionObject } from '../../apps/site/scripts/stage-application-object.mjs';
import { productionPublicationPlan } from '../../apps/site/scripts/stage-application-release.mjs';
import { windowsManifest } from '../../apps/site/scripts/prepare-windows-release.mjs';
import { nativeReleaseInputs } from './native-plans.mjs';
import { aptCatalogScope, validateAptCatalog } from './apt-indexes.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const windowsArmIndex = '/downloads/updates/v1/stable/windows/arm64.json';
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const stable = /^(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})\/[1-9][0-9]{0,3}$/;
function requireFact(value, code) { if (!value) throw new Error(code); }

async function syncDirectory(path) {
  const descriptor = await open(path, 'r');
  try { await descriptor.sync(); } finally { await descriptor.close(); }
}

async function writeNew(path, contents) {
  const file = await open(path, 'wx', 0o600);
  try { await file.writeFile(contents); await file.sync(); } finally { await file.close(); }
  await syncDirectory(dirname(path));
}

async function ownedDirectory(path) {
  const st = await lstat(path);
  requireFact(await realpath(path) === path && st.isDirectory() && st.uid === process.getuid() &&
    !(st.mode & 0o077), 'protected_workspace_required');
}

/** The expected digest comes independently from the release authority. Paths stay local. */
function selectedRelease(raw, expected) {
  requireFact(hex(expected) && sha(raw) === expected, 'qualification_selection_digest_differs');
  const value = JSON.parse(raw);
  const shape = value?.schemaVersion === 2 ? 'baseSha256,desktopRevisions,installRelease,mapSha256,schemaVersion' : 'baseSha256,installRelease,mapSha256,schemaVersion';
  requireFact(value && Object.keys(value).sort().join() === shape &&
    (value.schemaVersion === 1 || (value.schemaVersion === 2 && validDesktopRevisions(value.desktopRevisions))) &&
    typeof value.installRelease === 'string' && stable.test(value.installRelease) && hex(value.baseSha256) && hex(value.mapSha256),
    'qualification_selection_differs');
  return value;
}

async function candidate(sources, base, installRelease, payloadsOnly = false) {
  requireFact(typeof installRelease === 'string' && stable.test(installRelease), 'select_a_stable_release');
  const native = await nativeReleaseInputs(sources, installRelease, base, { payloadsOnly });
  const plan = JSON.stringify(native.plan);
  const prepared = productionPublicationPlan(plan, base);
  const selectedDesktop = native.desktopRevisions && !payloadsOnly
    ? selectedDesktopOffers(parseDownloadManifest(prepared.candidateText, 'production'), installRelease, native.desktopRevisions) : new Map();
  return { plan, prepared, selectedDesktop, scopedOffers: native.scopedOffers, selection: { schemaVersion: native.desktopRevisions ? 2 : 1, installRelease,
    ...(native.desktopRevisions ? { desktopRevisions: native.desktopRevisions } : {}),
    baseSha256: prepared.baseSha256, mapSha256: prepared.candidateSha256 } };
}

export async function previewQualifiedFiles(options) {
  const [rawSources, base] = await Promise.all([readPrivateControl(options.sources), readDownloadManifest(options.base)]);
  const payloadsOnly = options['preview-payloads'] === true;
  const item = await candidate(rawSources, base, options['install-release'], payloadsOnly);
  const workspace = resolve(options.workspace);
  await ownedDirectory(dirname(workspace));
  await mkdir(workspace, { mode: 0o700 });
  await syncDirectory(dirname(workspace));
  await writeNew(join(workspace, 'APPLICATION_DOWNLOADS.json'), item.prepared.candidateText);
  if (!payloadsOnly) await writeNew(join(workspace, 'selection.json'), JSON.stringify(item.selection) + '\n');
  return { paths: item.prepared.candidate.files.length, uploaded: false, deployed: false };
}

/** Bind each mutable installer alias to the exact direct and any advertised managed delivery. */
function selectedDesktopOffers(map, installRelease, revisions) {
  const offers = new Map();
  const version = installRelease.split('/')[0];
  const macIndex = '/downloads/updates/v1/stable/macos/arm64.json';
  const winIndex = '/downloads/updates/v1/stable/windows/x86_64.json';
  requireFact(map.has(macIndex) && map.has(winIndex), 'selected_desktop_advisory_missing');
  const scripts = [...map.values()].filter(file => {
    const bits = file.path.split('/');
    return bits[2] === version && bits[3]?.startsWith('macos-') && bits[4] === 'arm64' &&
      bits[5] === String(revisions.macos) && bits[6] === 'install.sh';
  });
  requireFact(scripts.length === 1 && scripts[0].size <= 65536, 'selected_macos_bootstrap_missing_or_ambiguous');
  const macRoot = scripts[0].path.slice(0, -'install.sh'.length);
  const winRoot = `/downloads/windows/production/${version}/x86_64/${revisions.windows}/`;
  const directMac = macRoot + 'Branespace.dmg', directWin = winRoot + 'payload.json';
  requireFact(map.has(directMac) && map.has(directWin), 'selected_desktop_direct_offer_missing');
  const managedMac = macRoot + 'homebrew/Branespace.dmg';
  const managedWin = winRoot + 'chocolatey/branespace.' + chocolateyPackageVersion(version, revisions.windows) + '.nupkg';
  offers.set(macIndex, [{ owner: 'direct', path: directMac }, ...(map.has(managedMac) ? [{ owner: 'homebrew', path: managedMac }] : [])]);
  offers.set(winIndex, [{ owner: 'direct', path: directWin }, ...(map.has(managedWin) ? [{ owner: 'chocolatey', path: managedWin }] : [])]);
  if (revisions.windowsArm64 !== undefined) {
    const root = `/downloads/windows/production/${version}/arm64/${revisions.windowsArm64}/`;
    requireFact(map.has(windowsArmIndex), 'selected_desktop_advisory_missing');
    requireFact(['application.zip', 'BranespaceInstaller.exe', 'payload.cat', 'payload.json', 'install.ps1'].every(
      name => map.has(root + name)) && map.get(root + 'install.ps1').size <= MAX_SIGNED_WINDOWS_BOOTSTRAP_BYTES, 'selected_windows_arm64_direct_files_missing');
    offers.set(windowsArmIndex, [{ owner: 'direct', path: root + 'payload.json' }]);
  }
  return offers;
}

async function verifiedReadbacks(prepared, map, client, scopedOffers, selectedDesktop) {
  const pointer = { sha256: prepared.candidateSha256, size: Buffer.byteLength(prepared.candidateText), path: '' };
  const groups = [...Map.groupBy([pointer, ...map.values()], file => file.sha256)];
  const aptExpiries = [];
  const armManifests = new Map(), armOffers = new Map();
  async function verify([checksum, entries]) {
    const size = entries[0].size;
    const indexes = entries.filter(item => isUpdateIndexPath(item.path));
    const aptCatalogs = entries.map(item => aptCatalogScope(item.path)).filter(Boolean);
    const armPayloads = entries.filter(item => /^\/downloads\/windows\/production\/[^/]+\/arm64\/\d+\/payload\.json$/.test(item.path));
    const keep = indexes.length > 0 || aptCatalogs.length > 0 || armPayloads.length > 0;
    const response = await client.send(new GetObjectCommand({ Bucket: PRODUCTION_BUCKET,
      Key: 'sha256/' + checksum, ChecksumMode: 'ENABLED' }), { abortSignal: AbortSignal.timeout(480000) });
    try {
      requireFact(response.Body && response.ContentLength === size &&
        response.ChecksumSHA256 === Buffer.from(checksum, 'hex').toString('base64'), 'stored_object_metadata_differs');
      const hash = createHash('sha256'), chunks = [];
      let length = 0;
      for await (const chunk of response.Body) {
        length += chunk.length;
        requireFact(length <= size && (!keep || length <= MAX_UPDATE_BYTES), 'stored_object_size_differs');
        hash.update(chunk);
        if (keep) chunks.push(chunk);
      }
      requireFact(length === size && hash.digest('hex') === checksum, 'stored_object_bytes_differ');
      if (keep) {
        const raw = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
        for (const { path } of armPayloads) {
          const manifest = windowsManifest(raw), root = path.slice(0, -'payload.json'.length);
          requireFact(manifest.architecture === 'arm64' && path.split('/')[4] === manifest.version, 'held_windows_arm64_manifest_differs');
          for (const [file, hash, bytes] of [['application.zip', manifest.archive_sha256, manifest.archive_bytes],
            ['BranespaceInstaller.exe', manifest.installer_sha256, manifest.installer_bytes]]) {
            const actual = map.get(root + file);
            requireFact(actual?.sha256 === hash && actual.size === bytes, 'held_windows_arm64_payload_differs');
          }
          armManifests.set(path, 'sha256:' + manifest.compatibility_sha256);
        }
        for (const index of indexes) {
          parseUpdateIndex(raw, index.path, 'production', map);
          const releases = JSON.parse(raw).releases;
          if (index.path === windowsArmIndex) {
            for (const entry of releases) armOffers.set(entry.delivery.path, entry.compatibility_sha256);
          }
          for (const offer of selectedDesktop.get(index.path) ?? []) {
            requireFact(releases.some(entry => entry.installation_owner === offer.owner && entry.delivery.path === offer.path),
              'selected_desktop_delivery_not_in_advisory');
          }
          for (const expected of scopedOffers.get(index.path) ?? []) requireFact(releases.some(entry =>
            entry.version === expected.version && entry.revision === expected.revision && entry.installation_owner === expected.owner &&
            entry.compatibility_sha256 === expected.compatibility && entry.delivery.path === expected.payload.path &&
            entry.delivery.sha256 === expected.payload.sha256 && entry.delivery.bytes === expected.payload.bytes),
          'active_scoped_advisory_does_not_offer_selected_package');
        }
        for (const scope of aptCatalogs) aptExpiries.push(validateAptCatalog(raw, scope, map));
      }
    } finally { response.Body?.destroy(); }
  }
  await verify(groups[0]);
  for (let i = 1; i < groups.length; i += 4) {
    const results = await Promise.allSettled(groups.slice(i, i + 4).map(verify));
    for (const result of results) if (result.status === 'rejected') throw result.reason;
  }
  for (const [path, compatibility] of armOffers) {
    requireFact(armManifests.get(path) === compatibility, 'held_windows_arm64_advisory_differs');
  }
  return { aptValidUntil: aptExpiries.length ? Math.min(...aptExpiries) : null, verifiedObjects: groups.length };
}

/** The supplied client is used by loopback tests. The production CLI has no endpoint override. */
export async function storeQualifiedFiles(options, suppliedClient) {
  const [rawSources, base, raw] = await Promise.all([
    readPrivateControl(options.sources), readDownloadManifest(options.base), readPrivateControl(options.selection),
  ]);
  const selection = selectedRelease(raw, options['selection-sha256']);
  requireFact(selection.baseSha256 === sha(base), 'qualification_base_differs');
  const { plan, prepared, selectedDesktop, scopedOffers, selection: derived } = await candidate(rawSources, base, selection.installRelease);
  requireFact(derived.schemaVersion === selection.schemaVersion && ['macos','windows','windowsArm64'].every(
    platform => derived.desktopRevisions?.[platform] === selection.desktopRevisions?.[platform]), 'qualification_desktop_selection_differs');
  requireFact(selection.mapSha256 === prepared.candidateSha256, 'qualification_map_differs');
  const map = parseDownloadManifest(prepared.candidateText, 'production');
  for (const path of scopedOffers.keys()) requireFact(map.has(path), 'required_scoped_advisory_missing');
  for (const path of map.keys()) {
    const root = /^\/downloads\/linux\/production\/(apt|dnf)\/([^/]+\/[^/]+)\/(arm64|x86_64)\/(dists\/production\/InRelease|repodata\/repomd\.xml)$/.exec(path);
    if (root) requireFact(map.has('/downloads/updates/v1/stable/linux/' + root[1] + '/' + root[2] + '/' + root[3] + '.json'),
      'required_scoped_advisory_missing');
  }
  const workspace = resolve(options.workspace);
  await ownedDirectory(dirname(workspace));
  await mkdir(workspace, { mode: 0o700 });
  await syncDirectory(dirname(workspace));
  const receipts = join(workspace, 'receipts');
  await mkdir(receipts, { mode: 0o700 });
  const client = suppliedClient ?? createProductionClient(options.credentials);
  try {
    await writeNew(join(workspace, 'selection.json'), raw);
    await writeNew(join(workspace, 'plan.json'), plan);
    await writeNew(join(workspace, 'base.json'), base);
    for (const object of prepared.objects) {
      await storeProductionObject({ ...object, receipt: join(receipts, object.sha256 + '.jsonl') }, client);
    }
    const mapFile = join(workspace, 'candidate-map.json');
    await writeNew(mapFile, prepared.candidateText);
    await storeProductionObject({ file: mapFile, sha256: selection.mapSha256, size: Buffer.byteLength(prepared.candidateText),
      receipt: join(receipts, 'download-map.jsonl') }, client);
    const { aptValidUntil, verifiedObjects } = await verifiedReadbacks(prepared, map, client, scopedOffers, selectedDesktop);
    await writeNew(join(workspace, 'APPLICATION_DOWNLOADS.json'), prepared.candidateText);
    const result = { schemaVersion: selection.schemaVersion, bucket: PRODUCTION_BUCKET, selectionSha256: sha(raw),
      ...(selection.desktopRevisions ? { desktopRevisions: selection.desktopRevisions } : {}),
      installRelease: selection.installRelease, mapSha256: selection.mapSha256, baseSha256: selection.baseSha256,
      downloadMapBinding: 'sha256:' + selection.mapSha256, aptValidUntil,
      verifiedPaths: map.size, verifiedObjects, deployed: false };
    await writeNew(join(workspace, 'result.json'), JSON.stringify(result) + '\n');
    return result;
  } catch {
    await writeNew(join(workspace, 'stopped.json'), '{"state":"stopped","inspectObjectReceipts":true,"deployed":false}\n');
    throw new Error('production_upload_stopped_inspect_receipts');
  } finally { if (!suppliedClient) client.destroy(); }
}

async function main() {
  const entries = ['sources', 'base', 'selection', 'selection-sha256', 'workspace', 'credentials', 'inspect', 'install-release'];
  const { values } = parseArgs({ options: { ...Object.fromEntries(entries.map(key => [key, { type: 'string' }])),
    preview: { type: 'boolean' }, 'preview-payloads': { type: 'boolean' } } });
  if (values.preview || values['preview-payloads']) {
    const mode = values.preview ? 'preview' : 'preview-payloads';
    requireFact(Object.keys(values).sort().join() === 'base,install-release,' + mode + ',sources,workspace', 'require_preview_inputs');
    console.log(JSON.stringify(await previewQualifiedFiles(values)));
  } else if (values.inspect) {
    requireFact(Object.keys(values).sort().join() === 'credentials,inspect', 'require_only_receipt_and_credentials');
    const client = createProductionClient(values.credentials);
    try { console.log(JSON.stringify(await inspectProductionReceipt(values.inspect, client))); }
    finally { client.destroy(); }
  } else {
    requireFact(Object.keys(values).sort().join() === 'base,credentials,selection,selection-sha256,sources,workspace',
      'require_qualified_production_inputs');
    console.log(JSON.stringify(await storeQualifiedFiles(values)));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('Production object selection or storage was not confirmed. Inspect protected inputs and any existing attempt receipts.'); process.exitCode = 1; });
}
