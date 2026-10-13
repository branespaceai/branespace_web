import type { JSX } from 'solid-js';
import { Footer } from './Footer';
import { Header } from './Header';

export function AppLayout(props: { children?: JSX.Element }) {
  return (
    <div class="app-shell">
      <Header />
      <main>{props.children}</main>
      <Footer />
    </div>
  );
}
