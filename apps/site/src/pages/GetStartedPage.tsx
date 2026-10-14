import { Icon } from '../components/Icon';
import { SITE } from '../config/site';
import { usePageMeta } from '../meta';

export function GetStartedPage() {
  usePageMeta(() => ({
    title: 'Source Preview — branespace',
    path: '/get-started',
    description: 'Explore the current branespace source preview, implemented private workflows and remaining public-release work.',
  }));

  const docsUrl = `${SITE.docsOrigin}/`;
  const readmeUrl = `${SITE.repositoryUrl}#readme`;

  return (
    <section class="content-page page-width narrow-page">
      <p class="eyebrow">Source preview</p>
      <h1>Explore branespace before the first public release.</h1>
      <p class="page-lead">
        Branespace is a source preview with personal and private managed workflows. Public installers have not been published. macOS, Linux and Windows remain distribution goals; the first supported platform and architecture set still needs release-specific verification.
      </p>

      <div class="release-platforms" aria-label="Distribution goals, not current release support">
        <article><Icon name="apple" /><h2>macOS</h2><p>Focused native R&D evidence</p></article>
        <article><Icon name="windows" /><h2>Windows</h2><p>Native readiness work remains</p></article>
        <article><Icon name="linux" /><h2>Linux</h2><p>Broader native verification remains</p></article>
      </div>

      <div class="notice info">
        <strong>Current evidence and limits</strong>
        <p>
          The historical private candidate is superseded and does not qualify current code. The newer database, identity and managed-host work has focused R&D evidence. Personal access remains loopback-local; managed access uses a separate trusted service. Windows storage maintenance still has an explicit platform limitation.
        </p>
      </div>

      <h2>Use the versioned repository instructions</h2>
      <p>
        Installation details, exact Python requirements, current capabilities, plugin setup, security boundaries and known limitations evolve with the source. Follow the README from the exact revision you are evaluating instead of copied commands on this marketing site.
      </p>

      <div class="source-preview-actions">
        <a class="button primary" href={docsUrl}>Read the documentation</a>
        <a class="button secondary" href={readmeUrl} target="_blank" rel="noreferrer">Repository README · access may be restricted ↗</a>
      </div>

      <h2>What the public release is aiming for</h2>
      <ul>
        <li>Desktop availability across macOS, Windows and Linux.</li>
        <li>A local-first operating space with explicit provider and plugin choices.</li>
        <li>Provider-pluggable AI, replaceable agent and memory components, and a growing plugin ecosystem.</li>
        <li>Clear release-specific documentation for installation, trust boundaries and supported workflows.</li>
      </ul>

      <p class="page-footnote">
        Release claims will be updated from tested release evidence rather than from this page’s roadmap wording.
      </p>
    </section>
  );
}
