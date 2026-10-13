import { handleSkipToContent } from '../lib/focus';

export function SkipLink() {
  return <a class="skip-link" href="#main-content" onClick={handleSkipToContent}>Skip to content</a>;
}
