import { For, Show } from 'solid-js';
import type { CategorySummary, PluginListQuery, TrustMode } from '@branespace/registry-contracts';

interface SearchToolbarProps {
  query: PluginListQuery;
  categories: readonly CategorySummary[];
  onChange: (query: PluginListQuery) => void;
}

export function SearchToolbar(props: SearchToolbarProps) {
  const patch = (value: Partial<PluginListQuery>) => props.onChange({ ...props.query, ...value, page: 1 });
  const view = () => props.query.featured === true ? 'featured'
    : props.query.verification === 'official' ? 'official'
      : props.query.sort === 'updated' ? 'updated' : 'all';
  const views = [
    { id: 'all', label: 'All plugins' },
    { id: 'featured', label: 'Featured' },
    { id: 'official', label: 'Official' },
    { id: 'updated', label: 'Recently updated' },
  ] as const;

  return (
    <div class="search-toolbar">
      <div class="catalog-views" role="group" aria-label="Browse plugins">
        <For each={views}>{(item) => (
          <button type="button" aria-pressed={view() === item.id}
            onClick={() => patch({ featured: item.id === 'featured' ? true : undefined,
              verification: item.id === 'official' ? 'official' : undefined,
              sort: item.id === 'updated' ? 'updated' : 'featured' })}>{item.label}</button>
        )}</For>
      </div>
      <div class="catalog-selects">
        <label><span class="sr-only">Category</span>
          <select onChange={(event) => patch({ category: event.currentTarget.value || undefined })}>
            <option value="" selected={!props.query.category}>All categories</option>
            <Show when={props.query.category && !props.categories.some((item) => item.name === props.query.category)}>
              <option value={props.query.category} selected>{props.query.category}</option>
            </Show>
            <For each={props.categories}>{(category) => <option value={category.name} selected={props.query.category === category.name}>{category.name}</option>}</For>
          </select>
        </label>
        <details class="advanced-filters">
          <summary>Filters{props.query.trust || props.query.publisher || (props.query.verification && props.query.verification !== 'official') || props.query.featured === false ? ' •' : ''}</summary>
          <div class="filter-popover">
            <label>Sort by<select value={props.query.sort ?? 'featured'} onChange={(event) => patch({ sort: event.currentTarget.value as PluginListQuery['sort'] })}>
              <option value="featured">Featured first</option><option value="updated">Recently updated</option><option value="name">Name A–Z</option>
            </select></label>
            <label>Execution mode<select value={props.query.trust ?? ''} onChange={(event) => patch({ trust: (event.currentTarget.value || undefined) as TrustMode | undefined })}>
              <option value="">All modes</option><option value="trusted-native">Native</option><option value="sandbox-only">Sandbox</option><option value="backend-only">Backend only</option>
            </select></label>
            <p>Execution modes and official labels are Registry claims. Your local policy decides what may run.</p>
          </div>
        </details>
      </div>
    </div>
  );
}
