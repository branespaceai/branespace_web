import { A } from '@solidjs/router';
import { SITE } from '../config/site';

export function Footer() {
  return (
    <footer class="site-footer">
      <div class="site-footer-grid">
        <div>
          <div class="footer-brand">brane</div>
          <p>Open-source infrastructure for local-first, plugin-native AI operating spaces.</p>
        </div>
        <div>
          <h2>Project</h2>
          <A href={SITE.getStartedHref}>Get Started</A>
          <A href={SITE.docsHrefFor()}>Documentation</A>
          <a href={SITE.githubUrl} target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
        <div>
          <h2>Registry</h2>
          <A href="/plugins">Browse plugins</A>
          <A href="/publish">Publish a plugin</A>
          <A href={SITE.docsHrefFor('/registry-protocol')}>Registry protocol</A>
        </div>
        <div>
          <h2>Identity</h2>
          <A href="/account">braneID</A>
          <A href={SITE.docsHrefFor('/privacy')}>Privacy</A>
          <A href={SITE.docsHrefFor('/security')}>Security</A>
        </div>
      </div>
      <div class="site-footer-bottom">
        <span>© 2026 branespace contributors</span>
        <span>Anonymous use remains a first-class path.</span>
      </div>
    </footer>
  );
}
