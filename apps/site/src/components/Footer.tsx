import { A } from '@solidjs/router';
import { MotionControl } from './MotionPreference';
import { SITE } from '../config/site';
import { BrandMark } from './BrandMark';
import { Icon } from './Icon';
import { ThemeToggle } from './ThemeToggle';

export function Footer() {
  return <footer class="site-footer page-width">
    <div class="footer-top">
      <div><A href="/" class="brand" end><BrandMark /><span>branespace.ai</span></A></div>
      <nav class="footer-nav" aria-label="Footer navigation">
        <A href="/#principle">Product</A><a href={`${SITE.registryOrigin}/plugins`}>Plugins</a>
        <A href="/enterprise">Enterprise</A><a href={`${SITE.docsOrigin}/`}>Docs</a>
        <a href={SITE.githubUrl} target="_blank" rel="noreferrer" aria-label="Source on GitHub"><Icon name="github" /></a>
      </nav>
    </div>
    <div class="footer-bottom">
      <span>© {new Date().getFullYear()} branespace contributors</span>
      <span>Open-source project. Professional services optional.</span>
      <MotionControl />
      <ThemeToggle class="footer-theme" />
    </div>
  </footer>;
}
