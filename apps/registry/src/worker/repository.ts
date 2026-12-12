import {
  CATALOG_REVISION,
  hasPublishedCurrentRelease,
  projectPublicPluginDetail,
  projectPublicPluginDetails,
  projectPublicPluginSummary,
  projectPublicPublisherSummary,
  SEED_CATEGORIES,
  SEED_PLUGINS,
  SEED_PUBLISHERS,
} from '@branespace/registry-contracts';
import type {
  CategorySummary,
  CatalogSnapshot,
  PaginatedResponse,
  PluginContributionSummary,
  PluginDependency,
  PluginDetail,
  PluginListQuery,
  PluginPermission,
  PluginSummary,
  PluginVersionSummary,
  PublisherSummary,
} from '@branespace/registry-contracts';
import type { D1DatabaseLike } from './env';
import { resolveLegacyPluginSlug } from './catalog-slugs';
import { pluginScreenshots } from '../lib/plugin-screenshots';

type RegistryDataSource = 'd1' | 'static';

type RepositoryHealthStatus = 'healthy' | 'binding_absent' | 'schema_missing' | 'query_error' | 'development_only';

export interface RepositoryHealth {
  mode: RegistryDataSource;
  status: RepositoryHealthStatus;
  d1Bound: boolean;
  d1SchemaInitialized: boolean | null;
  d1Tables: readonly string[];
  queryError?: string;
  queryHint?: string;
}

const REQUIRED_TABLES = [
  'registry_metadata',
  'publishers',
  'plugins',
  'plugin_versions',
  'categories',
  'plugin_categories',
  'plugin_permissions',
  'plugin_contributions',
  'plugin_dependencies',
];

export class RegistryRepositoryError extends Error {
  public readonly hint?: string;

  constructor(
    public readonly code:
      | 'registry_binding_missing'
      | 'registry_database_not_initialized'
      | 'registry_database_query_failed'
      | 'registry_development_catalog_forbidden',
    message: string,
    hint?: string,
  ) {
    super(message);
    this.hint = hint;
    this.name = 'RegistryRepositoryError';
  }
}

interface PluginRow {
  id: string;
  slug: string;
  display_name: string;
  summary: string;
  description: string;
  publisher_id: string;
  publisher_slug: string;
  publisher_display_name: string;
  publisher_description: string;
  publisher_verification: PublisherSummary['verification'];
  publisher_website_url: string | null;
  publisher_source_profile_url: string | null;
  current_version: string;
  release_channel: PluginDetail['releaseChannel'];
  trust_mode: PluginDetail['trustMode'];
  verification: PluginDetail['verification'];
  tags_json: string;
  icon_url: string;
  license_spdx: string;
  source_repository_url: string | null;
  documentation_url: string | null;
  compatibility_json: string;
  screenshots_json: string;
  updated_at: string;
  catalog_featured: number;
  official: number;
}

// Editorial order is independent of the current release and its publication date.
const FEATURED_IDS = JSON.stringify([
  'ai.branespace.shumbark',
  'ai.branespace.provider.openai',
  'ai.branespace.channel.whatsapp',
  'ai.branespace.cutroom',
  'ai.branespace.skill.gmail',
  'ai.branespace.provider.gemini',
  'ai.branespace.memory.local_vector',
  'ai.branespace.skill.github',
  'ai.branespace.channel.telegram',
  'ai.branespace.crm.simple',
  'ai.branespace.skill.google_drive',
  'ai.branespace.provider.anthropic',
]);

// Apply curation before filtering and pagination. Keep explicit database picks
// alongside the official lineup, including those in local development catalogs.
const PUBLISHED_PLUGINS = `
  SELECT p.*,
    pub.slug AS publisher_slug,
    pub.display_name AS publisher_display_name,
    pub.description AS publisher_description,
    pub.verification_status AS publisher_verification,
    pub.website_url AS publisher_website_url,
    pub.source_profile_url AS publisher_source_profile_url,
    (p.featured OR pick.key IS NOT NULL) AS catalog_featured,
    pick.key AS featured_position
  FROM plugins p
  JOIN publishers pub ON pub.id = p.publisher_id
  JOIN plugin_versions current_release
    ON current_release.plugin_id = p.id
    AND current_release.version = p.current_version
    AND current_release.channel = p.release_channel
    AND current_release.status = 'published'
  LEFT JOIN json_each(?) pick
    ON p.publisher_id = 'ai.branespace' AND p.official = 1 AND pick.value = p.id
  WHERE p.status = 'published'
`;

interface CategoryRow {
  id: string;
  name: string;
  description: string;
  plugin_count: number;
}

interface PermissionRow {
  permission_id: string;
  title: string;
  description: string;
  risk: PluginPermission['risk'];
}

interface ContributionRow {
  kind: string;
  contribution_count: number;
  label: string;
}

interface DependencyRow {
  dependency_plugin_id: string;
  version_range: string;
  optional: number;
}

interface VersionRow {
  version: string;
  channel: PluginVersionSummary['channel'];
  published_at: string;
  changelog: string;
  artifact_sha256: string;
  artifact_size_bytes: number;
  manifest_sha256: string;
  signature_status: PluginVersionSummary['signatureStatus'];
  compatibility_json: string;
  status: PluginVersionSummary['status'];
}

interface PublisherRow {
  id: string;
  slug: string;
  display_name: string;
  description: string;
  verification_status: PublisherSummary['verification'];
  website_url: string | null;
  source_profile_url: string | null;
}

interface CountRow {
  count: number;
}

interface TableNameRow {
  name: string;
}

interface ManifestRow {
  plugin_id: string;
  version: string;
  manifest_json: string;
  manifest_sha256: string;
}

export interface PublishedManifest {
  pluginId: string;
  version: string;
  content: string;
  sha256: string;
}

interface ArtifactRow {
  artifact_r2_key: string;
  artifact_size_bytes: number;
}

export interface PublishedArtifact {
  key: string;
  sizeBytes: number;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return JSON.stringify(error);
}

function isMissingTableError(error: unknown): boolean {
  const message = errorMessage(error).toLowerCase();
  return message.includes('no such table');
}

function normalizeQueryError(error: unknown): string {
  return errorMessage(error);
}

function publisherFromRow(row: PluginRow | PublisherRow): PublisherSummary {
  if ('publisher_id' in row) {
    return projectPublicPublisherSummary({
      id: row.publisher_id,
      slug: row.publisher_slug,
      displayName: row.publisher_display_name,
      description: row.publisher_description,
      verification: row.publisher_verification,
      ...(row.publisher_website_url ? { websiteUrl: row.publisher_website_url } : {}),
      ...(row.publisher_source_profile_url ? { sourceProfileUrl: row.publisher_source_profile_url } : {}),
    });
  }

  return projectPublicPublisherSummary({
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    description: row.description,
    verification: row.verification_status,
    ...(row.website_url ? { websiteUrl: row.website_url } : {}),
    ...(row.source_profile_url ? { sourceProfileUrl: row.source_profile_url } : {}),
  });
}

function summaryFromRow(row: PluginRow, categories: readonly string[]): PluginSummary {
  return projectPublicPluginSummary({
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    summary: row.summary,
    publisher: publisherFromRow(row),
    currentVersion: row.current_version,
    releaseChannel: row.release_channel,
    trustMode: row.trust_mode,
    verification: row.verification,
    categories,
    tags: parseJson<string[]>(row.tags_json, []),
    iconUrl: row.icon_url,
    licenseSpdx: row.license_spdx,
    ...(row.source_repository_url ? { sourceRepositoryUrl: row.source_repository_url } : {}),
    ...(row.documentation_url ? { documentationUrl: row.documentation_url } : {}),
    compatibility: parseJson(row.compatibility_json, {
      kernel: '*',
      platforms: [],
    }),
    updatedAt: row.updated_at,
    featured: row.catalog_featured === 1,
    official: row.official === 1,
  });
}

function manifestJsonFromStaticPlugin(plugin: PluginDetail, version: string): string | undefined {
  const release = plugin.versions.find(
    (item) => item.version === version && item.status === 'published',
  );
  if (!release) return undefined;
  return JSON.stringify({
    $schema: 'https://branespace.ai/schemas/plugin-manifest.schema.json',
    manifestVersion: '1.0',
    id: plugin.id,
    name: plugin.displayName,
    version: release.version,
    publisher: plugin.publisher.id,
    license: plugin.licenseSpdx,
    trust: plugin.trustMode,
    summary: plugin.summary,
    compatibility: release.compatibility,
    permissions: plugin.permissions.map((permission) => permission.id),
    dependencies: plugin.dependencies,
  });
}

function filterSeed(query: PluginListQuery): PluginSummary[] {
  const needle = query.q?.trim().toLowerCase();
  const filtered = projectPublicPluginDetails(SEED_PLUGINS).filter((plugin) => {
    if (needle) {
      const haystack = [
        plugin.id,
        plugin.displayName,
        plugin.summary,
        plugin.description,
        plugin.publisher.displayName,
        ...plugin.tags,
        ...plugin.categories,
      ].join(' ').toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    if (query.category && !(plugin.categories as readonly string[]).includes(query.category)) return false;
    if (query.publisher && !([plugin.publisher.id, plugin.publisher.slug] as readonly string[]).includes(query.publisher)) return false;
    if (query.trust && plugin.trustMode !== query.trust) return false;
    if (query.verification && plugin.verification !== query.verification) return false;
    if (query.featured !== undefined && plugin.featured !== query.featured) return false;
    return true;
  });

  return [...filtered].sort((left, right) => {
    switch (query.sort) {
      case 'name':
        return left.displayName.localeCompare(right.displayName);
      case 'updated':
        return right.updatedAt.localeCompare(left.updatedAt);
      case 'featured':
      default:
        return Number(right.featured) - Number(left.featured) || right.updatedAt.localeCompare(left.updatedAt);
    }
  }).map(projectPublicPluginSummary);
}

function toStaticCatalogSnapshot(registryId: string): CatalogSnapshot {
  const publisherMap = new Map(SEED_PUBLISHERS.map((publisher) => [publisher.id, publisher]));
  const plugins = projectPublicPluginDetails(SEED_PLUGINS);
  return {
    registryId,
    protocolVersion: '1.0',
    revision: CATALOG_REVISION,
    generatedAt: new Date().toISOString(),
    plugins,
    categories: SEED_CATEGORIES.map(clone),
    publishers: [...publisherMap.values()],
  };
}

function canonicalSnapshotValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalSnapshotValue);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
      .map(([key, entry]) => [key, canonicalSnapshotValue(entry)]));
  }
  return value;
}

export class RegistryRepository {
  readonly #db?: D1DatabaseLike;
  readonly #mode: RegistryDataSource;
  readonly #allowDevelopmentCatalog: boolean;

  constructor(db?: D1DatabaseLike, mode: RegistryDataSource = 'd1', allowDevelopmentCatalog = false) {
    this.#db = db;
    this.#mode = mode;
    this.#allowDevelopmentCatalog = allowDevelopmentCatalog;
  }

  async health(): Promise<RepositoryHealth> {
    if (this.#mode === 'static') {
      return {
        mode: 'static',
        status: 'healthy',
        d1Bound: false,
        d1SchemaInitialized: null,
        d1Tables: [],
      };
    }

    if (!this.#db) {
      return {
        mode: 'd1',
        status: 'binding_absent',
        d1Bound: false,
        d1SchemaInitialized: null,
        d1Tables: [],
      };
    }

    try {
      const tables = await this.#existingCoreTables();
      const development = tables.has('registry_metadata') ? await this.#db.prepare(
        "SELECT value FROM registry_metadata WHERE key = 'catalog_mode'",
      ).first<{ value: string }>() : null;
      if (development?.value === 'local-development-v1' && !this.#allowDevelopmentCatalog) {
        return { mode: 'd1', status: 'development_only', d1Bound: true,
          d1SchemaInitialized: true, d1Tables: [...tables] };
      }
      const hasRequired = REQUIRED_TABLES.every((name) => tables.has(name));
      const hasMigrationTable = [...tables].some((name) => name.toLowerCase().includes('migration'));
      return {
        mode: 'd1',
        status: hasRequired && hasMigrationTable ? 'healthy' : 'schema_missing',
        d1Bound: true,
        d1SchemaInitialized: hasRequired && hasMigrationTable,
        d1Tables: [...tables],
        ...(hasRequired && hasMigrationTable ? {} : { queryHint: 'Run npm run db:prepare:local from the monorepo root for local workflows.' }),
      };
    } catch (error) {
      return {
        mode: 'd1',
        status: 'query_error',
        d1Bound: true,
        d1SchemaInitialized: null,
        d1Tables: [],
        queryError: normalizeQueryError(error),
      };
    }
  }

  async listPlugins(query: PluginListQuery): Promise<PaginatedResponse<PluginSummary>> {
    if (this.#mode === 'static') {
      const page = Math.max(1, query.page ?? 1);
      const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 12));
      const all = filterSeed(query);
      const offset = (page - 1) * pageSize;
      return {
        items: all.slice(offset, offset + pageSize),
        page,
        pageSize,
        total: all.length,
        totalPages: Math.max(1, Math.ceil(all.length / pageSize)),
      };
    }

    try {
      await this.#ensureD1Ready();
      return await this.#listPluginsFromD1(query, Math.max(1, query.page ?? 1), Math.min(50, Math.max(1, query.pageSize ?? 12)));
    } catch (error) {
      if (error instanceof RegistryRepositoryError) throw error;
      throw this.#classifyError(error);
    }
  }

  async getPlugin(idOrSlug: string): Promise<PluginDetail | undefined> {
    if (this.#mode === 'static') {
      const plugin = SEED_PLUGINS.find((item) => item.id === idOrSlug || item.slug === idOrSlug);
      return plugin && hasPublishedCurrentRelease(plugin)
        ? projectPublicPluginDetail(plugin)
        : undefined;
    }

    try {
      await this.#ensureD1Ready();
      idOrSlug = await resolveLegacyPluginSlug(this.#db!, idOrSlug);
      const row = await this.#db!.prepare(`
        SELECT * FROM (${PUBLISHED_PLUGINS}) p
        WHERE p.id = ? OR p.slug = ?
        LIMIT 1
      `).bind(FEATURED_IDS, idOrSlug, idOrSlug).first<PluginRow>();
      if (!row) return undefined;
      return await this.#hydrateDetail(row);
    } catch (error) {
      if (error instanceof RegistryRepositoryError) throw error;
      throw this.#classifyError(error);
    }
  }

  async listCategories(): Promise<readonly CategorySummary[]> {
    if (this.#mode === 'static') return clone(SEED_CATEGORIES);

    try {
      await this.#ensureD1Ready();
      const result = await this.#db!.prepare(`
        SELECT c.id, c.name, c.description, COUNT(p.id) AS plugin_count
        FROM categories c
        LEFT JOIN plugin_categories pc ON pc.category_id = c.id
        LEFT JOIN plugins p ON p.id = pc.plugin_id
          AND p.status = 'published'
          AND EXISTS (
            SELECT 1
            FROM plugin_versions current_release
            WHERE current_release.plugin_id = p.id
              AND current_release.version = p.current_version
              AND current_release.channel = p.release_channel
              AND current_release.status = 'published'
          )
        GROUP BY c.id, c.name, c.description
        ORDER BY c.name
      `).all<CategoryRow>();
      return result.results.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        pluginCount: Number(row.plugin_count),
      }));
    } catch (error) {
      if (error instanceof RegistryRepositoryError) throw error;
      throw this.#classifyError(error);
    }
  }

  async getPublisher(idOrSlug: string): Promise<PublisherSummary | undefined> {
    if (this.#mode === 'static') {
      const publisher = SEED_PUBLISHERS.find((item) => item.id === idOrSlug || item.slug === idOrSlug);
      return publisher ? clone(publisher) : undefined;
    }

    try {
      await this.#ensureD1Ready();
      const row = await this.#db!.prepare(`
        SELECT * FROM publishers WHERE id = ? OR slug = ? LIMIT 1
      `).bind(idOrSlug, idOrSlug).first<PublisherRow>();
      return row ? publisherFromRow(row) : undefined;
    } catch (error) {
      if (error instanceof RegistryRepositoryError) throw error;
      throw this.#classifyError(error);
    }
  }

  async listPublisherPlugins(idOrSlug: string): Promise<readonly PluginSummary[]> {
    const publisher = await this.getPublisher(idOrSlug);
    if (!publisher) return [];
    const result = await this.listPlugins({ publisher: publisher.id, pageSize: 50, sort: 'name' });
    return result.items;
  }

  async getCatalogSnapshot(registryId: string): Promise<CatalogSnapshot> {
    if (this.#mode === 'static') return toStaticCatalogSnapshot(registryId);
    await this.#ensureD1Ready();
    const categories = await this.listCategories();
    const summaries: PluginSummary[] = [];
    let page = 1;

    while (true) {
      const result = await this.listPlugins({
        page,
        pageSize: 50,
        sort: 'name',
      });
      summaries.push(...result.items);

      if (page >= result.totalPages) break;
      page += 1;
    }

    const plugins = await Promise.all(
      summaries.map((plugin) => this.getPlugin(plugin.id)),
    );
    const resolved = plugins.filter(
      (plugin): plugin is PluginDetail => plugin !== undefined,
    );
    const publisherMap = new Map(
      resolved.map((plugin) => [plugin.publisher.id, plugin.publisher]),
    );

    const content = {
      registryId,
      protocolVersion: '1.0',
      plugins: resolved,
      categories,
      publishers: [...publisherMap.values()],
    };
    // Imports are additive. The last imported bundle cannot identify the full
    // current catalog, including independently imported entries and owner prose.
    const bytes = new TextEncoder().encode(JSON.stringify(canonicalSnapshotValue(content)));
    const revision = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
    return { ...content, revision, generatedAt: new Date().toISOString() };
  }

  async findPublishedArtifact(sha256: string): Promise<PublishedArtifact | undefined> {
    if (this.#mode === 'static') {
      for (const plugin of SEED_PLUGINS) {
        if (!hasPublishedCurrentRelease(plugin)) continue;
        const release = plugin.versions.find(
          (version) => version.status === 'published' && version.artifactSha256 === sha256,
        );
        if (release) {
          return {
            key: `packages/${sha256}.bspkg`,
            sizeBytes: release.artifactSizeBytes,
          };
        }
      }
      return undefined;
    }

    try {
      await this.#ensureD1Ready();
      const row = await this.#db!.prepare(`
        SELECT pv.artifact_r2_key, pv.artifact_size_bytes
        FROM plugin_versions pv
        JOIN plugins p ON p.id = pv.plugin_id
        JOIN plugin_versions current_release
          ON current_release.plugin_id = p.id
          AND current_release.version = p.current_version
          AND current_release.channel = p.release_channel
          AND current_release.status = 'published'
        WHERE pv.artifact_sha256 = ?
          AND pv.status = 'published'
          AND p.status = 'published'
        LIMIT 1
      `).bind(sha256).first<ArtifactRow>();
      return row
        ? { key: row.artifact_r2_key, sizeBytes: Number(row.artifact_size_bytes) }
        : undefined;
    } catch (error) {
      if (error instanceof RegistryRepositoryError) throw error;
      throw this.#classifyError(error);
    }
  }

  async getPublishedManifest(idOrSlug: string, version: string): Promise<PublishedManifest | undefined> {
    if (this.#mode === 'static') {
      const plugin = SEED_PLUGINS.find(
        (item) => (item.id === idOrSlug || item.slug === idOrSlug) && hasPublishedCurrentRelease(item),
      );
      if (!plugin) return undefined;
      const content = manifestJsonFromStaticPlugin(plugin, version);
      const release = plugin.versions.find(
        (item) => item.version === version && item.status === 'published',
      );
      return content && release
        ? {
            pluginId: plugin.id,
            version: release.version,
            content,
            sha256: release.manifestSha256,
          }
        : undefined;
    }

    try {
      await this.#ensureD1Ready();
      idOrSlug = await resolveLegacyPluginSlug(this.#db!, idOrSlug);
      const row = await this.#db!.prepare(`
        SELECT
          p.id AS plugin_id,
          release.version,
          release.manifest_json,
          release.manifest_sha256
        FROM plugin_versions release
        JOIN plugins p ON p.id = release.plugin_id
        JOIN plugin_versions current_release
          ON current_release.plugin_id = p.id
          AND current_release.version = p.current_version
          AND current_release.channel = p.release_channel
          AND current_release.status = 'published'
        WHERE (p.id = ? OR p.slug = ?)
          AND p.status = 'published'
          AND release.version = ?
          AND release.status = 'published'
        LIMIT 1
      `).bind(idOrSlug, idOrSlug, version).first<ManifestRow>();
      return row
        ? {
            pluginId: row.plugin_id,
            version: row.version,
            content: row.manifest_json,
            sha256: row.manifest_sha256,
          }
        : undefined;
    } catch (error) {
      if (error instanceof RegistryRepositoryError) throw error;
      throw this.#classifyError(error);
    }
  }

  async #ensureD1Ready(): Promise<void> {
    const health = await this.health();
    if (health.status === 'development_only') {
      throw new RegistryRepositoryError('registry_development_catalog_forbidden',
        'Non-publishable development catalogs require the local development Registry.');
    }
    if (health.status === 'binding_absent') {
      throw new RegistryRepositoryError(
        'registry_binding_missing',
        'The registry D1 database binding is not configured.',
        'Configure REGISTRY_DB in production or run with REGISTRY_DATA_SOURCE=static for a bounded catalog mode.',
      );
    }
    if (health.status === 'schema_missing') {
      throw new RegistryRepositoryError(
        'registry_database_not_initialized',
        'The local registry D1 database has not been migrated.',
        'Run npm run db:prepare:local from the monorepo root.',
      );
    }
    if (health.status === 'query_error') {
      throw new RegistryRepositoryError(
        'registry_database_query_failed',
        'Registry DB health check failed.',
        health.queryError,
      );
    }
  }

  #classifyError(error: unknown): RegistryRepositoryError {
    if (isMissingTableError(error)) {
      return new RegistryRepositoryError(
        'registry_database_not_initialized',
        'The local registry D1 database has not been migrated.',
        'Run npm run db:prepare:local from the monorepo root.',
      );
    }
    return new RegistryRepositoryError(
      'registry_database_query_failed',
      'The registry database query failed.',
      normalizeQueryError(error),
    );
  }

  async #existingCoreTables(): Promise<Set<string>> {
    if (!this.#db) return new Set();
    const result = await this.#db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table' AND (
        name IN (
          'registry_metadata',
          'publishers',
          'plugins',
          'plugin_versions',
          'categories',
          'plugin_categories',
          'plugin_permissions',
          'plugin_contributions',
          'plugin_dependencies'
        )
        OR lower(name) LIKE '%migration%'
      )
    `).all<TableNameRow>();
    return new Set(result.results.map((row) => row.name));
  }

  async #listPluginsFromD1(
    query: PluginListQuery,
    page: number,
    pageSize: number,
  ): Promise<PaginatedResponse<PluginSummary>> {
    if (!this.#db) throw new RegistryRepositoryError('registry_binding_missing', 'The registry D1 database binding is not configured.');

    const clauses: string[] = [];
    const values: (string | number)[] = [FEATURED_IDS];

    if (query.q?.trim()) {
      clauses.push('p.search_text LIKE ?');
      values.push(`%${query.q.trim().toLowerCase()}%`);
    }
    if (query.category) {
      clauses.push(`
        EXISTS (
          SELECT 1
          FROM plugin_categories pc
          JOIN categories c ON c.id = pc.category_id
          WHERE pc.plugin_id = p.id AND (c.id = ? OR c.name = ?)
        )
      `);
      values.push(query.category, query.category);
    }
    if (query.publisher) {
      clauses.push('(p.publisher_id = ? OR p.publisher_slug = ?)');
      values.push(query.publisher, query.publisher);
    }
    if (query.trust) {
      clauses.push('p.trust_mode = ?');
      values.push(query.trust);
    }
    if (query.verification) {
      clauses.push('p.verification = ?');
      values.push(query.verification);
    }
    if (query.featured !== undefined) {
      clauses.push('p.catalog_featured = ?');
      values.push(query.featured ? 1 : 0);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const source = `FROM (${PUBLISHED_PLUGINS}) p ${where}`;
    const countRow = await this.#db.prepare(`
      SELECT COUNT(*) AS count ${source}
    `).bind(...values).first<CountRow>();
    const total = Number(countRow?.count ?? 0);

    const orderBy = query.sort === 'name'
      ? 'p.display_name COLLATE NOCASE ASC'
      : query.sort === 'updated'
        ? 'p.updated_at DESC'
        : 'p.catalog_featured DESC, p.featured_position ASC NULLS LAST, p.updated_at DESC, p.id';
    const offset = (page - 1) * pageSize;
    const result = await this.#db.prepare(`
      SELECT * ${source}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `).bind(...values, pageSize, offset).all<PluginRow>();

    const items = await Promise.all(result.results.map(async (row) => {
      const categories = await this.#categoriesFor(row.id);
      return summaryFromRow(row, categories);
    }));

    return {
      items,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async #hydrateDetail(row: PluginRow): Promise<PluginDetail> {
    if (!this.#db) throw new RegistryRepositoryError('registry_binding_missing', 'The registry D1 database binding is not configured.');
    const [categories, permissionResult, contributionResult, dependencyResult, versionResult] = await Promise.all([
      this.#categoriesFor(row.id),
      this.#db.prepare(`SELECT permission_id, title, description, risk FROM plugin_permissions WHERE plugin_id = ? ORDER BY permission_id`).bind(row.id).all<PermissionRow>(),
      this.#db.prepare(`SELECT kind, contribution_count, label FROM plugin_contributions WHERE plugin_id = ? ORDER BY kind`).bind(row.id).all<ContributionRow>(),
      this.#db.prepare(`SELECT dependency_plugin_id, version_range, optional FROM plugin_dependencies WHERE plugin_id = ? ORDER BY dependency_plugin_id`).bind(row.id).all<DependencyRow>(),
      this.#db.prepare(`
        SELECT *
        FROM plugin_versions
        WHERE plugin_id = ? AND status = 'published'
        ORDER BY published_at DESC
      `).bind(row.id).all<VersionRow>(),
    ]);

    const screenshots = parseJson<string[]>(row.screenshots_json, []);
    if (!screenshots.length && row.official === 1 && row.publisher_id === 'ai.branespace') {
      for (const image of pluginScreenshots) {
        if (image.pluginId === row.id) screenshots.push(image.src);
      }
    }

    return projectPublicPluginDetail({
      ...summaryFromRow(row, categories),
      description: row.description,
      screenshots,
      contributions: contributionResult.results.map<PluginContributionSummary>((item) => ({
        kind: item.kind,
        count: Number(item.contribution_count),
        label: item.label,
      })),
      permissions: permissionResult.results.map<PluginPermission>((item) => ({
        id: item.permission_id,
        title: item.title,
        description: item.description,
        risk: item.risk,
      })),
      dependencies: dependencyResult.results.map<PluginDependency>((item) => ({
        pluginId: item.dependency_plugin_id,
        versionRange: item.version_range,
        optional: item.optional === 1,
      })),
      versions: versionResult.results.map<PluginVersionSummary>((item) => ({
        version: item.version,
        channel: item.channel,
        publishedAt: item.published_at,
        changelog: item.changelog,
        artifactSha256: item.artifact_sha256,
        artifactSizeBytes: Number(item.artifact_size_bytes),
        manifestSha256: item.manifest_sha256,
        signatureStatus: item.signature_status,
        compatibility: parseJson(item.compatibility_json, {
          kernel: '*',
          platforms: [],
        }),
        status: item.status,
      })),
    });
  }

  async #categoriesFor(pluginId: string): Promise<string[]> {
    if (!this.#db) throw new RegistryRepositoryError('registry_binding_missing', 'The registry D1 database binding is not configured.');
    const result = await this.#db.prepare(`
      SELECT c.name FROM categories c
      JOIN plugin_categories pc ON pc.category_id = c.id
      WHERE pc.plugin_id = ?
      ORDER BY c.name
    `).bind(pluginId).all<{ name: string }>();
    return result.results.map((item) => item.name);
  }
}
