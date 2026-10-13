import { A, useLocation } from '@solidjs/router';
import { createEffect, For, onCleanup } from 'solid-js';
import { DOC_GROUPS } from '../content/docs';
import { AvailabilityBadge } from './AvailabilityBadge';

export function DocsNav() {
  const location = useLocation();
  let nav!: HTMLElement;

  createEffect(() => {
    location.pathname;
    const frame = window.requestAnimationFrame(() => {
      if (nav.scrollWidth <= nav.clientWidth) return;
      const active = nav.querySelector<HTMLElement>('a.active');
      if (!active) return;
      const left = active.offsetLeft - ((nav.clientWidth - active.offsetWidth) / 2);
      nav.scrollTo({ left: Math.max(0, left), behavior: 'auto' });
    });
    onCleanup(() => window.cancelAnimationFrame(frame));
  });

  return (
    <nav ref={nav} class="docs-nav" aria-label="Documentation">
      <A href="/" end class="docs-home-link" activeClass="active">Documentation home</A>
      <For each={DOC_GROUPS}>{(group) => (
        <section>
          <h2>{group.title}</h2>
          <For each={group.items}>{(item) => (
            <A href={`/${item.slug}`} activeClass="active">
              <span>{item.title}</span>
              <AvailabilityBadge availability={item.availability} compact />
            </A>
          )}</For>
        </section>
      )}</For>
    </nav>
  );
}
