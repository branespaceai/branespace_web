import { A } from '@solidjs/router';
import { usePageMeta } from '../lib/meta';

export function NotFoundPage() {
  usePageMeta(() => ({ title: 'Not found - branespace', description: 'The requested branespace page was not found.' }));
  return <section class="empty-state page-width"><p class="eyebrow">404</p><h1>This brane is not here.</h1><p>The page may have moved or never existed in this view.</p><A class="primary-button" href="/">Return home</A></section>;
}
