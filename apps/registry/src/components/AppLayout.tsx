import type { JSX } from 'solid-js';
import { Footer } from './Footer';
import { Header } from './Header';

export function AppLayout(props: { children?: JSX.Element }) {
  return (
    <div class="app-shell">
      <Header />
      <main id="main-content" tabindex="-1">{props.children}</main>
      <Footer />
    </div>
  );
}
