import type { Accessor } from 'solid-js';
import { createEffect, onCleanup } from 'solid-js';

let previousPathname: string | undefined;

function mainContent(): HTMLElement | null {
  return document.getElementById('main-content');
}

export function handleSkipToContent(event: MouseEvent): void {
  event.preventDefault();
  const main = mainContent();
  if (!main) return;
  main.focus();
  main.scrollIntoView({ block: 'start' });
  window.history.replaceState(null, '', '#main-content');
}

export function useMainContentRouteFocus(pathname: Accessor<string>): void {
  createEffect(() => {
    const currentPathname = pathname();
    const shouldFocus = previousPathname !== undefined && previousPathname !== currentPathname;
    previousPathname = currentPathname;
    if (!shouldFocus) return;

    const frame = window.requestAnimationFrame(() => {
      // The router scrolls before the new page renders, so a #section target is resolved here.
      const hash = decodeURIComponent(window.location.hash.slice(1));
      const target = hash ? document.getElementById(hash) : null;
      if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
      mainContent()?.focus({ preventScroll: true });
    });
    onCleanup(() => window.cancelAnimationFrame(frame));
  });
}
