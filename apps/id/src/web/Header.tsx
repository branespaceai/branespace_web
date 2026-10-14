// A downscaled copy of the approved two-membrane symbol (apps/site/public/brand/brane-symbol.webp).
// Inlined because the Node runtime serves static files under /assets/ without an image MIME type.
import brandSymbol from './brand/brane-symbol.webp?inline';
import { ThemeToggle } from './ThemeToggle';

export function IdHeader(props: { home: string }) {
  return (
    <header class="id-header">
      <a class="brand" href={props.home}>
        <img class="brand-symbol" src={brandSymbol} alt="" width="160" height="92" />
        <span class="brand-wordmark">
          brane<span>ID</span>
        </span>
      </a>
      <ThemeToggle />
    </header>
  );
}
