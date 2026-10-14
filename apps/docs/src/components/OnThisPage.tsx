import { createSignal, For, onCleanup, onMount } from 'solid-js';
import type { PageHeading } from '../lib/headings';
import { Icon } from './Icon';

interface OnThisPageProps {
  headings: readonly PageHeading[];
}

/** Sticky section index with scroll-spy, shown beside the article on wide screens. */
export function OnThisPageRail(props: OnThisPageProps) {
  const [activeId, setActiveId] = createSignal(props.headings[0]?.id);

  onMount(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const threshold = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 96;
      let current = props.headings[0]?.id;
      for (const heading of props.headings) {
        const element = document.getElementById(heading.id);
        if (!element) continue;
        if (element.getBoundingClientRect().top - threshold <= 8) current = heading.id;
        else break;
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom) current = props.headings.at(-1)?.id ?? current;
      setActiveId(current);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
    onCleanup(() => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.cancelAnimationFrame(frame);
    });
  });

  return (
    <nav class="toc-rail" aria-labelledby="toc-rail-title">
      <p class="toc-title" id="toc-rail-title"><Icon name="list" />On this page</p>
      <ol class="toc-list">
        <For each={props.headings}>{(heading) => (
          <li classList={{ 'toc-level-3': heading.level === 3 }}>
            <a
              href={`#${heading.id}`}
              classList={{ active: activeId() === heading.id }}
              aria-current={activeId() === heading.id ? 'location' : undefined}
            >
              {heading.text}
            </a>
          </li>
        )}</For>
      </ol>
    </nav>
  );
}

/** Collapsible section index placed under the article header when there is no room for the rail. */
export function OnThisPageInline(props: OnThisPageProps) {
  let details!: HTMLDetailsElement;

  return (
    <details ref={details} class="toc-inline">
      <summary>
        <Icon name="list" />
        <span>On this page</span>
        <Icon name="chevron-down" class="toc-inline-chevron" />
      </summary>
      <ol class="toc-list" onClick={(event) => { if ((event.target as Element).closest('a')) details.open = false; }}>
        <For each={props.headings}>{(heading) => (
          <li classList={{ 'toc-level-3': heading.level === 3 }}><a href={`#${heading.id}`}>{heading.text}</a></li>
        )}</For>
      </ol>
    </details>
  );
}
