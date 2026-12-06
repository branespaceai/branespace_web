import { A, useLocation } from '@solidjs/router';
import { Show } from 'solid-js';
import { useAccountSession } from './AccountSession';
import { SITE } from '../config/site';
import { BrandLogo } from './BrandLogo';
import { RegistryIcon } from './RegistryIcon';
import { ThemeToggle } from './ThemeToggle';

export function Header() {
  const location = useLocation();
  const session = useAccountSession();
  const signedIn = () => session()?.status === 'authenticated';
  const accountLabel = () => session.loading && !session() ? 'Checking…'
    : session()?.status === 'anonymous' ? 'Sign in' : 'braneID';
  const isCatalog = () => location.pathname === '/' || location.pathname === '/plugins';
  return (
    <header class="site-header">
      <a class="skip-link" href="#main-content">Skip to content</a>
      <div class="site-header-inner">
        <A href="/" class="brand" aria-label="Branespace Registry home" end>
          <BrandLogo /><span class="brand-label">Registry</span>
        </A>
        <nav class="primary-nav" aria-label="Primary navigation">
          <a href={SITE.siteOrigin}>Home <span aria-hidden="true">↗</span></a>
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
          <A href="/account" class="account-link" classList={{ 'is-authenticated': signedIn() }}
            aria-label={signedIn() ? 'Your braneID account, signed in' : accountLabel()}>
            <RegistryIcon name="account" />
            <Show when={signedIn()} fallback={<span>{accountLabel()}</span>}>
              <span class="account-link-copy"><strong>Account</strong><small>Signed in</small></span>
              <span class="account-session-dot" aria-hidden="true" />
            </Show>
          </A>
        </div>
      </div>
    </header>
  );
}
