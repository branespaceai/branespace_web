// The brand kit's gradient symbol, unaltered (apps/site/public/brand/branespace-symbol-gradient.svg).
// Inlined because the Node runtime serves static files under /assets/ without an image MIME type.
import brandSymbol from './brand/branespace-symbol-gradient.svg?inline';
import { ThemeToggle } from './ThemeToggle';

export function IdHeader(props: { home: string }) {
  return (
    <header class="id-header">
      <a class="brand" href={props.home}>
        <img class="brand-symbol" src={brandSymbol} alt="" width="512" height="512" />
        <span class="brand-wordmark">
          brane<span>ID</span>
        </span>
      </a>
      <ThemeToggle />
    </header>
  );
}
