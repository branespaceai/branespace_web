import { A } from '@solidjs/router';
import { Show } from 'solid-js';
import type { DocPage } from '../content/docs';
import { adjacentPages, groupOf } from '../lib/navigation';
import { Icon } from './Icon';

export function DocPager(props: { page: DocPage }) {
  const adjacent = () => adjacentPages(props.page);

  return (
    <nav class="doc-pager" aria-label="Previous and next pages">
      <Show when={adjacent().previous}>{(page) => (
        <A class="pager-link pager-previous" href={`/${page().slug}`}>
          <span class="pager-meta"><Icon name="arrow-left" /><span class="sr-only">Previous: </span>{groupOf(page())?.title}</span>
          <span class="pager-title">{page().title}</span>
        </A>
      )}</Show>
      <Show when={adjacent().next}>{(page) => (
        <A class="pager-link pager-next" href={`/${page().slug}`}>
          <span class="pager-meta"><span class="sr-only">Next: </span>{groupOf(page())?.title}<Icon name="arrow-right" /></span>
          <span class="pager-title">{page().title}</span>
        </A>
      )}</Show>
    </nav>
  );
}
