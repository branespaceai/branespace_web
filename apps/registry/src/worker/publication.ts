import type { ReleaseChannel } from '@branespace/registry-contracts';
import type { D1PreparedStatementLike, RegistryEnv } from './env';
import { FINAL_VERSION, HF5_CORE_VERSION, isNewerStableVersion } from './compatibility';
import { pluginSlug } from './catalog-slugs';
import { bounded, canonical, checked, hash, head, MAX_OBJECT, metadataSet, objectBytes,
  objectKey, putObject, sha, type Metadata, type PublicationHead, type Role, type Target } from './publication_store';

export type Release = { schemaVersion: number; profile: string; registryId: string; pluginId: string; version: string;
  name: string; manifestSha256: string; package: { target: string; sha256: string; sizeBytes: number };
  source: { repository: string; commit: string; subpath: string }; license: string;
  compatibility: { python: string; coreVersion: string; platforms: string[]; architectures: string[] };
  files: { path: string; sha256: string; sizeBytes: number }[] };
type Listing = { releaseSha256: string; manifest: string; summary: string; description: string; category: string };
type PreservedRelease = { pluginId: string; version: string };
type Candidate = { schemaVersion: number; generation: string; previousGeneration: string;
  registryId: string; metadata: Record<Role, string>; releases: Listing[]; releaseChannel?: ReleaseChannel;
  preserveCurrent?: PreservedRelease };
const OWNER_BASE = '/api/publisher/v1/';
const ROLES: Role[] = ['root', 'targets', 'snapshot', 'timestamp'];
const PUBLISHED_CURRENT = `SELECT v.channel FROM plugins p
  JOIN plugin_versions v ON v.plugin_id=p.id AND v.version=p.current_version AND v.channel=p.release_channel
  JOIN registry_tuf_targets t ON t.path='releases/' || p.id || '/' || v.version || '.json'
  WHERE p.id=? AND p.current_version=? AND p.publisher_id='ai.branespace' AND p.official=1
    AND p.status='published' AND v.status='published' AND v.signature_status='registry-signed'`;
const response = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } });

export function releaseSourceUrl({ license, source }: Release, official: boolean): string {
  checked(!official || (license === 'AGPL-3.0-only' && source.repository === 'https://github.com/branespaceai/branespace_plugins'
    && typeof source.commit === 'string' && /^[0-9a-f]{40}$/.test(source.commit) && typeof source.subpath === 'string'));
  return source.repository + '/tree/' + source.commit + '/' + source.subpath.split('/').map(encodeURIComponent).join('/');
}

async function authenticated(request: Request, env: RegistryEnv): Promise<boolean> {
  if (!env.REGISTRY_PUBLICATION_TOKEN || env.REGISTRY_PUBLICATION_TOKEN.length < 40) return false;
  const supplied = request.headers.get('authorization') ?? '';
  if (supplied.length > 512) return false;
  const left = await hash(new TextEncoder().encode(supplied));
  const right = await hash(new TextEncoder().encode('Bearer ' + env.REGISTRY_PUBLICATION_TOKEN));
  let difference = 0; for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}
function exact(value: object, names: string): void {
  checked(Object.keys(value).sort().join(' ') === names.split(' ').sort().join(' '));
}
function coordinate(value: unknown): string {
  checked(typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value) && !['.', '..'].includes(value));
  return value;
}
function size(value: unknown, maximum: number): number {
  checked(typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= maximum); return value;
}
function targetRef(target: Target | undefined, raw: Uint8Array, digest: string): asserts target is Target {
  checked(target && Object.keys(target).sort().join(',') === 'hashes,length'
    && Object.keys(target.hashes).join(',') === 'sha256' && target.length === raw.length && target.hashes.sha256 === digest);
}

export async function commitGeneration(env: RegistryEnv, current: PublicationHead, refs: Record<Role, string>,
  raw: Record<Role, Uint8Array>, values: Record<Role, Metadata>, generation: string, candidateDigest: string,
  kind: 'publication' | 'renewal', additions: D1PreparedStatementLike[], preserveCurrent?: PreservedRelease): Promise<void> {
  const db = env.REGISTRY_DB; checked(db?.batch);
  checked(/^[0-9a-f]{32}$/.test(generation) && generation !== current.generation);
  for (const role of ROLES) {
    const oldDigest = current[(role + '_sha256') as keyof PublicationHead];
    if (oldDigest) {
      const old = await db.prepare('SELECT version, sha256 FROM registry_tuf_metadata WHERE role=? AND sha256=?')
        .bind(role, oldDigest).first<{ version: number; sha256: string }>();
      checked(old && (values[role].signed.version > old.version
        || (values[role].signed.version === old.version && refs[role] === old.sha256)), 'Metadata would roll back or replace an immutable version.');
    }
  }
  const now = new Date().toISOString();
  const guard = preserveCurrent ? ` AND EXISTS (${PUBLISHED_CURRENT})` : '';
  const guardValues = preserveCurrent ? [preserveCurrent.pluginId, preserveCurrent.version] : [];
  const statements = [db.prepare(`UPDATE registry_publication_head SET generation=?, root_sha256=?,
    targets_sha256=?, snapshot_sha256=?, timestamp_sha256=?, updated_at=? WHERE singleton=1 AND generation=?${guard}`)
    .bind(generation, refs.root, refs.targets, refs.snapshot, refs.timestamp, now, current.generation, ...guardValues),
  // This CHECK failure rolls back the entire D1 batch when the CAS changed zero rows.
  db.prepare(`INSERT INTO registry_publications(generation,previous_generation,candidate_sha256,kind,committed_at,committed_guard)
    VALUES (?,?,?,?,?,CASE WHEN (SELECT generation FROM registry_publication_head WHERE singleton=1)=? THEN 1 ELSE 0 END)`)
    .bind(generation, current.generation, candidateDigest, kind, now, generation)];
  for (const role of ROLES) statements.push(db.prepare(`INSERT INTO registry_tuf_metadata(role,version,sha256,size_bytes)
    VALUES (?,?,?,?) ON CONFLICT(role,version) DO NOTHING`).bind(role, values[role].signed.version, refs[role], raw[role].length));
  statements.push(...additions);
  statements.push(db.prepare(`INSERT INTO registry_metadata(key,value,updated_at) VALUES ('catalog_revision',?,?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`).bind(generation, now));
  await db.batch(statements);
}

export interface CommunityPublication { publisherId: string; additions: D1PreparedStatementLike[] }
// Internal composition only. The HTTP operator endpoint cannot supply this argument.
export async function publish(env: RegistryEnv, input: Candidate, candidateDigest: string, community?: CommunityPublication): Promise<Response> {
  let fields = 'schemaVersion generation previousGeneration registryId metadata releases';
  if (Object.hasOwn(input, 'releaseChannel')) {
    fields += ' releaseChannel';
    checked(!community && (input.releaseChannel === 'stable' || input.releaseChannel === 'beta' || input.releaseChannel === 'alpha'),
      'Only the official publisher may select a release channel.');
  }
  const retained = input.preserveCurrent;
  if (Object.hasOwn(input, 'preserveCurrent')) {
    fields += ' preserveCurrent';
    checked(!community && retained && typeof retained === 'object' &&
      Array.isArray(input.releases) && input.releases.length === 1,
      'Preserving a current release requires one explicitly selected official plugin.');
    exact(retained, 'pluginId version');
    coordinate(retained.pluginId); coordinate(retained.version);
  }
  exact(input, fields);
  checked(input.schemaVersion === 1 && input.registryId === env.REGISTRY_ID && Array.isArray(input.releases)
    && input.releases.length > 0 && input.releases.length <= 64);
  const current = await head(env);
  if (input.previousGeneration !== current.generation) return response({ error: 'publication_conflict' }, 409);
  const { raw, values } = await metadataSet(env, input.metadata);
  const targets = values.targets.signed.targets!;
  const db = env.REGISTRY_DB!;
  const currentRelease = retained && await db.prepare(PUBLISHED_CURRENT)
    .bind(retained.pluginId, retained.version).first<{ channel: ReleaseChannel }>();
  if (retained) checked(currentRelease, 'The expected official release is not published as current.');
  const previous = await db.prepare('SELECT path, sha256, size_bytes FROM registry_tuf_targets').all<{
    path: string; sha256: string; size_bytes: number }>();
  checked(previous.success);
  for (const old of previous.results) {
    checked(targets[old.path]?.hashes.sha256 === old.sha256 && targets[old.path]?.length === old.size_bytes,
      'Publication may not remove or replace an immutable target.');
  }
  const newTargets = new Map<string, Target>();
  const publisherId = community?.publisherId ?? 'ai.branespace';
  checked(!community || /^community\.p[a-f0-9]{32}$/.test(publisherId));
  const additions: D1PreparedStatementLike[] = [...(community?.additions ?? [])];
  const now = new Date().toISOString();
  if (!community && !retained) additions.push(db.prepare(`INSERT INTO publishers(id,slug,display_name,description,verification_status,website_url,source_profile_url,created_at,updated_at)
    VALUES ('ai.branespace','branespace','Branespace','Official plugins maintained by Branespace.','official','https://branespace.ai','https://github.com/branespaceai',?,?)
    ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name,description=excluded.description,
    source_profile_url=excluded.source_profile_url,updated_at=excluded.updated_at`).bind(now, now));
  const seen = new Set<string>();
  const slugs = new Set<string>();
  for (const listing of input.releases) {
    exact(listing, 'releaseSha256 manifest summary description category');
    const releaseRaw = await objectBytes(env, sha(listing.releaseSha256), 1_048_576);
    const release = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(releaseRaw)) as Release;
    checked(canonical(release) === new TextDecoder().decode(releaseRaw));
    exact(release, 'schemaVersion profile registryId pluginId version name manifestSha256 package source license compatibility files');
    checked(release.schemaVersion === 1 && release.profile === (community ? 'branespace.registry.package.v2' : 'branespace.registry.package.v1') && release.registryId === env.REGISTRY_ID);
    coordinate(release.pluginId); coordinate(release.version);
    checked(input.releaseChannel !== 'stable' || FINAL_VERSION.test(release.version),
      'The stable channel requires a final numeric release version.');
    if (release.compatibility.coreVersion === HF5_CORE_VERSION) {
      checked(!community && retained && currentRelease?.channel === 'stable' && input.releaseChannel === 'stable'
        && isNewerStableVersion(release.version, retained.version),
        'A host-specific release must preserve the previous stable release.');
    } else {
      checked(community || release.compatibility.coreVersion === '0.1.0', 'Unsupported official Core version.');
    }
    checked(release.pluginId.startsWith(publisherId + '.') && !seen.has(release.pluginId)); seen.add(release.pluginId);
    const sourceUrl = releaseSourceUrl(release, !community);
    checked(typeof listing.summary === 'string' && listing.summary.length > 0 && listing.summary.length <= 2048
      && typeof listing.description === 'string' && listing.description.length <= 32768
      && typeof listing.category === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(listing.category));
    const manifestBytes = new TextEncoder().encode(listing.manifest);
    checked(manifestBytes.length <= 262144 && await hash(manifestBytes) === sha(release.manifestSha256));
    const manifest = JSON.parse(listing.manifest) as { id: string; version: string; name: string };
    checked(manifest.id === release.pluginId && manifest.version === release.version && manifest.name === release.name);
    const releasePath = `releases/${release.pluginId}/${release.version}.json`;
    const releaseTarget = targets[releasePath];
    targetRef(releaseTarget, releaseRaw, listing.releaseSha256);
    checked(release.package.target === `packages/${sha(release.package.sha256)}.bspkg`);
    const packageRaw = await objectBytes(env, release.package.sha256, size(release.package.sizeBytes, MAX_OBJECT));
    const packageTarget = targets[release.package.target];
    targetRef(packageTarget, packageRaw, release.package.sha256);
    newTargets.set(releasePath, releaseTarget); newTargets.set(release.package.target, packageTarget);
    const old = await db.prepare('SELECT artifact_sha256, manifest_sha256, channel FROM plugin_versions WHERE plugin_id=? AND version=?')
      .bind(release.pluginId, release.version).first<{ artifact_sha256: string; manifest_sha256: string; channel: ReleaseChannel }>();
    checked(!old || (old.artifact_sha256 === release.package.sha256 && old.manifest_sha256 === release.manifestSha256),
      'Release coordinate already identifies different immutable bytes.');
    checked(!old || input.releaseChannel === undefined || input.releaseChannel === old.channel,
      'Release coordinate already has a different channel.');
    const channel = old?.channel ?? input.releaseChannel ?? 'alpha';
    const compatibility = canonical({ kernel: release.compatibility.coreVersion, platforms: release.compatibility.platforms });
    const versionRow = db.prepare(`INSERT INTO plugin_versions(plugin_id,version,channel,published_at,changelog,manifest_json,manifest_sha256,
      artifact_r2_key,artifact_sha256,artifact_size_bytes,signature_status,compatibility_json,status)
      VALUES (?,?,?,?,'Signed immutable plugin package; enablement and activation remain local.',?,?,?,?,?,'registry-signed',?,'published')
      ON CONFLICT(plugin_id,version) DO NOTHING`).bind(release.pluginId, release.version, channel, now, listing.manifest,
        release.manifestSha256, objectKey(release.package.sha256), release.package.sha256, release.package.sizeBytes, compatibility);
    if (retained) {
      checked(retained.pluginId === release.pluginId && retained.version !== release.version && !old,
        'The new release must be an unpublished version of the selected plugin.');
      additions.push(versionRow);
      continue;
    }
    const publisher = await db.prepare('SELECT publisher_id, status FROM plugins WHERE id=?').bind(release.pluginId)
      .first<{ publisher_id: string; status: string }>();
    checked(!publisher || publisher.publisher_id === publisherId || (!community && publisher.status === 'quarantined'));
    const slug = pluginSlug(release.pluginId);
    checked(!slugs.has(slug), 'Plugin identities produce a duplicate catalog slug.');
    slugs.add(slug);
    const occupied = await db.prepare('SELECT id FROM plugins WHERE slug=? AND id<>?')
      .bind(slug, release.pluginId).first<{ id: string }>();
    checked(!occupied, 'Catalog slug already belongs to another plugin.');
    additions.push(db.prepare(`INSERT INTO plugins(id,slug,publisher_id,display_name,summary,description,trust_mode,verification,
      current_version,release_channel,license_spdx,source_repository_url,icon_url,compatibility_json,tags_json,screenshots_json,
      featured,official,status,search_text,created_at,updated_at) VALUES (?,?,?,?,?,?,'trusted-native',?,?,?,?,?,?,?,'[]','[]',0,?,'published',?,?,?)
      ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,publisher_id=excluded.publisher_id,display_name=excluded.display_name,
      summary=excluded.summary,description=excluded.description,current_version=excluded.current_version,release_channel=excluded.release_channel,
      license_spdx=excluded.license_spdx,source_repository_url=excluded.source_repository_url,icon_url=excluded.icon_url,
      compatibility_json=excluded.compatibility_json,trust_mode=excluded.trust_mode,documentation_url=NULL,
      tags_json='[]',screenshots_json='[]',featured=0,official=excluded.official,verification=excluded.verification,status='published',
      search_text=excluded.search_text,updated_at=excluded.updated_at`)
      .bind(release.pluginId, slug, publisherId, release.name, listing.summary, listing.description, community ? 'community' : 'official', release.version, channel,
        release.license, sourceUrl,
        '/icons/agentic.svg', compatibility, community ? 0 : 1, (release.pluginId + ' ' + release.name + ' ' + listing.summary).toLowerCase(), now, now));
    additions.push(versionRow);
    additions.push(db.prepare('INSERT INTO categories(id,name,description) VALUES (?,?,?) ON CONFLICT(id) DO NOTHING')
      .bind(listing.category, listing.category[0]!.toUpperCase() + listing.category.slice(1), 'Official ' + listing.category + ' plugins.'));
    // Prototype presentation claims must not survive a real release replacement.
    // Permission grants are local; undeclared listing claims remain absent.
    for (const table of ['plugin_permissions', 'plugin_contributions', 'plugin_dependencies']) {
      additions.push(db.prepare(`DELETE FROM ${table} WHERE plugin_id=?`).bind(release.pluginId));
    }
    additions.push(db.prepare('DELETE FROM plugin_categories WHERE plugin_id=?').bind(release.pluginId));
    additions.push(db.prepare('INSERT INTO plugin_categories(plugin_id,category_id) VALUES (?,?)').bind(release.pluginId, listing.category));
  }
  const accounted = new Set([...previous.results.map(item => item.path), ...newTargets.keys()]);
  checked(Object.keys(targets).length === accounted.size && Object.keys(targets).every(path => accounted.has(path)),
    'Signed targets contain an unpublished or unverified release.');
  for (const [path, target] of newTargets) additions.push(db.prepare(`INSERT INTO registry_tuf_targets(path,sha256,size_bytes,generation)
    VALUES (?,?,?,?) ON CONFLICT(path) DO NOTHING`).bind(path, target.hashes.sha256, target.length, input.generation));
  try {
    await commitGeneration(env, current, input.metadata, raw, values, input.generation, candidateDigest, 'publication', additions, retained);
  } catch {
    return response({ error: 'publication_outcome_unknown', generation: input.generation,
      instruction: 'Read this publication receipt before any retry.' }, 503);
  }
  return response({ generation: input.generation, published: input.releases.length, candidateSha256: candidateDigest });
}

export async function publicationRoutes(request: Request, env: RegistryEnv): Promise<Response | undefined> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(OWNER_BASE)) return;
  // Owner authority is checked before reading bodies or touching either store.
  if (!await authenticated(request, env)) return response({ error: 'publication_authority_required' }, 401);
  if (url.search) return response({ error: 'query_not_allowed' }, 422);
  const suffix = url.pathname.slice(OWNER_BASE.length);
  try {
    if (suffix === 'state' && request.method === 'GET') return response(await head(env));
    const receipt = /^publications\/([0-9a-f]{32})$/.exec(suffix);
    if (receipt && request.method === 'GET') {
      const row = await env.REGISTRY_DB!.prepare('SELECT generation,previous_generation,candidate_sha256,kind,committed_at FROM registry_publications WHERE generation=?')
        .bind(receipt[1]!).first();
      return response(row ?? { error: 'publication_not_found' }, row ? 200 : 404);
    }
    const object = /^objects\/([0-9a-f]{64})$/.exec(suffix);
    if (object && request.method === 'PUT') {
      const raw = await bounded(request.body, MAX_OBJECT);
      checked(await hash(raw) === object[1]);
      return response(await putObject(env, raw));
    }
    if (suffix === 'releases' && request.method === 'POST') {
      const raw = await bounded(request.body, 8_388_608);
      const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)) as Candidate;
      checked(canonical(input) === new TextDecoder().decode(raw));
      return await publish(env, input, await hash(raw));
    }
    return response({ error: 'publisher_route_not_found' }, 404);
  } catch {
    return response({ error: 'publication_rejected', instruction: 'Review candidate identity, signatures, immutable coordinates and object readback.' }, 422);
  }
}
