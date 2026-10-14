import { isApplePlatform, navOpen, setNavOpen, setSearchOpen } from '../lib/ui';
import { BrandLink, SiteLinks } from './Brand';
import { NavDrawer } from './DocsNav';
import { Icon } from './Icon';
import { SearchDialog } from './SearchDialog';
import { ThemeToggle } from './ThemeToggle';

export function DocsHeader() {
  return (
    <>
      <header class="site-header">
        <div class="header-inner page-width">
          <BrandLink />
          <button
            type="button"
            class="search-trigger"
            aria-label="Search documentation"
            aria-keyshortcuts={isApplePlatform ? 'Meta+K' : 'Control+K'}
            onClick={() => setSearchOpen(true)}
          >
            <Icon name="search" />
            <span class="search-trigger-label">Search</span>
            <kbd>{isApplePlatform ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
          <div class="header-actions">
            <SiteLinks class="header-site-links" />
            <ThemeToggle class="header-theme" />
            <button
              type="button"
              class="icon-button menu-button"
              aria-label="Open navigation"
              aria-controls="nav-drawer"
              aria-expanded={navOpen()}
              onClick={() => setNavOpen(true)}
            >
              <Icon name="menu" />
            </button>
          </div>
        </div>
      </header>
      <NavDrawer />
      <SearchDialog />
    </>
  );
}
