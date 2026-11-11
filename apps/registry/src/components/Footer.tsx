import { A } from '@solidjs/router';
import { SITE } from '../config/site';
import { BrandLogo } from './BrandLogo';

export function Footer() {
  return (
    <footer class="site-footer">
      <div class="site-footer-grid">
        <div class="footer-intro">
          <A href="/" class="brand"><BrandLogo /><span class="brand-label">Registry</span></A>
          <p>Discover the plugins that make your operating space yours.</p>
          <a href={SITE.siteOrigin}>Explore branespace <span aria-hidden="true">↗</span></a>
        </div>
        <div><h2>Discover</h2><A href="/plugins">All plugins</A><A href="/plugins?featured=true">Featured</A><A href="/plugins?sort=updated">Recently updated</A></div>
        <div><h2>Build</h2><A href="/publish">Publishing roadmap</A><a href={SITE.docsHrefFor('/sdk-quickstart')}>Plugin SDK</a><a href={SITE.docsHrefFor('/registry-protocol')}>Registry protocol</a></div>
        <div><h2>Resources</h2><a href={SITE.docsHrefFor()}>Documentation</a><a href={SITE.docsHrefFor('/security')}>Security & trust</a><a href={SITE.docsHrefFor('/privacy')}>Privacy</a></div>
      </div>
      <div class="site-footer-bottom"><span>© 2026 branespace contributors</span><span>Browse freely. No account required.</span></div>
    </footer>
  );
}
