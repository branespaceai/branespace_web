import type { D1DatabaseLike } from './env';

const CANONICAL_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function pluginSlug(pluginId: string): string {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(pluginId)) {
    throw new Error('Invalid plugin identity for catalog slug.');
  }
  const slug = pluginId.toLowerCase().replace(/[._-]+/g, '-').replace(/-$/, '');
  if (!CANONICAL_SLUG.test(slug)) throw new Error('Invalid catalog slug.');
  return slug;
}

// Preserve only the old producer's exact spelling. The immutable plugin ID and
// canonical slug must agree; an ambiguous or unrelated slug is never an alias.
export async function resolveLegacyPluginSlug(db: D1DatabaseLike, value: string): Promise<string> {
  if (CANONICAL_SLUG.test(value) || !/^[a-zA-Z0-9_-]{1,128}$/.test(value)) return value;
  const rows = await db.prepare("SELECT id, slug FROM plugins WHERE replace(id, '.', '-') = ? LIMIT 2")
    .bind(value).all<{ id: string; slug: string }>();
  if (!rows.success) throw new Error('Catalog alias lookup failed.');
  const row = rows.results.length === 1 ? rows.results[0] : undefined;
  return row && pluginSlug(row.id) === row.slug ? row.id : value;
}
