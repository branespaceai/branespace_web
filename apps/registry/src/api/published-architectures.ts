import type { PluginDetail } from '@branespace/registry-contracts';
import type { Release } from '../worker/publication';
import type { Metadata } from '../worker/publication_store';

const tuf = '/api/registry/v1/tuf';
const options: RequestInit = { cache: 'no-store', credentials: 'omit', redirect: 'error' };
const coordinate = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
type Architecture = 'arm64' | 'x86_64';

export async function publishedArchitectures(
  plugin: PluginDetail,
  read: typeof fetch = fetch,
): Promise<readonly Architecture[] | undefined> {
  const version = plugin.versions.find(item => item.version === plugin.currentVersion);
  if (!version || version.status !== 'published'
    || !['registry-signed', 'publisher-and-registry-signed'].includes(version.signatureStatus)
    || !coordinate.test(plugin.id) || !coordinate.test(version.version)) return;

  // The Worker serves immutable targets only after committing their signed generation.
  // This optional website read grants no trust to a local Core or plugin.
  try {
    const index = await read(`${tuf}/metadata/targets.json`, options);
    if (!index.ok) return;
    const { signed } = await index.json() as Metadata;
    const prefix = `releases/${plugin.id}/`;
    const target = signed._type === 'targets' && signed.targets?.[`${prefix}${version.version}.json`];
    if (!target || !/^[0-9a-f]{64}$/.test(target.hashes.sha256)
      || !Number.isSafeInteger(target.length) || target.length < 1 || target.length > 1_048_576) return;

    const response = await read(`${tuf}/targets/${prefix}${target.hashes.sha256}.${version.version}.json`, options);
    if (!response.ok) return;
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength !== target.length) return;
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
      octet => octet.toString(16).padStart(2, '0')).join('');
    if (digest !== target.hashes.sha256) return;

    const release = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Release;
    if (release.schemaVersion !== 1 || !['branespace.registry.package.v1', 'branespace.registry.package.v2'].includes(release.profile)
      || release.pluginId !== plugin.id || release.version !== version.version
      || release.manifestSha256 !== version.manifestSha256 || release.package.sha256 !== version.artifactSha256
      || release.package.target !== `packages/${version.artifactSha256}.bspkg`
      || release.package.sizeBytes !== version.artifactSizeBytes || release.compatibility.coreVersion !== plugin.compatibility.kernel) return;
    const { platforms, architectures } = release.compatibility;
    const displayed = plugin.compatibility.platforms;
    if (!Array.isArray(platforms) || platforms.length !== displayed.length || new Set(platforms).size !== displayed.length
      || !platforms.every(platform => displayed.includes(platform))) return;
    if (!Array.isArray(architectures) || !architectures.length || new Set(architectures).size !== architectures.length
      || !architectures.every(arch => arch === 'arm64' || arch === 'x86_64')) return;
    return architectures;
  } catch {
    return undefined;
  }
}

export function architectureLabel(architecture: Architecture, platforms: readonly string[]): string {
  if (platforms.length === 1 && platforms[0] === 'darwin') {
    return architecture === 'arm64' ? 'Apple silicon (ARM64)' : 'Intel (x86-64)';
  }
  return architecture === 'arm64' ? 'ARM64' : 'x86-64';
}
