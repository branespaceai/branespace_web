/** Materialize public file coordinates from the existing, independently inspected native observations. */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { linuxApplicationPackage, linuxInstallerPlan, linuxPlan, validInstallerRevisions } from '../../apps/site/scripts/prepare-linux-release.mjs';
import { macosImage, macosPlan } from '../../apps/site/scripts/prepare-macos-release.mjs';
import { windowsPlan } from '../../apps/site/scripts/prepare-windows-release.mjs';
import { prepareIndex } from '../../apps/site/scripts/prepare-update-index.mjs';
import { productionPublicationPlan } from '../../apps/site/scripts/stage-application-release.mjs';
import { readPrivateControl, readSignedWindowsBootstrap, sourceFacts, verifySource } from '../../apps/site/scripts/stage-application-object.mjs';
import { verifyAptIndexes } from './apt-indexes.mjs';
import { verifyDnf4Catalog } from './dnf4-catalog.mjs';
import { chocolateyPackageVersion, isProductionLinuxDistribution, parseDownloadManifest, selectedLinuxInstaller, validDesktopRevisions } from '../../apps/site/src/worker/downloads.ts';

function fields(row, expected) {
  if (!row || Object.keys(row).sort().join() !== expected) throw Error('unexpected_native_input_fields');
}
function source(path) {
  if (typeof path !== 'string' || !isAbsolute(path) || resolve(path) !== path) throw Error('absolute_native_path_required');
  return path;
}
async function record(path) { return JSON.parse(await readPrivateControl(source(path))); }

// Setup upgrades either installation owner. Attach it only to the same released
// direct payload and managed package that were exercised on Windows.
async function graphicalSetup(inputs, version, revision, report, active) {
  const revised = inputs?.setupRevision !== undefined;
  fields(inputs, revised ? 'file,setupRevision,unsigned,verification' : 'file,unsigned,verification');
  if (revised && (!Number.isInteger(inputs.setupRevision) || inputs.setupRevision < 2 || inputs.setupRevision > 9999)) {
    throw Error('windows_graphical_setup_differs');
  }
  const file = source(inputs.file);
  const [signed, unsigned, observation] = await Promise.all([
    sourceFacts(file, 2 * 1024 ** 2), sourceFacts(source(inputs.unsigned), 2 * 1024 ** 2), record(inputs.verification),
  ]);
  const root = `/downloads/windows/production/${version}/x86_64/${revision}/`;
  const direct = active.get(root + 'payload.json');
  const managed = active.get(root + 'chocolatey/branespace.' + chocolateyPackageVersion(version, Number(revision)) + '.nupkg');
  fields(observation, 'architecture,direct_manifest_sha256,package_sha256,revision,schema,' +
    (revised ? 'setup_revision,' : '') + 'signed_bytes,signed_sha256,signer_sha256,timestamped,unsigned_bytes,unsigned_sha256,verified,version');
  if (!direct || !managed || direct.sha256 !== report.manifest_sha256 || report.architecture !== 'x86_64' ||
      observation.schema !== 'branespace.windows_setup_signature.v1' || observation.version !== version ||
      observation.architecture !== 'x86_64' || observation.revision !== Number(revision) ||
      (revised && observation.setup_revision !== inputs.setupRevision) ||
      observation.verified !== true || observation.timestamped !== true ||
      observation.signer_sha256 !== report.installer_signer_sha256 || observation.direct_manifest_sha256 !== direct.sha256 ||
      observation.package_sha256 !== managed.sha256 || signed.size <= unsigned.size ||
      observation.signed_sha256 !== signed.sha256 || observation.signed_bytes !== signed.size ||
      observation.unsigned_sha256 !== unsigned.sha256 || observation.unsigned_bytes !== unsigned.size) {
    throw Error('windows_graphical_setup_differs');
  }
  return { file, path: root + (revised ? `setup/${inputs.setupRevision}/` : '') + 'BranespaceSetup.exe', ...signed };
}

function installerDistributions(script, owner, architecture) {
  const name = owner === 'apt' ? 'APT_DISTRIBUTIONS' : 'DNF_DISTRIBUTIONS';
  const matches = [...script.matchAll(new RegExp('^ *readonly ' + name + '=([^\\r\\n]+)$', 'gm'))];
  // Earlier native installers support generic DNF5 only.
  if (owner === 'dnf' && !matches.length) return [];
  if (matches.length !== 1) throw Error('missing_or_ambiguous_installer_distributions');
  const literal = matches[0][1];
  if (literal === "''") return [];
  const names = (literal.startsWith("'") && literal.endsWith("'") ? literal.slice(1,-1) : literal).split(' ');
  const sorted = [...new Set(names)].sort();
  if (!names.every(name => isProductionLinuxDistribution(owner, name, architecture)) || literal !== (sorted.length === 1 ? sorted[0] : "'" + sorted.join(' ') + "'")) {
    throw Error('invalid_installer_distributions');
  }
  return sorted;
}

function installerFeeds(script, architecture) {
  const apt = installerDistributions(script, 'apt', architecture);
  const dnf = installerDistributions(script, 'dnf', architecture);
  const matches = [...script.matchAll(/^ *readonly GENERIC_FEEDS=([^\r\n]*)$/gm)];
  // Earlier scripts reached DNF5 on other RPM systems and generic APT when the APT list was empty.
  if (!matches.length) return { apt: apt.length ? apt : [null], dnf: [...dnf, null] };
  const literal = matches[0][1];
  if (matches.length !== 1 || !["''", 'apt', 'dnf5', "'apt dnf5'"].includes(literal)) {
    throw Error('invalid_installer_generic_feeds');
  }
  if (literal.includes('apt')) {
    if (apt.length) throw Error('invalid_installer_generic_feeds');
    apt.push(null);
  }
  if (literal.includes('dnf5')) dnf.push(null);
  return { apt, dnf };
}

async function platformPlan(row, version, revision, linuxInstallers, active, payloadsOnly, windowsArm64) {
  const origin = 'https://branespace.ai';
  if (row.platform === 'macos' && row.owner !== undefined) {
    const owner = row.owner;
    if (!['direct', 'homebrew'].includes(owner)) throw Error('invalid_macos_installation_owner');
    fields(row, 'advisory,image,imageUrl,' + (owner === 'direct' ? 'installer,' : '') + 'notarization,owner,package,platform,teamId');
    const [report, packaged, distribution] = await Promise.all([record(row.notarization), record(row.package),
      readPrivateControl(source(row.advisory.distribution))]);
    const actual = JSON.parse(distribution);
    const payload = macosImage(report, source(row.image), row.imageUrl, 'production', owner);
    const release = packaged.release, helper = packaged.package_helper;
    if (packaged.schema !== 'branespace.macos_package_preparation.v1' || packaged.notarization !== 'not_submitted' ||
        packaged.release_qualified !== false || packaged.publication_eligible !== false ||
        packaged.installation_owner !== owner || actual.installation_owner !== owner ||
        packaged.distribution_sha256 !== createHash('sha256').update(distribution).digest('hex') ||
        packaged.signing?.team_id !== row.teamId || report.team_id !== row.teamId ||
        packaged.image_sha256 !== report.submitted_image.sha256 || packaged.image_size !== report.submitted_image.size ||
        !helper || !/^[0-9a-f]{64}$/.test(helper.sha256) || !Number.isSafeInteger(helper.size) || helper.size < 1 ||
        helper.size > 16 * 1024 ** 2 || !Number.isInteger(helper.mode) || !(helper.mode & 0o100) || (helper.mode & 0o022) ||
        release?.version !== version || release.bundle_build !== Number(revision) ||
        release.architecture !== actual.architecture || release.compatibility_sha256 !== actual.compatibility_sha256 ||
        payload.path !== `/downloads/${version}/macos-${release.os_version}/${release.architecture}/${revision}/` +
          (owner === 'homebrew' ? 'homebrew/Branespace.dmg' : 'Branespace.dmg')) throw Error('macos_signed_distribution_differs');
    const result = owner === 'homebrew' ? { files: [payload] } :
      macosPlan(report, await readPrivateControl(source(row.installer)),
        { image: source(row.image), installer: row.installer, 'image-url': row.imageUrl }, 'production');
    const scopedOffer = { path: '/downloads/updates/v1/stable/macos/' + release.architecture + '.json', version,
      revision: Number(revision), owner, compatibility: release.compatibility_sha256,
      payload: { path: payload.path, sha256: 'sha256:' + payload.sha256, bytes: payload.size } };
    return { ...result, scopedOffer, advisory: { inputs: row.advisory, mac: { owner, path: payload.path } } };
  }
  const installer = source(row.installer);
  const script = row.platform === 'windows' && (row.owner ?? 'direct') === 'direct'
    ? await readSignedWindowsBootstrap(installer) : await readPrivateControl(installer);
  if (row.platform === 'macos') {
    fields(row, 'image,imageUrl,installer,notarization,platform,teamId');
    const report = await record(row.notarization);
    if (report.team_id !== row.teamId || !/^[A-Z0-9]{10}$/.test(row.teamId)) throw Error('expected_apple_team_differs');
    const result = macosPlan(report, script, { image: source(row.image), installer, 'image-url': row.imageUrl }, 'production');
    const parts = result.files[0].path.split('/');
    if (parts[2] !== version || parts[5] !== revision) throw Error('macos_release_differs');
    return result;
  }
  if (row.platform === 'linux') {
    fields(row, (row.advisory === undefined ? '' : 'advisory,') + 'fingerprint,installer,platform,public,repository');
    const report = await record(row.repository);
    const revisions = linuxInstallers[report.architecture];
    const owner = report.package_format === 'deb' ? 'apt' : 'dnf';
    const nativeRevision = revisions ? revisions[owner] : Number(revision);
    if (report.fingerprint !== row.fingerprint || report.package_coordinates?.release_version !== version ||
        report.package_coordinates?.revision !== nativeRevision) throw Error('linux_signer_or_release_differs');
    const selected = linuxPlan(report, source(row.public), 'production');
    if (report.package_format === 'deb') await verifyAptIndexes(report, selected, active);
    if (report.dnf_distribution) await verifyDnf4Catalog(report, selected, active);
    const prefix = '/downloads/linux/production/install/' + version + '/' + report.architecture + '/';
    if (active.has(prefix + 'current/install.sh')) {
      const current = selectedLinuxInstaller(active, prefix);
      if (!revisions || Number(current.path.split('/').at(-2)) > revisions.bootstrap) throw Error('linux_installer_revision_regressed');
    }
    const url = origin + prefix + (revisions ? revisions.bootstrap + '/' : '') + 'install.sh';
    const result = linuxInstallerPlan(report, script, { installer, 'installer-url': url, revisions }, selected);
    const distribution = report.apt_distribution ?? report.dnf_distribution;
    const payload = linuxApplicationPackage(report, selected.files);
    const scopedOffer = distribution && { path: '/downloads/updates/v1/stable/linux/' + owner + '/' + distribution +
      '/' + report.architecture + '.json', version, revision: nativeRevision, owner, compatibility: 'sha256:' + report.compatibility_sha256,
      payload: { path: payload.path, sha256: 'sha256:' + payload.sha256, bytes: payload.size } };
    if (revisions && scopedOffer && active.has(scopedOffer.path)) {
      if (!payloadsOnly && !row.advisory && selected.files.some(file => {
        const held = active.get(file.path);
        return !held || held.sha256 !== file.sha256 || held.size !== file.size;
      })) throw Error('retained_linux_repository_differs_from_active_map');
      if (owner === 'apt' && selectedLinuxInstaller(active, prefix) && !report.apt_predecessor) {
        const index = selected.files.find(file => file.path.endsWith('/Packages'));
        if (active.get(index.path)?.sha256 !== index.sha256) throw Error('active_apt_predecessor_required');
      }
    }
    return { ...result, linux: { arch: report.architecture, required: installerFeeds(script, report.architecture), owner,
      distribution: distribution ?? null }, scopedOffer,
      advisory: row.advisory === undefined ? undefined : { inputs: row.advisory, report, revisions } };
  }
  if (row.platform === 'windows') {
    const owner = row.owner ?? 'direct', managed = owner === 'chocolatey';
    if (!['direct', 'chocolatey'].includes(owner)) throw Error('invalid_windows_installation_owner');
    const expectedFields = ['installer','payload','platform','signerSha256','verification',
      ...(!managed && row.setup !== undefined ? ['setup'] : []),
      ...(row.owner === undefined ? [] : ['advisory','owner']),
      ...(managed ? ['package','packageVerification'] : ['bootstrapVerification','unsignedInstaller'])];
    fields(row, expectedFields.sort().join());
    const payload = source(row.payload);
    const report = await record(row.verification);
    const architecture = report?.architecture;
    if (!['x86_64', 'arm64'].includes(architecture)) throw Error('unsupported_windows_architecture');
    const arm = architecture === 'arm64';
    if (arm && (row.owner !== 'direct' || windowsArm64 === undefined)) throw Error('explicit_windows_arm64_direct_selection_required');
    const build = arm ? String(windowsArm64) : revision;
    const manifest = await readPrivateControl(join(payload, 'payload.json'));
    const catalog = await sourceFacts(join(payload, 'payload.cat'), 16 * 1024 ** 2);
    const options = { payload, installer, 'signer-sha256': row.signerSha256,
      'base-url': origin + '/downloads/windows/production/' + version + '/' + architecture + '/' + build + (managed ? '/chocolatey' : ''),
      ...(managed ? { package: source(row.package) } : {
        unsignedBootstrap: await readPrivateControl(source(row.unsignedInstaller)),
        bootstrapVerification: await record(row.bootstrapVerification) }) };
    const packageReport = managed ? await record(row.packageVerification) : undefined;
    const packageFacts = managed ? await sourceFacts(options.package, 16 * 1024 ** 2) : undefined;
    const result = windowsPlan(report, manifest, script, catalog, options, packageReport, packageFacts, 'production');
    if (row.setup !== undefined) result.files.push(await graphicalSetup(row.setup, version, build, report, active));
    if (row.owner === undefined) return result;
    const records = {};
    let compatibility, lock;
    for (const [key, name] of [['distribution', 'distribution.json'], ['compatibility', 'release/shell-compatibility.json'],
      ['lock', 'release/compatibility-lock.json']]) {
      const raw = await readPrivateControl(source(row.advisory[key]));
      records[name] = { size: Buffer.byteLength(raw), sha256: createHash('sha256').update(raw).digest('hex') };
      if (arm && key === 'compatibility') compatibility = JSON.parse(raw);
      if (arm && key === 'lock') lock = JSON.parse(raw);
      if (key === 'distribution') {
        const distribution = JSON.parse(raw);
        if ((arm && distribution.schema !== 'branespace.application_distribution.v1') || distribution.installation_owner !== owner ||
            distribution.origin !== origin || distribution.channel !== 'production' || distribution.track !== 'stable' ||
            distribution.platform !== 'windows' || distribution.architecture !== architecture ||
            distribution.version !== version || distribution.revision !== Number(build) ||
            distribution.compatibility_sha256 !== 'sha256:' + report.compatibility_sha256 ||
            JSON.stringify(distribution.signer_sha256) !== JSON.stringify(row.signerSha256)) throw Error('windows_protected_distribution_differs');
      }
    }
    if (records['release/shell-compatibility.json'].sha256 !== report.compatibility_sha256) throw Error('windows_archive_compatibility_differs');
    if (arm && (lock?.schema_id !== 'branespace.desktop_release_inputs.v1' || lock.schema_version !== 1 ||
        lock.release?.product !== 'branespace' || lock.release.version !== version ||
        lock.observed_host?.operating_system !== 'windows' || lock.observed_host.architecture !== architecture ||
        compatibility?.schema_id !== 'branespace.web_shell_compatibility.v2' || compatibility.schema_version !== 2 ||
        compatibility.core?.compatibility_lock_sha256 !== 'sha256:' + records['release/compatibility-lock.json'].sha256 ||
        compatibility.envelope?.operating_system?.name !== 'windows' ||
        compatibility.envelope.operating_system.architecture !== architecture ||
        compatibility.envelope.support_profile?.architecture !== architecture)) throw Error('windows_arm64_native_inputs_differ');
    const archive = result.files.find(file => file.path.endsWith('/application.zip'));
    await verifySource(archive, handle => execFileSync('/usr/bin/python3',
      ['-I', '-S', '-B', fileURLToPath(new URL('windows-archive.py', import.meta.url))], { input: JSON.stringify(records),
        stdio: ['pipe', 'pipe', 'pipe', handle.fd], timeout: 30000, maxBuffer: 4096, env: { PATH: '/usr/bin:/bin', LC_ALL: 'C' } }));
    const delivery = result.files.find(file => managed ? file.path.endsWith('.nupkg') : file.path.endsWith('/payload.json'));
    return { ...result,
      scopedOffer: { path: '/downloads/updates/v1/stable/windows/' + architecture + '.json', version, revision: Number(build),
        owner, compatibility: 'sha256:' + report.compatibility_sha256,
        payload: { path: delivery.path, sha256: 'sha256:' + delivery.sha256, bytes: delivery.size } },
      advisory: { inputs: row.advisory, windows: { owner, manifest } } };
  }
  throw Error('unsupported_native_platform');
}

async function verifiedAdvisory({ inputs, report, revisions, mac, windows }, revision, nativeMap, base, groups) {
  fields(inputs, inputs.previous === undefined ? 'compatibility,distribution,index,lock' : 'compatibility,distribution,index,lock,previous');
  const [compatibility, lock, distribution, index, previous] = await Promise.all([
    ...[inputs.compatibility, inputs.lock, inputs.distribution, inputs.index].map(path => readPrivateControl(source(path))),
    inputs.previous === undefined ? undefined : readPrivateControl(source(inputs.previous)),
  ]);
  const owner = mac?.owner ?? windows?.owner;
  const options = { track: 'stable', revision: report ? String(report.package_coordinates.revision) : revision,
    ...(mac ? { image: mac.path, 'macos-owner': owner } : {}),
    ...(windows ? { 'windows-owner': owner } : {}) };
  const build = preceding => prepareIndex(compatibility, lock, nativeMap, options, preceding,
    windows?.manifest ?? JSON.stringify(report), distribution);
  const offer = build(previous);
  const prior = base.get(offer.path);
  if (previous === undefined ? prior !== undefined : !prior || Buffer.byteLength(previous) !== prior.size ||
      createHash('sha256').update(previous).digest('hex') !== prior.sha256) throw Error('prior_advisory_differs_from_active_map');
  const history = previous === undefined ? [] : JSON.parse(previous).releases;
  if (revisions && history.some(entry => entry.version === report.package_coordinates.release_version &&
      entry.installation_owner === (report.package_format === 'deb' ? 'apt' : 'dnf') &&
      entry.revision > report.package_coordinates.revision)) throw Error('linux_package_revision_regressed');
  if (report?.apt_predecessor) {
    const held = report.apt_predecessor;
    if (!history.some(entry => entry.installation_owner === 'apt' &&
      entry.version === report.package_coordinates.release_version && entry.package_version === held.version &&
      entry.delivery.sha256 === 'sha256:' + held.sha256 && entry.delivery.bytes === held.size)) {
      throw Error('apt_predecessor_differs_from_active_advisory');
    }
  }
  const group = groups.get(offer.path);
  if (group && (!owner || group.previous !== previous || group.index !== index ||
      group.file !== source(inputs.index) || group.owners.has(owner))) throw Error('duplicate_native_advisory_coordinate');
  const combined = group ? build(group.offer.text) : offer;
  const owners = group?.owners ?? new Set();
  owners.add(owner);
  groups.set(offer.path, { file: source(inputs.index), index, previous, offer: combined, owners });
}

export async function nativeReleaseInputs(raw, release, base = '{"schemaVersion":1,"files":[]}', { payloadsOnly = false } = {}) {
  const doc = JSON.parse(raw);
  const keys = ['platforms', 'schemaVersion'];
  const desktopRevisions = doc.desktopRevisions;
  if (desktopRevisions !== undefined) {
    if (!validDesktopRevisions(desktopRevisions)) throw Error('invalid_desktop_installer_revisions');
    keys.push('desktopRevisions');
  }
  if (doc.linuxInstallers !== undefined) keys.push('linuxInstallers');
  fields(doc, keys.sort().join());
  if (doc.schemaVersion !== 1 || !Array.isArray(doc.platforms) || !doc.platforms.length || doc.platforms.length > 16) {
    throw Error('bounded_native_inputs_required');
  }
  const [version, revision] = release.split('/');
  const active = parseDownloadManifest(base, 'production');
  const linuxInstallers = doc.linuxInstallers === undefined ? {} : doc.linuxInstallers;
  if (!linuxInstallers || typeof linuxInstallers !== 'object' || Array.isArray(linuxInstallers) ||
      Object.entries(linuxInstallers).some(([arch, revisions]) =>
        !['arm64', 'x86_64'].includes(arch) || !validInstallerRevisions(revisions))) throw Error('invalid_linux_installer_selection');
  const files = new Map();
  const linux = new Map();
  const advisories = [];
  const scopedOffers = new Map();
  for (const row of doc.platforms) {
    const selectedRevision = desktopRevisions && ['macos','windows'].includes(row.platform) ? String(desktopRevisions[row.platform]) : revision;
    const plan = await platformPlan(row, version, selectedRevision, linuxInstallers, active, payloadsOnly, desktopRevisions?.windowsArm64);
    if (plan.advisory) advisories.push({ input: plan.advisory, selectedRevision: String(plan.scopedOffer?.revision ?? selectedRevision) });
    if (plan.scopedOffer) {
      const offers = scopedOffers.get(plan.scopedOffer.path) ?? [];
      const prior = offers.find(item => item.owner === plan.scopedOffer.owner);
      if (prior && JSON.stringify(prior) !== JSON.stringify(plan.scopedOffer)) throw Error('native_sources_disagree_on_scoped_offer');
      if (!prior) offers.push(plan.scopedOffer);
      scopedOffers.set(plan.scopedOffer.path, offers);
    }
    if (plan.linux) {
      const { arch, required } = plan.linux;
      for (const owner of ['apt', 'dnf']) {
        const key = owner + '/' + arch;
        const host = linux.get(key) ?? { required: required[owner], observed: new Set() };
        if (owner === plan.linux.owner) host.observed.add(plan.linux.distribution);
        linux.set(key, host);
      }
    }
    for (const file of plan.files) {
      await verifySource(file);
      const previous = files.get(file.path);
      if (previous && (file.sha256 !== previous.sha256 || file.size !== previous.size)) {
        throw Error('native_sources_disagree_on_download');
      }
      files.set(file.path, file);
    }
  }
  for (const { required, observed } of linux.values()) {
    if (required.length !== observed.size || !required.every(name => observed.has(name))) {
      throw Error('each_installer_distribution_requires_its_current_native_repository');
    }
  }
  for (const arch of Object.keys(linuxInstallers)) {
    if (!linux.has('apt/' + arch)) throw Error('linux_installer_architecture_missing');
  }
  const plan = { schemaVersion: 1, channel: 'production', files: [...files.values()] };
  if (advisories.length && !payloadsOnly) {
    const nativeMap = productionPublicationPlan(JSON.stringify(plan), base).candidateText;
    const current = parseDownloadManifest(base, 'production');
    const groups = new Map();
    for (const { input, selectedRevision } of advisories) await verifiedAdvisory(input, selectedRevision, nativeMap, current, groups);
    for (const { file, index, offer } of groups.values()) {
      if (offer.text !== index) throw Error('advisory_differs_from_protected_native_inputs');
      if (files.has(offer.path)) throw Error('duplicate_native_advisory_coordinate');
      files.set(offer.path, { file, path: offer.path, sha256: offer.sha256, size: offer.size });
    }
    plan.files = [...files.values()];
  }
  return { plan, scopedOffers, desktopRevisions };
}

export async function nativeFilePlan(raw, release, base) {
  return (await nativeReleaseInputs(raw, release, base)).plan;
}
