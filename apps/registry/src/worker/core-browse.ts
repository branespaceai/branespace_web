import { sanitizeExternalHttpsUrl, type PaginatedResponse, type PluginSummary } from '@branespace/registry-contracts';
import { HF5_CORE_VERSION, isNewerStableVersion } from './compatibility';
import type { RegistryEnv } from './env';
import { releaseSourceUrl, type Release } from './publication';
import { canonical, head, metadataSet, objectBytes, objectKey, sha, type Target } from './publication_store';

type Page = PaginatedResponse<PluginSummary>;
type Candidate = {
  plugin_id: string; current_version: string; version: string; published_at: string; compatibility_json: string;
  artifact_sha256: string; artifact_r2_key: string; artifact_size_bytes: number; manifest_sha256: string;
  release_sha256: string; release_size: number;
};

async function signedSummary(env: RegistryEnv, item: PluginSummary, row: Candidate, targets: Record<string, Target>) {
  const descriptor = targets[`releases/${item.id}/${row.version}.json`];
  const packagePath = `packages/${row.artifact_sha256}.bspkg`;
  const payload = targets[packagePath];
  if (row.artifact_r2_key !== objectKey(row.artifact_sha256) ||
      descriptor?.hashes.sha256 !== row.release_sha256 || descriptor.length !== row.release_size ||
      payload?.hashes.sha256 !== row.artifact_sha256 || payload.length !== row.artifact_size_bytes) return item;
  const raw = await objectBytes(env, row.release_sha256, 1_048_576);
  const release = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)) as Release;
  const compatibility = { kernel: HF5_CORE_VERSION, platforms: release.compatibility.platforms };
  if (raw.length !== descriptor.length || release.schemaVersion !== 1 || release.profile !== 'branespace.registry.package.v1' ||
      release.registryId !== env.REGISTRY_ID || release.pluginId !== item.id || release.version !== row.version ||
      release.manifestSha256 !== row.manifest_sha256 || release.package.target !== packagePath ||
      release.package.sha256 !== row.artifact_sha256 || release.package.sizeBytes !== row.artifact_size_bytes ||
      release.compatibility.coreVersion !== HF5_CORE_VERSION || canonical(compatibility) !== row.compatibility_json) return item;
  const sourceRepositoryUrl = releaseSourceUrl(release, true);
  if (sanitizeExternalHttpsUrl(sourceRepositoryUrl) !== sourceRepositoryUrl) return item;
  return { ...item, currentVersion: release.version, compatibility, sourceRepositoryUrl, updatedAt: row.published_at };
}

// Preserve the default listing's membership, ordering and pagination. D1 only
// nominates releases. The active signed targets must confirm each nomination.
export async function compatiblePage(env: RegistryEnv, page: Page): Promise<Page> {
  if (!env.REGISTRY_DB || !env.REGISTRY_TUF_ROOT_SHA256 || !env.PLUGIN_PACKAGES ||
      env.REGISTRY_DATA_SOURCE === 'static' || !page.items.length) return page;
  try {
    const active = await head(env);
    if (!active.generation) return page;
    const rows = await env.REGISTRY_DB.prepare(`
      SELECT v.plugin_id, p.current_version, v.version, v.published_at, v.compatibility_json,
        v.artifact_sha256, v.artifact_r2_key, v.artifact_size_bytes, v.manifest_sha256,
        t.sha256 AS release_sha256, t.size_bytes AS release_size
      FROM plugins p
      JOIN plugin_versions v ON v.plugin_id=p.id AND v.channel=p.release_channel
      JOIN registry_tuf_targets t ON t.path='releases/' || p.id || '/' || v.version || '.json'
      JOIN registry_tuf_targets a ON a.path='packages/' || v.artifact_sha256 || '.bspkg'
        AND a.sha256=v.artifact_sha256 AND a.size_bytes=v.artifact_size_bytes
      WHERE p.id IN (SELECT value FROM json_each(?)) AND p.status='published'
        AND p.publisher_id='ai.branespace' AND p.official=1 AND p.verification='official' AND p.release_channel='stable'
        AND v.status='published' AND v.signature_status='registry-signed' AND v.published_at>=p.updated_at
        AND CASE WHEN json_valid(v.compatibility_json) THEN json_extract(v.compatibility_json, '$.kernel') END=?
    `).bind(JSON.stringify(page.items.map(item => item.id)), HF5_CORE_VERSION).all<Candidate>();
    if (!rows.success) return page;
    const latest = new Map<string, Candidate>();
    for (const row of rows.results) {
      const previous = latest.get(row.plugin_id)?.version ?? row.current_version;
      if (isNewerStableVersion(row.version, previous)) latest.set(row.plugin_id, row);
    }
    if (!latest.size) return page;
    const { values } = await metadataSet(env, {
      root: sha(active.root_sha256), targets: sha(active.targets_sha256),
      snapshot: sha(active.snapshot_sha256), timestamp: sha(active.timestamp_sha256),
    });
    // Read one bounded descriptor at a time, never an entire package.
    const items = [];
    for (const item of page.items) {
      const row = latest.get(item.id);
      items.push(row && row.current_version === item.currentVersion
        ? await signedSummary(env, item, row, values.targets.signed.targets!).catch(() => item) : item);
    }
    if ((await head(env)).generation === active.generation) return { ...page, items };
  } catch {
    // Missing or expired metadata never displaces the ordinary listing.
  }
  return page;
}
