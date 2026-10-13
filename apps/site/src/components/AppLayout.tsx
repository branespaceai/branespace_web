import type { JSX } from 'solid-js';
import { MotionProvider } from './MotionPreference';
import { Footer } from './Footer';
import { Header } from './Header';

export function AppLayout(props: { children?: JSX.Element }) {
  return <MotionProvider><div class="app-shell">
    <a class="skip-link" href="#main-content">Skip to content</a>
    <Header />
    <main id="main-content" tabIndex={-1}>{props.children}</main>
    <Footer />
  </div></MotionProvider>;
}
