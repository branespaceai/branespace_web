import { A, Navigate, useLocation, useParams } from '@solidjs/router';
import { For, Match, Show, Switch } from 'solid-js';
import { AvailabilityBadge, AvailabilityGlyph } from './components/AvailabilityBadge';
import { DocBlockView } from './components/DocBlockView';
import { DocPager } from './components/DocPager';
import { DocsFooter } from './components/DocsFooter';
import { DocsHeader } from './components/DocsHeader';
import { DocsSidebar } from './components/DocsNav';
import { Icon } from './components/Icon';
import { OnThisPageInline, OnThisPageRail } from './components/OnThisPage';
import { SkipLink } from './components/SkipLink';
import { AVAILABILITY, DOC_GROUPS, DOC_PAGES, findDoc } from './content/docs';
import type { DocPage } from './content/docs';
import { pageHeadings } from './lib/headings';
import { usePageMeta } from './lib/meta';
import { useMainContentRouteFocus } from './lib/focus';
import { groupOf } from './lib/navigation';

// Keep bookmarks to renamed or relocated installation sections.
const movedInstallSections = new Map([
  ['#ubuntu-arm64-onboarding', '/source-installation#personal-desktop-updates'],
  ['#anthropic-setup', '/agent-profiles#agent-provider-examples'],
  ...['windows-x64', 'windows-arm64', 'run-a-verified-download', 'open-the-installed-windows-app',
    'windows-update-recovery', 'windows-core-cli', 'upgrade-core-cli']
    .map((id): [string, string] => [`#${id}`, `/windows-installation#${id}`]),
  ['#where-does-the-chocolatey-package-come-from', '/windows-installation#local-chocolatey'],
]);

export function DocsPage() {
  const params = useParams<{ slug?: string }>();
  const location = useLocation();
  const page = () => findDoc(params.slug);
  const movedSection = () => params.slug === 'source-installation' && movedInstallSections.get(location.hash);
  const isIndex = () => !params.slug;

  usePageMeta(() => ({
    title: page() ? `${page()!.title}: branespace docs` : isIndex() ? 'branespace docs' : 'Not found - branespace Docs',
    description: page()?.summary ?? (isIndex()
      ? 'Documentation for branespace: install it, use it on your own or with your team, and build plugins.'
      : 'This branespace documentation page doesn’t exist.'),
  }));
  useMainContentRouteFocus(() => location.pathname);

  return (
    <div class="app-shell">
      <SkipLink />
      <DocsHeader />
      <div class="docs-shell page-width">
        <DocsSidebar />
        <main class="docs-main" id="main-content" tabindex="-1">
          <Switch>
            <Match when={movedSection()} keyed>{href => <Navigate href={href} />}</Match>
            <Match when={page()} keyed>{(doc) => <DocArticle doc={doc} />}</Match>
            <Match when={isIndex()}><DocsIndex /></Match>
            <Match when={true}><DocsNotFound slug={params.slug ?? ''} /></Match>
          </Switch>
        </main>
      </div>
      <DocsFooter />
    </div>
  );
}

function DocArticle(props: { doc: DocPage }) {
  const availability = () => AVAILABILITY[props.doc.availability];
  const group = () => groupOf(props.doc);
  const headings = pageHeadings(props.doc);
  const hasOutline = headings.length > 1;

  return (
    <div class="doc-layout" classList={{ 'has-outline': hasOutline }}>
      <article class="doc-article">
        <header class="doc-header">
          <nav class="breadcrumbs" aria-label="Breadcrumb">
            <A href="/" end>Documentation</A>
            <Show when={group()}>{(current) => (
              <>
                <Icon name="chevron-right" />
                <span>{current().title}</span>
              </>
            )}</Show>
          </nav>
          <h1>{props.doc.title}</h1>
          <p class="page-lead">{props.doc.summary}</p>
          <div class="availability-callout">
            <AvailabilityGlyph availability={props.doc.availability} />
            <strong>{availability().label}</strong>
            <p>{availability().description}</p>
          </div>
        </header>
        <Show when={hasOutline}><OnThisPageInline headings={headings} /></Show>
        <div class="doc-body">
          <For each={props.doc.blocks}>{(block) => <DocBlockView block={block} />}</For>
        </div>
        <aside class="authority-note">
          <strong>Documentation authority</strong>
          <p>Availability labels distinguish current behavior from future direction. Accepted architecture decisions and executable contracts govern implementation; roadmap pages do not create an API.</p>
        </aside>
        <DocPager page={props.doc} />
      </article>
      <Show when={hasOutline}><OnThisPageRail headings={headings} /></Show>
    </div>
  );
}

function DocsIndex() {
  const availabilityLabels = [...new Set(DOC_PAGES.map((page) => page.availability))];

  return (
    <article class="docs-index">
      <section class="docs-hero">
        <p class="eyebrow">Documentation</p>
        <h1>Your personal operating space.<br /><span>Understand the system you run.</span></h1>
        <p class="page-lead">Install branespace and start on your own computer, choose a database, or join your team’s deployment. Then explore conversations, profiles, tools, and how to build your own plugins.</p>
        <div class="hero-actions">
          <A class="primary-button" href="/overview">Start with branespace<Icon name="arrow-right" /></A>
          <A class="secondary-button" href="/managed-hosts">Explore Managed Hosts</A>
          <A class="secondary-button" href="/storage">Choose Core storage</A>
        </div>
      </section>

      <Show when={availabilityLabels.length > 1}>
        <section class="availability-legend" aria-labelledby="availability-heading">
          <div class="availability-legend-intro">
            <h2 id="availability-heading">Page availability</h2>
          </div>
          <div class="legend-items">
            <For each={availabilityLabels}>{(availability) => (
              <div class={`legend-item legend-item-${availability}`}>
                <AvailabilityBadge availability={availability} />
                <p>{AVAILABILITY[availability].description}</p>
              </div>
            )}</For>
          </div>
        </section>
      </Show>

      <div class="docs-index-groups">
        <For each={DOC_GROUPS}>{(group, index) => (
          <section class="docs-index-group" aria-labelledby={`index-group-${index()}`}>
            <div class="group-heading">
              <span class="group-number">{String(index() + 1).padStart(2, '0')}</span>
              <h2 id={`index-group-${index()}`}>{group.title}</h2>
              <p>{group.description}</p>
            </div>
            <div class="docs-index-grid">
              <For each={group.items}>{(item) => (
                <A class="index-card" href={`/${item.slug}`}>
                  <strong>{item.title}</strong>
                  <span class="index-card-summary">{item.summary}</span>
                  <span class="index-card-footer">
                    <AvailabilityBadge availability={item.availability} compact />
                    <em aria-hidden="true">Read<Icon name="arrow-right" /></em>
                  </span>
                </A>
              )}</For>
            </div>
          </section>
        )}</For>
      </div>
    </article>
  );
}

function DocsNotFound(props: { slug: string }) {
  return (
    <section class="docs-not-found">
      <p class="eyebrow">404 · Documentation</p>
      <h1>There is no page at /{props.slug}.</h1>
      <p class="page-lead">It may have moved, or it covers something we haven’t documented yet.</p>
      <A class="primary-button" href="/">Return to documentation home</A>
    </section>
  );
}
