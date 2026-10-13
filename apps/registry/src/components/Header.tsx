import { A } from '@solidjs/router';
import { SITE } from '../config/site';

export function Header() {
  return (
    <header class="site-header">
      <div class="site-header-inner">
        <A href="/" class="brand" end>
          <span class="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>branespace.ai</span>
        </A>
        <nav class="primary-nav" aria-label="Primary navigation">
          <A href={SITE.getStartedHref}>Get Started</A>
          <A href={SITE.docsHrefFor()}>Docs</A>
          <A href="/plugins">Plugins</A>
          <a href={SITE.githubUrl} target="_blank" rel="noopener noreferrer">GitHub</a>
        </nav>
        <A href="/account" class="account-link">braneID <span>optional</span></A>
      </div>
    </header>
  );
}
