import { A, useLocation } from '@solidjs/router';
import { DocsFooter } from '../components/DocsFooter';
import { DocsHeader } from '../components/DocsHeader';
import { SkipLink } from '../components/SkipLink';
import { useMainContentRouteFocus } from '../lib/focus';
import { usePageMeta } from '../lib/meta';

export function NotFoundPage() {
  const location = useLocation();
  useMainContentRouteFocus(() => location.pathname);
  usePageMeta(() => ({
    title: 'Not found — Branespace Docs',
    description: 'The requested Branespace documentation page was not found.',
  }));

  return (
    <div class="app-shell">
      <SkipLink />
      <DocsHeader />
      <main class="not-found-shell page-width" id="main-content" tabindex="-1">
        <section class="docs-not-found">
          <p class="eyebrow">404 · Documentation</p>
          <h1>There is no page at {location.pathname}.</h1>
          <p class="page-lead">The topic may have moved, or it may belong to a planned surface that has not been documented yet.</p>
          <A class="primary-button" href="/">Return to documentation home</A>
        </section>
      </main>
      <DocsFooter />
    </div>
  );
}
