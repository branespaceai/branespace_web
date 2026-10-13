import type { PluginListQuery, PublisherVerification, TrustMode } from '@branespace/registry-contracts';

const TRUST_MODES: readonly string[] = ['trusted-native', 'sandbox-only', 'backend-only'];
const VERIFICATIONS: readonly string[] = ['official', 'verified', 'community', 'unverified'];
const SORTS: readonly string[] = ['featured', 'updated', 'name'];

/** URLs are the source of truth for shareable searches and browser back/forward. */
export function readCatalogQuery(search: string): PluginListQuery {
  const params = new URLSearchParams(search);
  const page = Number(params.get('page'));
  const query: PluginListQuery = {
    page: Number.isSafeInteger(page) && page > 0 ? Math.min(page, 10_000) : 1,
    pageSize: 12,
    sort: 'featured',
  };
  for (const key of ['q', 'category', 'publisher'] as const) {
    const value = params.get(key)?.trim();
    if (value) query[key] = value;
  }
  const trust = params.get('trust');
  if (trust && TRUST_MODES.includes(trust)) query.trust = trust as TrustMode;
  const verification = params.get('verification');
  if (verification && VERIFICATIONS.includes(verification)) query.verification = verification as PublisherVerification;
  const sort = params.get('sort');
  if (sort && SORTS.includes(sort)) query.sort = sort as PluginListQuery['sort'];
  const featured = params.get('featured');
  if (featured === 'true' || featured === 'false') query.featured = featured === 'true';
  return query;
}

export function catalogSearch(query: PluginListQuery): string {
  const params = new URLSearchParams();
  for (const key of ['q', 'category', 'publisher', 'trust', 'verification'] as const) {
    const value = query[key]?.trim();
    if (value) params.set(key, value);
  }
  if (query.featured !== undefined) params.set('featured', String(query.featured));
  if (query.sort && query.sort !== 'featured') params.set('sort', query.sort);
  if (query.page && query.page > 1) params.set('page', String(query.page));
  const search = params.toString();
  return search ? `?${search}` : '';
}

export function hasCatalogFilters(query: PluginListQuery): boolean {
  return Boolean(query.q || query.category || query.publisher || query.trust
    || query.verification || query.featured !== undefined);
}
