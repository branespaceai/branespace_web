import { A, useLocation } from '@solidjs/router';
import { createEffect, For, on, onCleanup, Show } from 'solid-js';
import { DOC_GROUPS } from '../content/docs';
import { navOpen, setNavOpen } from '../lib/ui';
import { AvailabilityBadge } from './AvailabilityBadge';
import { BrandLink, SiteLinks } from './Brand';
import { Icon } from './Icon';
import { ThemeToggle } from './ThemeToggle';

/** Brings the current page's link into view inside a scrollable navigation container. */
function revealActiveLink(container: HTMLElement): void {
  const active = container.querySelector<HTMLElement>('a[aria-current="page"]');
  if (!active) return;
  const box = container.getBoundingClientRect();
  const link = active.getBoundingClientRect();
  if (link.top >= box.top + 24 && link.bottom <= box.bottom - 48) return;
  container.scrollTop += link.top - box.top - box.height / 3;
}

function DocsNavLinks(props: { idPrefix: string }) {
  return (
    <>
      <A href="/" end class="nav-home"><Icon name="home" /><span>Documentation home</span></A>
      <For each={DOC_GROUPS}>{(group, index) => {
        const titleId = `${props.idPrefix}-group-${index()}`;
        return (
          <div class="nav-group">
            <p class="nav-group-title" id={titleId}>{group.title}</p>
            <ul class="nav-list" aria-labelledby={titleId}>
              <For each={group.items}>{(item) => (
                <li>
                  <A href={`/${item.slug}`} class="nav-link">
                    <span>{item.title}</span>
                    <Show when={item.availability !== 'source'}>
                      <AvailabilityBadge availability={item.availability} glyphOnly />
                    </Show>
                  </A>
                </li>
              )}</For>
            </ul>
          </div>
        );
      }}</For>
    </>
  );
}

export function DocsSidebar() {
  const location = useLocation();
  let sidebar!: HTMLElement;

  createEffect(on(() => location.pathname, () => {
    const frame = window.requestAnimationFrame(() => revealActiveLink(sidebar));
    onCleanup(() => window.cancelAnimationFrame(frame));
  }));

  return (
    <nav ref={sidebar} class="docs-sidebar" aria-label="Documentation">
      <DocsNavLinks idPrefix="sidebar" />
    </nav>
  );
}

export function NavDrawer() {
  const location = useLocation();
  let dialog!: HTMLDialogElement;
  let body!: HTMLDivElement;

  createEffect(() => {
    if (navOpen()) {
      if (!dialog.open) dialog.showModal();
      revealActiveLink(body);
    } else if (dialog.open) {
      dialog.close();
    }
  });
  createEffect(on(() => location.pathname, () => setNavOpen(false), { defer: true }));

  const onClick = (event: MouseEvent) => {
    const target = event.target as Element;
    // A click on the dialog element itself lands on its ::backdrop.
    if (target === dialog || target.closest('a')) setNavOpen(false);
  };

  return (
    <dialog ref={dialog} id="nav-drawer" class="nav-drawer" aria-label="Documentation navigation" onClose={() => setNavOpen(false)} onClick={onClick}>
      <div class="drawer-header">
        <BrandLink />
        <button type="button" class="icon-button" aria-label="Close navigation" onClick={() => setNavOpen(false)}>
          <Icon name="close" />
        </button>
      </div>
      <div ref={body} class="drawer-body">
        <nav aria-label="Documentation">
          <DocsNavLinks idPrefix="drawer" />
        </nav>
        <div class="drawer-footer">
          <SiteLinks class="drawer-site-links" />
          <ThemeToggle showLabels />
        </div>
      </div>
    </dialog>
  );
}
