import { For, Show, createMemo, createResource, createSignal } from 'solid-js';
import type { PaginatedResponse, PluginListQuery, PluginSummary } from '@branespace/registry-contracts';
import { registryApi } from '../api/client';
import { PluginCard } from '../components/PluginCard';
import { SearchToolbar } from '../components/SearchToolbar';
import { usePageMeta } from '../lib/meta';

export function PluginsPage() {
  const [query, setQuery] = createSignal<PluginListQuery>({ page: 1, pageSize: 12, sort: 'featured' });
  const queryKey = createMemo(() => JSON.stringify(query()));
  const [categories, { refetch: refetchCategories }] = createResource(() => registryApi.listCategories());
  const [plugins, { refetch }] = createResource(queryKey, () => registryApi.listPlugins(query()));

  usePageMeta(() => ({
    title: 'Plugins — branespace',
    description: 'Browse the branespace plugin registry.',
  }));

  return (
    <section class="registry-page page-width">
      <div class="registry-hero">
        <p class="eyebrow">Branespace plugin registry</p>
        <h1>Extend the operating space.</h1>
        <p>Standard plugins plus registry-claimed verified, community and unverified publisher metadata. You may also configure private or LAN registries in your local kernel.</p>
      </div>

      <SearchToolbar query={query()} categories={categories.error ? [] : categories() ?? []} onChange={setQuery} />

      <Show when={plugins.error}>
        <div class="empty-state" role="alert">
          <h2>The plugin catalog could not be loaded</h2>
          <p>The Registry is currently unavailable. Try again to check its current listings.</p>
          <button type="button" class="secondary-button" onClick={() => { refetchCategories(); refetch(); }}>Try again</button>
        </div>
      </Show>
      <Show when={plugins.error ? undefined : plugins()} fallback={plugins.error ? null : <div class="loading-panel">Searching the registry…</div>}>
        {(result: () => PaginatedResponse<PluginSummary>) => (
          <>
            <div class="result-summary"><strong>{result().total}</strong> plugins <span>· public browsing requires no account</span></div>
            <div class="plugin-grid"><For each={result().items}>{(plugin) => <PluginCard plugin={plugin} />}</For></div>
            <Show when={result().items.length === 0}><div class="empty-state"><h2>No matching plugins</h2><p>Try a broader search or remove one of the filters.</p></div></Show>
            <Show when={result().totalPages > 1}>
              <nav class="pagination" aria-label="Registry pages">
                <button type="button" disabled={result().page <= 1} onClick={() => setQuery((current) => ({ ...current, page: Math.max(1, (current.page ?? 1) - 1) }))}>Previous</button>
                <span>Page {result().page} of {result().totalPages}</span>
                <button type="button" disabled={result().page >= result().totalPages} onClick={() => setQuery((current) => ({ ...current, page: Math.min(result().totalPages, (current.page ?? 1) + 1) }))}>Next</button>
              </nav>
            </Show>
          </>
        )}
      </Show>
    </section>
  );
}
