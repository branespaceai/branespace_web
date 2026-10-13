import type {
  InstallIntentResponse,
  PluginDetail,
  PluginSummary,
  PublisherSummary,
  RegistryDiscoveryDocument,
  RegistryPublicKey,
  ReleaseDescriptor,
} from './types';

export const REGISTRY_PROTOCOL_ID = 'ai.branespace.registry' as const;
export const REGISTRY_PROTOCOL_VERSION = '1.0' as const;
export const DEFAULT_LOCAL_BRANESPACE_URL = 'http://127.0.0.1:47371';
export const OFFICIAL_REGISTRY_ID = 'ai.branespace.registry.official';
export const OFFICIAL_REGISTRY_NAME = 'Official branespace Registry';
const PROTOTYPE_REGISTRY_KEY_ID = 'official-prototype-2026-01';
const MAX_REGISTRY_ORIGIN_BYTES = 2_048;
const MAX_REGISTRY_ID_BYTES = 255;
const MAX_REGISTRY_NAME_BYTES = 128;
const MAX_REGISTRY_CAPABILITIES = 64;
const MAX_REGISTRY_KEYS = 16;
const MAX_KEY_ID_BYTES = 128;
const MAX_ENCODED_KEY_BYTES = 683;
const MAX_PROTOTYPE_KEY_BYTES = 512;
const REGISTRY_ID_PATTERN = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;
const CAPABILITY_PATTERN = /^[a-z][a-z0-9-]{0,63}$/;
const KEY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const DNS_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const UNSAFE_TEXT_PATTERN = /\p{C}/u;
const PROTOTYPE_PUBLIC_KEY = 'PROTOTYPE_ONLY_REPLACE_WITH_REAL_ED25519_PUBLIC_KEY';
const REGISTRY_CAPABILITIES = [
  'search',
  'packages',
  'release-descriptors',
  'publishers',
  'categories',
] as const;
const REGISTRY_PUBLIC_KEYS = [
  {
    id: PROTOTYPE_REGISTRY_KEY_ID,
    algorithm: 'ed25519',
    publicKey: PROTOTYPE_PUBLIC_KEY,
    status: 'prototype-placeholder',
  },
] as const satisfies readonly RegistryPublicKey[];

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function isBoundedUrlText(value: string): boolean {
  return value.length > 0
    && utf8ByteLength(value) <= MAX_REGISTRY_ORIGIN_BYTES
    && value.trim() === value
    && !/[\s\\]/u.test(value)
    && !UNSAFE_TEXT_PATTERN.test(value);
}

export function sanitizeSameOriginPath(value: string): string | undefined {
  if (!isBoundedUrlText(value) || !value.startsWith('/') || value.startsWith('//')) return undefined;
  try {
    const base = 'https://registry.invalid';
    const parsed = new URL(value, base);
    const serialized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    return parsed.origin === base && serialized === value ? serialized : undefined;
  } catch {
    return undefined;
  }
}

export function sanitizeSameOriginAssetPath(value: string): string | undefined {
  if (value.includes('?') || value.includes('#')) return undefined;
  return sanitizeSameOriginPath(value);
}

export function sanitizeExternalHttpsUrl(value: string): string | undefined {
  if (!isBoundedUrlText(value)) return undefined;
  try {
    const parsed = new URL(value);
    if (
      parsed.protocol !== 'https:'
      || parsed.username
      || parsed.password
      || !parsed.hostname
      || parsed.hostname.endsWith('.')
      || parsed.port === '0'
    ) {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}

export function sanitizeDocumentationUrl(value: string): string | undefined {
  return sanitizeSameOriginPath(value) ?? sanitizeExternalHttpsUrl(value);
}

function requireSameOriginAssetPath(value: string): string {
  const safe = sanitizeSameOriginAssetPath(value);
  if (safe === undefined) {
    throw new Error('Plugin image metadata must be a canonical same-origin absolute path.');
  }
  return safe;
}

export function projectPublicPublisherSummary(publisher: PublisherSummary): PublisherSummary {
  const websiteUrl = publisher.websiteUrl
    ? sanitizeExternalHttpsUrl(publisher.websiteUrl)
    : undefined;
  const sourceProfileUrl = publisher.sourceProfileUrl
    ? sanitizeExternalHttpsUrl(publisher.sourceProfileUrl)
    : undefined;
  return {
    id: publisher.id,
    slug: publisher.slug,
    displayName: publisher.displayName,
    description: publisher.description,
    verification: publisher.verification,
    ...(websiteUrl ? { websiteUrl } : {}),
    ...(sourceProfileUrl ? { sourceProfileUrl } : {}),
  };
}

export function hasPublishedCurrentRelease(plugin: PluginDetail): boolean {
  return plugin.versions.some(
    (version) => version.version === plugin.currentVersion
      && version.channel === plugin.releaseChannel
      && version.status === 'published',
  );
}

export function projectPublicPluginDetail(plugin: PluginDetail): PluginDetail {
  const summary = projectPublicPluginSummary(plugin);
  const readmeUrl = plugin.readmeUrl
    ? sanitizeDocumentationUrl(plugin.readmeUrl)
    : undefined;
  return {
    ...summary,
    description: plugin.description,
    screenshots: plugin.screenshots
      .map(sanitizeSameOriginAssetPath)
      .filter((value): value is string => value !== undefined),
    contributions: structuredClone(plugin.contributions),
    permissions: structuredClone(plugin.permissions),
    dependencies: structuredClone(plugin.dependencies),
    versions: structuredClone(plugin.versions.filter((version) => version.status === 'published')),
    ...(readmeUrl ? { readmeUrl } : {}),
  };
}

export function projectPublicPluginSummary(plugin: PluginSummary): PluginSummary {
  const sourceRepositoryUrl = plugin.sourceRepositoryUrl
    ? sanitizeExternalHttpsUrl(plugin.sourceRepositoryUrl)
    : undefined;
  const documentationUrl = plugin.documentationUrl
    ? sanitizeDocumentationUrl(plugin.documentationUrl)
    : undefined;
  return {
    id: plugin.id,
    slug: plugin.slug,
    displayName: plugin.displayName,
    summary: plugin.summary,
    publisher: projectPublicPublisherSummary(plugin.publisher),
    currentVersion: plugin.currentVersion,
    releaseChannel: plugin.releaseChannel,
    trustMode: plugin.trustMode,
    verification: plugin.verification,
    categories: structuredClone(plugin.categories),
    tags: structuredClone(plugin.tags),
    iconUrl: requireSameOriginAssetPath(plugin.iconUrl),
    licenseSpdx: plugin.licenseSpdx,
    ...(sourceRepositoryUrl ? { sourceRepositoryUrl } : {}),
    ...(documentationUrl ? { documentationUrl } : {}),
    compatibility: structuredClone(plugin.compatibility),
    updatedAt: plugin.updatedAt,
    featured: plugin.featured,
    official: plugin.official,
  };
}

export function projectPublicPluginDetails(plugins: readonly PluginDetail[]): PluginDetail[] {
  const projected: PluginDetail[] = [];
  for (const plugin of plugins) {
    if (!hasPublishedCurrentRelease(plugin)) continue;
    try {
      projected.push(projectPublicPluginDetail(plugin));
    } catch {
      // Invalid required public URL metadata excludes the plugin fail closed.
    }
  }
  return projected;
}

function assertBoundedAscii(value: string, fieldName: string, maximumBytes: number): void {
  if (
    !value
    || utf8ByteLength(value) > maximumBytes
    || [...value].some((character) => character.codePointAt(0)! > 0x7f)
  ) {
    throw new Error(`${fieldName} must be non-empty ASCII bounded to ${maximumBytes} bytes.`);
  }
}

export function validateRegistryId(value: string): string {
  assertBoundedAscii(value, 'Registry id', MAX_REGISTRY_ID_BYTES);
  if (!REGISTRY_ID_PATTERN.test(value)) {
    throw new Error('Registry id is not a canonical registry identifier.');
  }
  return value;
}

export function validateRegistryName(value: string): string {
  if (
    !value
    || utf8ByteLength(value) > MAX_REGISTRY_NAME_BYTES
    || value.normalize('NFC') !== value
    || value.trim().replace(/\s+/gu, ' ') !== value
    || UNSAFE_TEXT_PATTERN.test(value)
  ) {
    throw new Error('Registry name must be canonical safe text bounded to 128 UTF-8 bytes.');
  }
  return value;
}

export function canonicalRegistryOrigin(value: string): string {
  assertBoundedAscii(value, 'Registry origin', MAX_REGISTRY_ORIGIN_BYTES);
  if (/[\s\\%]/u.test(value)) {
    throw new Error('Registry origin contains unsupported characters.');
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Registry origin must be a valid absolute URL.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Registry origin must use http or https.');
  }
  if (
    parsed.username
    || parsed.password
    || parsed.search
    || parsed.hash
    || parsed.pathname !== '/'
    || parsed.origin !== value
    || parsed.hostname.endsWith('.')
    || parsed.port === '0'
  ) {
    throw new Error('Registry origin must be an exact canonical origin.');
  }

  const hostname = parsed.hostname;
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    if (!/^[0-9a-f:.]+$/u.test(hostname.slice(1, -1))) {
      throw new Error('Registry origin IPv6 host is invalid.');
    }
  } else if (!/^[0-9.]+$/u.test(hostname)) {
    if (
      hostname.length > 253
      || hostname.split('.').some((label) => !DNS_LABEL_PATTERN.test(label))
    ) {
      throw new Error('Registry origin DNS host is invalid.');
    }
  }
  return value;
}

function decodeCanonicalBase64Url(value: string): Uint8Array {
  assertBoundedAscii(value, 'Registry public key', MAX_ENCODED_KEY_BYTES);
  if (!BASE64URL_PATTERN.test(value) || value.length % 4 === 1) {
    throw new Error('Registry public key must use canonical unpadded base64url.');
  }
  const padded = value.replace(/-/gu, '+').replace(/_/gu, '/') + '='.repeat((4 - value.length % 4) % 4);
  let decoded: string;
  try {
    decoded = atob(padded);
  } catch {
    throw new Error('Registry public key must use canonical unpadded base64url.');
  }
  const bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
  const canonical = btoa(String.fromCharCode(...bytes))
    .replace(/\+/gu, '-')
    .replace(/\//gu, '_')
    .replace(/=+$/u, '');
  if (canonical !== value) {
    throw new Error('Registry public key must use canonical unpadded base64url.');
  }
  return bytes;
}

export function validateRegistryPublicKeys(keys: readonly RegistryPublicKey[]): void {
  if (keys.length > MAX_REGISTRY_KEYS) {
    throw new Error('Registry discovery contains too many public keys.');
  }
  const keyIds = new Set<string>();
  for (const key of keys) {
    assertBoundedAscii(key.id, 'Registry public key id', MAX_KEY_ID_BYTES);
    if (!KEY_ID_PATTERN.test(key.id) || keyIds.has(key.id)) {
      throw new Error('Registry public key ids must be canonical and unique.');
    }
    keyIds.add(key.id);
    if (key.algorithm !== 'ed25519') {
      throw new Error('Registry public key algorithm must be ed25519.');
    }
    if (!['prototype-placeholder', 'active', 'retired'].includes(key.status)) {
      throw new Error('Registry public key status is unsupported.');
    }
    const decoded = decodeCanonicalBase64Url(key.publicKey);
    if (key.status === 'prototype-placeholder') {
      if (decoded.byteLength < 1 || decoded.byteLength > MAX_PROTOTYPE_KEY_BYTES) {
        throw new Error('Registry prototype public key must decode to 1 through 512 bytes.');
      }
    } else if (decoded.byteLength !== 32) {
      throw new Error('Active and retired Ed25519 public keys must decode to exactly 32 bytes.');
    }
  }
}

export function validateRegistryCapabilities(capabilities: readonly string[]): void {
  if (capabilities.length > MAX_REGISTRY_CAPABILITIES) {
    throw new Error('Registry discovery contains too many capabilities.');
  }
  const unique = new Set(capabilities);
  if (unique.size !== capabilities.length || capabilities.some((value) => !CAPABILITY_PATTERN.test(value))) {
    throw new Error('Registry capabilities must be canonical and unique.');
  }
}

export function buildDiscoveryDocument(
  origin: string,
  registryId: string,
  registryName: string,
): RegistryDiscoveryDocument {
  const canonicalOrigin = canonicalRegistryOrigin(origin);
  const canonicalId = validateRegistryId(registryId);
  const canonicalName = validateRegistryName(registryName);
  validateRegistryPublicKeys(REGISTRY_PUBLIC_KEYS);
  validateRegistryCapabilities(REGISTRY_CAPABILITIES);
  return {
    protocol: REGISTRY_PROTOCOL_ID,
    protocolVersion: REGISTRY_PROTOCOL_VERSION,
    id: canonicalId,
    name: canonicalName,
    origin: canonicalOrigin,
    apiBaseUrl: `${canonicalOrigin}/api/registry/v1`,
    catalogSnapshotUrl: `${canonicalOrigin}/api/registry/v1/catalog/snapshot`,
    publicKeys: REGISTRY_PUBLIC_KEYS.map((key) => ({ ...key })),
    capabilities: [...REGISTRY_CAPABILITIES],
    anonymousAccess: true,
    termsUrl: `${canonicalOrigin}/docs/registry-terms`,
    privacyUrl: `${canonicalOrigin}/docs/privacy`,
    generatedAt: new Date().toISOString(),
  };
}

export function buildReleaseDescriptor(
  origin: string,
  registryId: string,
  plugin: PluginDetail,
  version: string,
): ReleaseDescriptor | undefined {
  const release = plugin.versions.find((item) => item.version === version);
  if (!release) return undefined;

  return {
    schemaVersion: '1.0',
    registryId,
    pluginId: plugin.id,
    version: release.version,
    channel: release.channel,
    publishedAt: release.publishedAt,
    status: release.status,
    manifestUrl: `${origin}/api/registry/v1/plugins/${encodeURIComponent(plugin.id)}/versions/${encodeURIComponent(version)}/manifest`,
    manifestSha256: release.manifestSha256,
    artifact: {
      sha256: release.artifactSha256,
      sizeBytes: release.artifactSizeBytes,
      url: `${origin}/api/registry/v1/artifacts/${release.artifactSha256}`,
      mediaType: 'application/vnd.branespace.plugin+zip',
    },
    compatibility: release.compatibility,
    dependencies: plugin.dependencies,
    signatures: [
      {
        signer: registryId,
        keyId: PROTOTYPE_REGISTRY_KEY_ID,
        algorithm: 'ed25519',
        signature: 'PROTOTYPE_UNSIGNED_RELEASE_DESCRIPTOR',
        status: 'prototype-placeholder',
      },
    ],
  };
}

/** @deprecated Non-admitted future acquisition draft; no current runtime consumes this URL. */
export function normalizeLocalBranespaceUrl(value: string): string {
  const candidate = value.trim() || DEFAULT_LOCAL_BRANESPACE_URL;
  const parsed = new URL(candidate);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('The local branespace URL must use http or https.');
  }
  parsed.hash = '';
  parsed.search = '';
  parsed.pathname = parsed.pathname.replace(/\/$/, '');
  return parsed.toString().replace(/\/$/, '');
}

/**
 * @deprecated Non-admitted future acquisition draft. This function always
 * fails closed because Core does not admit remote plugin acquisition.
 */
export function buildInstallIntent(
  _origin: string,
  _localBaseUrl: string,
  _plugin: PluginDetail,
  _version = '',
): InstallIntentResponse {
  throw new Error(
    'Plugin acquisition is unavailable: branespace Core has not admitted remote registry acquisition.',
  );
}
