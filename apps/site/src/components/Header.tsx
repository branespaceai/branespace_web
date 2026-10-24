import { A } from '@solidjs/router';
import { onMount, onCleanup } from 'solid-js';
import { SITE } from '../config/site';
import { BrandMark } from './BrandMark';
import { MotionControl } from './MotionPreference';
import { Icon } from './Icon';
import { ThemeToggle } from './ThemeToggle';

function NavigationLinks() {
  return <>
    <A href="/#principle" end>Product</A>
    <a href={`${SITE.registryOrigin}/plugins`}>Plugins</a>
    <a href={`${SITE.docsOrigin}/sdk-today`}>Developers</a>
    <A href="/enterprise">Enterprise</A>
    <a href={`${SITE.docsOrigin}/`}>Docs</a>
  </>;
}

export function Header() {
  let menu!: HTMLDetailsElement;
  let summary!: HTMLElement;
  const closeMenu = (event: MouseEvent) => {
    if ((event.target as Element).closest('a')) menu.open = false;
  };
  onMount(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menu.open) { menu.open = false; summary.focus(); }
    };
    const outside = (event: PointerEvent) => {
      if (!menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener('keydown', escape);
    document.addEventListener('pointerdown', outside);
    onCleanup(() => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('pointerdown', outside);
    });
  });
  return <header class="site-header">
    <div class="site-header-inner page-width">
      <A href="/" class="brand" end aria-label="branespace home"><BrandMark /><span>branespace<span class="brand-domain">.ai</span></span></A>
      <nav class="primary-nav" aria-label="Primary navigation"><NavigationLinks /></nav>
      <div class="header-actions">
        <ThemeToggle />
        <MotionControl compact />
        <a class="icon-button github-link" href={SITE.githubUrl} target="_blank" rel="noreferrer" aria-label="branespace on GitHub"><Icon name="github" /></a>
        <A href="/get-started" class="button button-small button-outline header-source">Get Started <Icon name="arrow" /></A>
      </div>
      <details class="mobile-nav" ref={menu}>
        <summary ref={summary} aria-label="Toggle navigation"><Icon name="menu" /><span>Menu</span></summary>
        <nav aria-label="Mobile navigation" onClick={closeMenu}>
          <NavigationLinks /><ThemeToggle labeled /><MotionControl /><A href="/get-started">Get Started</A>
          <a href={SITE.githubUrl} target="_blank" rel="noreferrer">GitHub <Icon name="external" /></a>
        </nav>
      </details>
    </div>
  </header>;
}
