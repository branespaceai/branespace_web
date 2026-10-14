import { A } from '@solidjs/router';
import { Icon } from './Icon';

const env = import.meta.env as Record<string, string | undefined>;
const siteOrigin = env.VITE_BRANESPACE_SITE_ORIGIN?.trim() || 'https://branespace.ai';
const registryOrigin = env.VITE_BRANESPACE_REGISTRY_ORIGIN?.trim() || 'https://registry.branespace.ai';

/** The approved two-membrane symbol, shared with the landing site (apps/site/public/brand). */
export function BrandMark() {
  return (
    <img
      class="brand-symbol"
      src="/brand/brane-symbol-small.webp"
      srcset="/brand/brane-symbol-small.webp 312w, /brand/brane-symbol.webp 624w"
      sizes="48px"
      width="624"
      height="360"
      alt=""
      aria-hidden="true"
      decoding="async"
    />
  );
}

export function BrandLink() {
  return (
    <A href="/" class="brand-link" aria-label="branespace documentation home">
      <BrandMark />
      <span class="brand-wordmark">branespace</span>
      <span class="brand-section">docs</span>
    </A>
  );
}

/** Links to the other Branespace websites. They navigate away, so they are plain links rather than a switcher. */
export function SiteLinks(props: { class?: string }) {
  return (
    <nav class={props.class ? `site-links ${props.class}` : 'site-links'} aria-label="branespace websites">
      <a href={siteOrigin}>Home<Icon name="arrow-up-right" /></a>
      <A href="/" class="is-current">Docs</A>
      <a href={registryOrigin}>Plugins<Icon name="arrow-up-right" /></a>
    </nav>
  );
}
