import { A, useLocation, useNavigate } from '@solidjs/router';
import { For, Show, createMemo, createResource } from 'solid-js';
import type { PluginListQuery } from '@branespace/registry-contracts';
import { registryApi } from '../api/client';
import { PluginCard } from '../components/PluginCard';
import { RegistryIcon } from '../components/RegistryIcon';
import { SearchToolbar } from '../components/SearchToolbar';
import { SITE } from '../config/site';
import { catalogSearch, hasCatalogFilters, readCatalogQuery } from '../lib/catalog-query';
import { usePageMeta } from '../lib/meta';
import '../components/Catalog.css';

export function PluginsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const home = () => location.pathname === '/';
  const query = createMemo(() => readCatalogQuery(location.search));
  const [categories, { refetch: refetchCategories }] = createResource(() => registryApi.listCategories());
  const [plugins, { refetch }] = createResource(query, (value) => registryApi.listPlugins(value));
  const update = (value: PluginListQuery) => navigate(`${location.pathname}${catalogSearch(value)}`, { scroll: false });
  const reset = () => update({ page: 1, pageSize: 12, sort: 'featured' });
  const filtered = () => hasCatalogFilters(query());
  const retry = () => { refetchCategories(); refetch(); };

  usePageMeta(() => ({
    title: home() ? 'branespace registry - discover plugins' : 'Browse plugins - branespace registry',
    description: 'Discover plugins for models, agents, memory, tools and more. Explore publishers, capabilities and release details in the branespace Registry.',
  }));

  return (
    <div class="registry-page">
      <section class="catalog-hero" classList={{ 'catalog-hero-compact': !home() }} aria-labelledby="catalog-title">
        <div class="catalog-orbits" aria-hidden="true"><i /><i /><i /><i /></div>
        <div class="page-width catalog-hero-content">
          <p class="eyebrow">The branespace plugin registry</p>
          <h1 id="catalog-title">{home() ? <>Extend your <span>branespace.</span></> : 'Explore the catalog.'}</h1>
          <p>Discover models, agents, memory and tools for your operating space.</p>
          <form class="catalog-search" role="search" onSubmit={(event) => {
            event.preventDefault();
            update({ ...query(), q: String(new FormData(event.currentTarget).get('q') ?? '').trim() || undefined, page: 1 });
          }}>
            <RegistryIcon name="search" />
            <input type="search" name="q" aria-label="Search plugins" placeholder="Search plugins, publishers, or capabilities…" value={query().q ?? ''} />
            <button type="submit" aria-label="Search catalog"><RegistryIcon name="arrow" /></button>
          </form>
          <p class="catalog-search-hint">Explore freely. Make it yours.</p>
        </div>
      </section>

      <section class="catalog-results page-width" aria-label="Plugin catalog">
        <SearchToolbar query={query()} categories={categories.error ? [] : categories() ?? []} onChange={update} />
        <Show when={categories.error}>
          <p class="catalog-notice" role="status">Categories are unavailable. <button type="button" onClick={() => refetchCategories()}>Retry categories</button></p>
        </Show>
        <div class="catalog-summary">
          <p role="status" aria-live="polite">{plugins.loading ? 'Searching the catalog…' : plugins.error ? 'Catalog unavailable' : `${plugins()?.total ?? 0} ${(plugins()?.total ?? 0) === 1 ? 'plugin' : 'plugins'}`}
            <Show when={query().q}> matching <strong>“{query().q}”</strong></Show>
          </p>
          <Show when={filtered() || (query().page ?? 1) > 1}><button type="button" class="text-button" onClick={reset}>Clear filters</button></Show>
          <span class="catalog-column-label">Last updated</span>
        </div>
        <Show when={query().publisher || (query().verification && query().verification !== 'official') || query().featured === false}>
          <p class="catalog-notice">Additional filters: {[
            query().publisher && `publisher ${query().publisher}`,
            query().verification && query().verification !== 'official' && `Registry claim ${query().verification}`,
            query().featured === false && 'not featured',
          ].filter(Boolean).join(' · ')}</p>
        </Show>
        <div class="catalog-list" aria-busy={plugins.loading}>
          <Show when={plugins.error}>
            <div class="empty-state" role="alert"><RegistryIcon name="globe" /><h2>The catalog is temporarily unavailable.</h2><p>We couldn’t load the listings. Try again in a moment.</p><button type="button" class="secondary-button" onClick={retry}>Try again</button></div>
          </Show>
          <Show when={!plugins.error && plugins.loading}>
            <div class="catalog-skeleton" aria-hidden="true"><For each={[1, 2, 3]}>{() => <div><i /><span /><b /></div>}</For></div>
          </Show>
          <Show when={!plugins.error && !plugins.loading && plugins()}>{(result) => (
            <>
              <For each={result().items}>{(plugin) => <PluginCard plugin={plugin} />}</For>
              <Show when={result().items.length === 0}>
                <div class="empty-state">
                  <RegistryIcon name={filtered() ? 'search' : 'package'} />
                  <h2>{filtered() ? 'No plugins match this search.' : result().total > 0 ? 'No plugins on this page.' : 'A little space for what comes next.'}</h2>
                  <p>{filtered() ? 'Try another search or clear your filters to explore all plugins.' : result().total > 0 ? 'Return to the first page to see the current listings.' : 'There are no public plugin releases in this Registry yet. Explore the plugin guide while the catalog takes shape.'}</p>
                  <Show when={filtered() || result().total > 0} fallback={<a class="secondary-button" href={SITE.docsHrefFor('/plugin-architecture')}>Explore the plugin guide <RegistryIcon name="arrow" /></a>}>
                    <button type="button" class="secondary-button" onClick={reset}>View all plugins <RegistryIcon name="arrow" /></button>
                  </Show>
                </div>
              </Show>
              <Show when={result().totalPages > 1}>
                <nav class="pagination" aria-label="Registry pages">
                  <button type="button" disabled={result().page <= 1} onClick={() => update({ ...query(), page: Math.max(1, result().page - 1) })}>← Previous</button>
                  <span>Page {result().page} of {result().totalPages}</span>
                  <button type="button" disabled={result().page >= result().totalPages} onClick={() => update({ ...query(), page: result().page + 1 })}>Next →</button>
                </nav>
              </Show>
            </>
          )}</Show>
        </div>
        <p class="catalog-footnote">Every published release includes a signed package. Install through your trusted Branespace instance; activation and permissions stay under your control.</p>
      </section>

      <Show when={home()}>
        <section class="registry-build page-width" aria-labelledby="build-title">
          <div class="registry-build-copy"><span class="eyebrow">For the builders</span><h2 id="build-title">Give your ideas a place to run.</h2><p>Build a plugin that brings a new capability to branespace. Start with the SDK, then explore the path to publishing.</p><a class="primary-button" href={SITE.docsHrefFor('/sdk-today')}>Start building <RegistryIcon name="arrow" /></a></div>
          <div class="registry-build-links">
            <a href={SITE.docsHrefFor('/plugin-architecture')}><RegistryIcon name="layers" /><div><h3>Understand plugins</h3><p>Capabilities, contributions and how they fit together.</p></div><RegistryIcon name="arrow" /></a>
            <a href={SITE.docsHrefFor('/sdk-today')}><RegistryIcon name="code" /><div><h3>Build your first plugin</h3><p>Get started with the plugin SDK and local workflow.</p></div><RegistryIcon name="arrow" /></a>
            <A href="/publish"><RegistryIcon name="package" /><div><h3>Prepare to publish</h3><p>Submit a package and follow its review.</p></div><RegistryIcon name="arrow" /></A>
          </div>
        </section>
      </Show>
    </div>
  );
}
