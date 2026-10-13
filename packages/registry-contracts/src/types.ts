export type TrustMode = 'trusted-native' | 'sandbox-only' | 'backend-only';
export type PublisherVerification = 'official' | 'verified' | 'community' | 'unverified';
export type ReleaseChannel = 'stable' | 'beta' | 'alpha';
export type PluginStatus = 'published' | 'yanked' | 'quarantined' | 'deprecated';

export interface PublisherSummary {
  id: string;
  slug: string;
  displayName: string;
  description: string;
  verification: PublisherVerification;
  websiteUrl?: string;
  sourceProfileUrl?: string;
}

export interface CompatibilityDescriptor {
  kernel: string;
  frontendSdk?: string;
  backendSdk?: string;
  platforms: readonly string[];
}

export interface PluginContributionSummary {
  kind: string;
  count: number;
  label: string;
}

export interface PluginPermission {
  id: string;
  title: string;
  description: string;
  risk: 'low' | 'medium' | 'high';
}

export interface PluginDependency {
  pluginId: string;
  versionRange: string;
  optional: boolean;
}

export interface PluginVersionSummary {
  version: string;
  channel: ReleaseChannel;
  publishedAt: string;
  changelog: string;
  artifactSha256: string;
  artifactSizeBytes: number;
  manifestSha256: string;
  signatureStatus: 'prototype-unsigned' | 'registry-signed' | 'publisher-and-registry-signed';
  compatibility: CompatibilityDescriptor;
  status: PluginStatus;
}

export interface PluginSummary {
  id: string;
  slug: string;
  displayName: string;
  summary: string;
  publisher: PublisherSummary;
  currentVersion: string;
  releaseChannel: ReleaseChannel;
  trustMode: TrustMode;
  verification: PublisherVerification;
  categories: readonly string[];
  tags: readonly string[];
  iconUrl: string;
  licenseSpdx: string;
  sourceRepositoryUrl?: string;
  documentationUrl?: string;
  compatibility: CompatibilityDescriptor;
  updatedAt: string;
  featured: boolean;
  official: boolean;
}

export interface PluginDetail extends PluginSummary {
  description: string;
  screenshots: readonly string[];
  contributions: readonly PluginContributionSummary[];
  permissions: readonly PluginPermission[];
  dependencies: readonly PluginDependency[];
  versions: readonly PluginVersionSummary[];
  readmeUrl?: string;
}

export interface CategorySummary {
  id: string;
  name: string;
  description: string;
  pluginCount: number;
}

export interface RegistryDiscoveryDocument {
  protocol: 'ai.branespace.registry';
  protocolVersion: '1.0';
  id: string;
  name: string;
  origin: string;
  apiBaseUrl: string;
  catalogSnapshotUrl: string;
  publicKeys: readonly RegistryPublicKey[];
  capabilities: readonly string[];
  anonymousAccess: boolean;
  termsUrl: string;
  privacyUrl: string;
  generatedAt: string;
}

export interface RegistryPublicKey {
  id: string;
  algorithm: 'ed25519';
  publicKey: string;
  status: 'prototype-placeholder' | 'active' | 'retired';
}

export interface PluginListQuery {
  q?: string;
  category?: string;
  publisher?: string;
  trust?: TrustMode;
  verification?: PublisherVerification;
  featured?: boolean;
  page?: number;
  pageSize?: number;
  sort?: 'featured' | 'updated' | 'name';
}

export interface PaginatedResponse<T> {
  items: readonly T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CatalogSnapshot {
  registryId: string;
  protocolVersion: string;
  revision: string;
  generatedAt: string;
  plugins: readonly PluginDetail[];
  categories: readonly CategorySummary[];
  publishers: readonly PublisherSummary[];
}

export interface ReleaseDescriptor {
  schemaVersion: '1.0';
  registryId: string;
  pluginId: string;
  version: string;
  channel: ReleaseChannel;
  publishedAt: string;
  status: PluginStatus;
  manifestUrl: string;
  manifestSha256: string;
  artifact: {
    sha256: string;
    sizeBytes: number;
    url: string;
    mediaType: 'application/vnd.branespace.plugin+zip';
  };
  compatibility: CompatibilityDescriptor;
  dependencies: readonly PluginDependency[];
  signatures: readonly ReleaseSignature[];
}

export interface ReleaseSignature {
  signer: string;
  keyId: string;
  algorithm: 'ed25519';
  signature: string;
  status: 'prototype-placeholder' | 'valid';
}

/** @deprecated Non-admitted future acquisition draft; no current endpoint returns this shape. */
export interface InstallIntentResponse {
  pluginId: string;
  version: string;
  registryDescriptorUrl: string;
  releaseDescriptorUrl: string;
  artifactSha256: string;
  localUrl: string;
  cliCommand: string;
  requiresLocalConfirmation: true;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
