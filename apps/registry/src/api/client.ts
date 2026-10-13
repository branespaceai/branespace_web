import {
  projectPublicPluginDetails,
  projectPublicPluginSummary,
  projectPublicPublisherSummary,
  SEED_CATEGORIES,
  SEED_PUBLISHERS,
  SEED_PLUGINS,
} from '@branespace/registry-contracts';
import type {
  CategorySummary,
  PaginatedResponse,
  PluginDetail,
  PluginListQuery,
  PluginSummary,
  PublisherSummary,
} from '@branespace/registry-contracts';

export interface PublisherResponse {
  publisher: PublisherSummary;
  plugins: readonly PluginSummary[];
}

const isStaticMode = import.meta.env.VITE_BRANESPACE_REGISTRY_DATA_SOURCE?.toLowerCase() === 'static';
const PUBLIC_SEED_PLUGINS = projectPublicPluginDetails(SEED_PLUGINS);
const PUBLIC_SEED_PUBLISHERS = SEED_PUBLISHERS.map(projectPublicPublisherSummary);

async function withStaticFallback<T>(
  operation: () => Promise<T>,
  fallback: () => T,
  context: string,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isStaticMode) {
      console.warn(`Using bundled registry catalog because the API is unavailable: ${context}`, error);
      return fallback();
    }
    throw error;
  }
}

function queryString(query: PluginListQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

class RegistryRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    signal,
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new RegistryRequestError(response.status, `Registry request failed (${response.status}): ${detail || response.statusText}`);
  }
  return response.json() as Promise<T>;
}

function seedList(query: PluginListQuery): PaginatedResponse<PluginSummary> {
  const needle = query.q?.trim().toLowerCase();
  let items = PUBLIC_SEED_PLUGINS.filter((plugin) => {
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
  items = [...items].sort((left, right) => {
    if (query.sort === 'name') return left.displayName.localeCompare(right.displayName);
    if (query.sort === 'updated') return right.updatedAt.localeCompare(left.updatedAt);
    return Number(right.featured) - Number(left.featured) || right.updatedAt.localeCompare(left.updatedAt);
  });
  const summaries = items.map(projectPublicPluginSummary);
  const page = Math.min(10_000, Math.max(1, query.page ?? 1));
  const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 12));
  const offset = (page - 1) * pageSize;
  return {
    items: summaries.slice(offset, offset + pageSize),
    page,
    pageSize,
    total: summaries.length,
    totalPages: Math.max(1, Math.ceil(summaries.length / pageSize)),
  };
}

export const registryApi = {
  async getAcquisitionStatus(): Promise<{ acquisitionAvailable: boolean; rootSha256: string | null }> {
    return fetchJson('/api/registry/v1/health');
  },
  async listPlugins(query: PluginListQuery = {}, signal?: AbortSignal): Promise<PaginatedResponse<PluginSummary>> {
    return withStaticFallback(
      async () => {
        const response = await fetchJson<PaginatedResponse<PluginSummary>>(
          `/api/registry/v1/plugins${queryString(query)}`,
          signal,
        );
        return {
          ...response,
          items: response.items.map(projectPublicPluginSummary),
        };
      },
      () => seedList(query),
      'listPlugins',
    );
  },

  async getPlugin(idOrSlug: string, signal?: AbortSignal): Promise<PluginDetail | undefined> {
    return withStaticFallback(
      async () => {
        try {
          const response = await fetchJson<PluginDetail>(
            `/api/registry/v1/plugins/${encodeURIComponent(idOrSlug)}`,
            signal,
          );
          return projectPublicPluginDetails([response])[0];
        } catch (error) {
          if (error instanceof RegistryRequestError && error.status === 404) return undefined;
          throw error;
        }
      },
      () => PUBLIC_SEED_PLUGINS.find((plugin) => plugin.id === idOrSlug || plugin.slug === idOrSlug),
      'getPlugin',
    );
  },

  async listCategories(signal?: AbortSignal): Promise<readonly CategorySummary[]> {
    return withStaticFallback(
      async () => {
        const response = await fetchJson<{ items: readonly CategorySummary[] }>('/api/registry/v1/categories', signal);
        return response.items;
      },
      () => SEED_CATEGORIES,
      'listCategories',
    );
  },

  async getPublisher(idOrSlug: string, signal?: AbortSignal): Promise<PublisherResponse | undefined> {
    return withStaticFallback(
      async () => {
        const response = await fetchJson<PublisherResponse>(
          `/api/registry/v1/publishers/${encodeURIComponent(idOrSlug)}`,
          signal,
        );
        return {
          publisher: projectPublicPublisherSummary(response.publisher),
          plugins: response.plugins.map(projectPublicPluginSummary),
        };
      },
      () => {
        const publisher = PUBLIC_SEED_PUBLISHERS.find((item) => item.id === idOrSlug || item.slug === idOrSlug);
        if (!publisher) return undefined;
        return {
          publisher,
          plugins: PUBLIC_SEED_PLUGINS
            .filter((plugin) => plugin.publisher.id === publisher.id)
            .map(projectPublicPluginSummary),
        };
      },
      'getPublisher',
    );
  },
};
