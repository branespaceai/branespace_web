import { useNavigate } from '@solidjs/router';
import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from 'solid-js';
import { DOC_GROUPS } from '../content/docs';
import { markMatches, searchDocs, searchTerms } from '../lib/search';
import type { SearchKind } from '../lib/search';
import { searchOpen, setSearchOpen } from '../lib/ui';
import { Icon } from './Icon';
import type { IconName } from './Icon';

interface ResultItem {
  kind: SearchKind;
  href: string;
  title: string;
  context: string;
  snippet?: string;
  /** Group heading shown above the first item of each group when browsing without a query. */
  heading?: string;
}

const KIND_ICONS: Record<SearchKind, IconName> = { page: 'file', section: 'hash', text: 'text' };

const BROWSE_ITEMS: ResultItem[] = DOC_GROUPS.flatMap((group) => group.items.map((page, position) => ({
  kind: 'page' as const,
  href: `/${page.slug}`,
  title: page.title,
  context: page.summary,
  heading: position === 0 ? group.title : undefined,
})));

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

function Marked(props: { text: string; terms: readonly string[] }) {
  return (
    <For each={markMatches(props.text, props.terms)}>{(part) => (
      part.marked ? <mark>{part.text}</mark> : part.text
    )}</For>
  );
}

export function SearchDialog() {
  const navigate = useNavigate();
  const [query, setQuery] = createSignal('');
  const [activeIndex, setActiveIndex] = createSignal(0);
  let dialog!: HTMLDialogElement;
  let input!: HTMLInputElement;
  let list!: HTMLUListElement;

  const terms = createMemo(() => searchTerms(query()));
  const items = createMemo<ResultItem[]>(() => {
    if (!terms().length) return BROWSE_ITEMS;
    return searchDocs(query()).map(({ entry, snippet }) => ({
      kind: entry.kind,
      href: entry.href,
      title: entry.title,
      context: entry.context,
      snippet,
    }));
  });

  createEffect(on(query, () => {
    setActiveIndex(0);
    if (list) list.scrollTop = 0;
  }));

  createEffect(() => {
    if (searchOpen()) {
      if (!dialog.open) dialog.showModal();
      input.focus();
      input.select();
    } else if (dialog.open) {
      dialog.close();
    }
  });

  createEffect(() => {
    const option = list?.querySelector<HTMLElement>(`[data-index="${activeIndex()}"]`);
    option?.scrollIntoView({ block: 'nearest' });
  });

  onMount(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(!searchOpen());
      } else if (event.key === '/' && !searchOpen() && !event.metaKey && !event.ctrlKey && !isTypingTarget(event.target)) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    onCleanup(() => document.removeEventListener('keydown', onKeyDown));
  });

  const open = (item: ResultItem | undefined) => {
    if (!item) return;
    setSearchOpen(false);
    navigate(item.href);
  };

  const onInputKeyDown = (event: KeyboardEvent) => {
    const count = items().length;
    if (event.key === 'ArrowDown' && count) {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % count);
    } else if (event.key === 'ArrowUp' && count) {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + count) % count);
    } else if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      open(items()[activeIndex()]);
    }
  };

  return (
    <dialog
      ref={dialog}
      class="search-dialog"
      aria-label="Search documentation"
      onClose={() => setSearchOpen(false)}
      onClick={(event) => { if (event.target === dialog) setSearchOpen(false); }}
    >
      <div class="search-input-row">
        <Icon name="search" />
        <input
          ref={input}
          class="search-input"
          type="text"
          inputmode="search"
          enterkeyhint="go"
          placeholder="Search documentation"
          autocomplete="off"
          spellcheck={false}
          role="combobox"
          aria-expanded="true"
          aria-controls="search-results"
          aria-autocomplete="list"
          aria-activedescendant={items().length ? `search-result-${activeIndex()}` : undefined}
          value={query()}
          onInput={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={onInputKeyDown}
        />
        <button type="button" class="search-close" aria-label="Close search" onClick={() => setSearchOpen(false)}>
          <kbd>esc</kbd>
        </button>
      </div>
      <ul ref={list} id="search-results" class="search-results" role="listbox" aria-label="Search results">
        <For each={items()}>{(item, index) => (
          <>
            <Show when={item.heading}>
              <li class="search-group-label" role="presentation">{item.heading}</li>
            </Show>
            <li
              id={`search-result-${index()}`}
              data-index={index()}
              class="search-result"
              role="option"
              aria-selected={activeIndex() === index()}
              onMouseMove={() => setActiveIndex(index())}
              onClick={() => open(item)}
            >
              <Icon name={KIND_ICONS[item.kind]} class="search-result-icon" />
              <span class="search-result-main">
                <span class="search-result-title"><Marked text={item.title} terms={terms()} /></span>
                <span class="search-result-context"><Marked text={item.context} terms={terms()} /></span>
                <Show when={item.snippet}>{(snippet) => (
                  <span class="search-result-snippet"><Marked text={snippet()} terms={terms()} /></span>
                )}</Show>
              </span>
              <Icon name="corner-down-left" class="search-result-enter" />
            </li>
          </>
        )}</For>
        <Show when={terms().length && !items().length}>
          <li class="search-empty" role="presentation">No results for “{query().trim()}”</li>
        </Show>
      </ul>
      <div class="search-footer" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> to navigate</span>
        <span><kbd>↵</kbd> to open</span>
        <span><kbd>esc</kbd> to close</span>
      </div>
    </dialog>
  );
}
