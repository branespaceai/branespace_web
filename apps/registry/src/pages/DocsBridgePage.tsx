import { A } from '@solidjs/router';
import { CodeBlock } from '../components/CodeBlock';
import { SITE } from '../config/site';
import { usePageMeta } from '../lib/meta';

export function DocsBridgePage() {
  usePageMeta(() => ({
    title: 'Documentation — branespace Registry',
    description: 'Open the branespace documentation or its local development server.',
  }));

  if (!SITE.isDevelopment) {
    return (
      <section class="content-page page-width narrow-page">
        <p class="eyebrow">Documentation</p>
        <h1>Documentation lives at docs.branespace.ai.</h1>
        <p class="page-lead">The Registry and documentation are independently deployed applications.</p>
        <a href={SITE.docsOrigin}>Open the authoritative documentation →</a>
      </section>
    );
  }

  return (
    <section class="content-page page-width narrow-page">
      <p class="eyebrow">Local documentation</p>
      <h1>The docs app is a separate local process.</h1>
      <p class="page-lead">
        The Registry remains usable by itself. Start the docs app only when you want to test
        documentation routes locally.
      </p>

      <CodeBlock code="npm run dev:docs" label="From branespace_web" />

      <div class="next-links">
        <a href={SITE.localDocsOrigin}>Open local docs at {SITE.localDocsOrigin} →</a>
        <A href="/get-started">Run Core, CLI, and the Web Shell locally →</A>
      </div>
    </section>
  );
}
