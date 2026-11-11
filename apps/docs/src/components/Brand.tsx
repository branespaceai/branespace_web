import { A } from '@solidjs/router';
import { Icon } from './Icon';

const env = import.meta.env as Record<string, string | undefined>;
const siteOrigin = env.VITE_BRANESPACE_SITE_ORIGIN?.trim() || 'https://branespace.ai';
const registryOrigin = env.VITE_BRANESPACE_REGISTRY_ORIGIN?.trim() || 'https://registry.branespace.ai';

/** The brand kit's gradient symbol, for small placements beside text. */
export function BrandMark() {
  return (
    <img
      class="brand-symbol"
      src="/brand/branespace-symbol-gradient.svg"
      width="512"
      height="512"
      alt=""
      aria-hidden="true"
      decoding="async"
    />
  );
}

/** The brand kit's logo, unaltered: one file for dark pages and one for light; CSS shows the one for the theme. */
function BrandLogo() {
  return (
    <>
      <img class="brand-logo brand-logo--dark" src="/brand/branespace-unified-gradient-on-dark.svg"
        width="1440" height="300" alt="" decoding="async" />
      <img class="brand-logo brand-logo--light" src="/brand/branespace-unified-gradient-on-light.svg"
        width="1440" height="300" alt="" decoding="async" />
    </>
  );
}

export function BrandLink() {
  return (
    <A href="/" class="brand-link" aria-label="branespace documentation home">
      <BrandLogo />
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
