import type { JSX } from 'solid-js';
import { initTheme } from '../lib/theme';
import { Footer } from './Footer';
import { Header } from './Header';
import { AccountSessionProvider } from './AccountSession';

export function AppLayout(props: { children?: JSX.Element }) {
  initTheme();
  return (
    <AccountSessionProvider>
    <div class="app-shell">
      <Header />
      <main id="main-content" tabindex="-1">{props.children}</main>
      <Footer />
    </div>
    </AccountSessionProvider>
  );
}
