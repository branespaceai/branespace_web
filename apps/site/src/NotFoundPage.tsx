import { A } from '@solidjs/router';
import { usePageMeta } from './meta';

export function NotFoundPage() {
  usePageMeta(() => ({ title: 'Not found — branespace', description: 'The requested branespace page was not found.', noIndex: true }));
  return <section class="empty-state page-width"><p class="eyebrow">404</p><h1>This brane is not here.</h1><p>The page may have moved or never existed in this view.</p><A class="button button-primary" href="/">Return home</A></section>;
}
