import { A, useLocation } from '@solidjs/router';
import { Show } from 'solid-js';
import { SITE } from '../config/site';
import { BrandSymbol } from './BrandSymbol';
import { RegistryIcon } from './RegistryIcon';
import { ThemeToggle } from './ThemeToggle';

export function Header() {
  const location = useLocation();
  const isCatalog = () => location.pathname === '/' || location.pathname === '/plugins';
  return (
    <header class="site-header">
      <a class="skip-link" href="#main-content">Skip to content</a>
      <div class="site-header-inner">
        <A href="/" class="brand" aria-label="Branespace Registry home" end>
          <BrandSymbol /><span>branespace<span class="brand-label">Registry</span></span>
        </A>
        <nav class="primary-nav" aria-label="Primary navigation">
          <A href="/plugins" classList={{ 'is-current': isCatalog() }} end>Plugins</A>
          <A href="/publish">Publish</A>
          <a href={SITE.docsHrefFor()}>Docs <span aria-hidden="true">↗</span></a>
        </nav>
        <div class="header-actions">
          <Show when={!isCatalog()}>
            <form class="header-search" role="search" action="/plugins" method="get">
              <RegistryIcon name="search" />
              <input name="q" type="search" aria-label="Search plugins" placeholder="Search plugins…" />
            </form>
          </Show>
          <ThemeToggle />
          <A href="/account" class="account-link">braneID <span aria-hidden="true">↗</span></A>
        </div>
      </div>
    </header>
  );
}
