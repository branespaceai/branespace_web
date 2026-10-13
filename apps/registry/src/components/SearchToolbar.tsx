import type { CategorySummary, PluginListQuery, TrustMode } from '@branespace/registry-contracts';

interface SearchToolbarProps {
  query: PluginListQuery;
  categories: readonly CategorySummary[];
  onChange: (query: PluginListQuery) => void;
}

export function SearchToolbar(props: SearchToolbarProps) {
  const patch = (value: Partial<PluginListQuery>) => props.onChange({ ...props.query, ...value, page: 1 });

  return (
    <section class="search-toolbar" aria-label="Plugin search filters">
      <label class="search-field">
        <span class="sr-only">Search plugins</span>
        <input
          value={props.query.q ?? ''}
          type="search"
          placeholder="Search plugins, capabilities, publishers…"
          onInput={(event: InputEvent & { currentTarget: HTMLInputElement }) => patch({ q: event.currentTarget.value })}
        />
      </label>
      <label>
        <span>Category</span>
        <select value={props.query.category ?? ''} onChange={(event: Event & { currentTarget: HTMLSelectElement }) => patch({ category: event.currentTarget.value || undefined })}>
          <option value="">All categories</option>
          {props.categories.map((category) => <option value={category.name}>{category.name}</option>)}
        </select>
      </label>
      <label>
        <span>Registry trust-mode claim</span>
        <select value={props.query.trust ?? ''} onChange={(event: Event & { currentTarget: HTMLSelectElement }) => patch({ trust: (event.currentTarget.value || undefined) as TrustMode | undefined })}>
          <option value="">All registry claims</option>
          <option value="trusted-native">trusted-native</option>
          <option value="sandbox-only">sandbox-only</option>
          <option value="backend-only">backend-only</option>
        </select>
      </label>
      <label>
        <span>Sort</span>
        <select value={props.query.sort ?? 'featured'} onChange={(event: Event & { currentTarget: HTMLSelectElement }) => patch({ sort: event.currentTarget.value as PluginListQuery['sort'] })}>
          <option value="featured">Featured</option>
          <option value="updated">Recently updated</option>
          <option value="name">Name</option>
        </select>
      </label>
    </section>
  );
}
