import { A } from '@solidjs/router';

const env = import.meta.env as Record<string, string | undefined>;
const siteOrigin = env.VITE_BRANESPACE_SITE_ORIGIN?.trim() || 'https://branespace.ai';
const registryOrigin = env.VITE_BRANESPACE_REGISTRY_ORIGIN?.trim() || 'https://registry.branespace.ai';

export function DocsHeader() {
  return (
    <header class="site-header">
      <div class="header-inner page-width">
        <A href="/" class="brand-link" aria-label="Branespace documentation home">
          <span class="brand-mark" aria-hidden="true"><span /><span /><span /></span>
          <span class="brand-wordmark">branespace</span>
          <span class="brand-section">docs</span>
        </A>
        <nav class="cross-app-nav" aria-label="Branespace websites">
          <a href={siteOrigin}>Home</a>
          <A href="/" class="active" aria-current="page">Docs</A>
          <a href={registryOrigin}>Plugins</a>
        </nav>
        <span class="preview-pill">source preview</span>
      </div>
    </header>
  );
}
