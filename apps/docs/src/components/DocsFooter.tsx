import { BrandMark } from './Brand';

export function DocsFooter() {
  return (
    <footer class="site-footer">
      <div class="footer-inner page-width">
        <p class="footer-brand"><BrandMark /><span><strong>branespace docs</strong> · current source behavior and clearly labeled future direction.</span></p>
        <p>Accepted architecture decisions and executable contracts govern implementation.</p>
      </div>
    </footer>
  );
}
