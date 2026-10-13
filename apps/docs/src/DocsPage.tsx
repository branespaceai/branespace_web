import { A, useLocation, useParams } from '@solidjs/router';
import { For, Match, Switch } from 'solid-js';
import { AvailabilityBadge } from './components/AvailabilityBadge';
import { DocBlockView } from './components/DocBlockView';
import { DocsFooter } from './components/DocsFooter';
import { DocsHeader } from './components/DocsHeader';
import { DocsNav } from './components/DocsNav';
import { SkipLink } from './components/SkipLink';
import { AVAILABILITY, DOC_GROUPS, findDoc } from './content/docs';
import type { Availability, DocPage } from './content/docs';
import { usePageMeta } from './lib/meta';
import { useMainContentRouteFocus } from './lib/focus';

export function DocsPage() {
  const params = useParams<{ slug?: string }>();
  const location = useLocation();
  const page = () => findDoc(params.slug);
  const isIndex = () => !params.slug;

  usePageMeta(() => ({
    title: page() ? `${page()!.title} — Branespace Docs` : isIndex() ? 'Branespace Docs' : 'Not found — Branespace Docs',
    description: page()?.summary ?? (isIndex()
      ? 'Current Branespace source documentation for personal use, managed hosts, Core databases, optional identity, conversations and plugin contracts.'
      : 'The requested Branespace documentation page was not found.'),
  }));
  useMainContentRouteFocus(() => location.pathname);

  return (
    <div class="app-shell">
      <SkipLink />
      <DocsHeader />
      <div class="docs-layout page-width">
        <DocsNav />
        <main class="docs-content" id="main-content" tabindex="-1">
          <Switch>
            <Match when={page()}>{(doc) => <DocArticle doc={doc()} />}</Match>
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

  return (
    <article class="doc-article">
      <div class="article-kicker">
        <span>Documentation</span>
        <AvailabilityBadge availability={props.doc.availability} />
      </div>
      <h1>{props.doc.title}</h1>
      <p class="page-lead">{props.doc.summary}</p>
      <div class={`availability-callout availability-panel-${props.doc.availability}`}>
        <strong>{availability().label}</strong>
        <span>{availability().description}</span>
      </div>
      <div class="doc-body">
        <For each={props.doc.blocks}>{(block) => <DocBlockView block={block} />}</For>
      </div>
      <aside class="authority-note">
        <strong>Documentation authority</strong>
        <p>Availability labels distinguish current behavior from future direction. Accepted architecture decisions and executable contracts govern implementation; roadmap pages do not create an API.</p>
      </aside>
    </article>
  );
}

function DocsIndex() {
  const availabilityOrder: readonly Availability[] = ['source', 'qualified-preview', 'prototype', 'planned'];

  return (
    <article class="docs-index">
      <section class="docs-hero">
        <p class="eyebrow">Documentation · source preview</p>
        <h1>Your personal operating space.<br /><span>Understand the system you run.</span></h1>
        <p class="page-lead">Start with local-first Personal use, choose a Core database, or join a private managed host. Explore conversations, profiles, tools and plugins with clear implementation, platform and release limits.</p>
        <div class="hero-actions">
          <A class="primary-button" href="/overview">Start with Branespace</A>
          <A class="secondary-button" href="/managed-hosts">Explore Managed Hosts</A>
          <A class="secondary-button" href="/storage">Choose Core storage</A>
        </div>
      </section>

      <section class="availability-legend" aria-labelledby="availability-heading">
        <div>
          <p class="eyebrow">Read the labels</p>
          <h2 id="availability-heading">Current and future stay visibly separate.</h2>
        </div>
        <div class="legend-items">
          <For each={availabilityOrder}>{(availability) => (
            <div>
              <AvailabilityBadge availability={availability} />
              <p>{AVAILABILITY[availability].description}</p>
            </div>
          )}</For>
        </div>
      </section>

      <div class="docs-index-groups">
        <For each={DOC_GROUPS}>{(group, index) => (
          <section class="docs-index-group">
            <div class="group-heading">
              <span>{String(index() + 1).padStart(2, '0')}</span>
              <div><h2>{group.title}</h2><p>{group.description}</p></div>
            </div>
            <div class="docs-index-grid">
              <For each={group.items}>{(item) => (
                <A href={`/${item.slug}`}>
                  <AvailabilityBadge availability={item.availability} compact />
                  <strong>{item.title}</strong>
                  <span>{item.summary}</span>
                  <em aria-hidden="true">Read →</em>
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
      <p class="page-lead">The topic may have moved, or it may belong to a planned surface that has not been documented yet.</p>
      <A class="primary-button" href="/">Return to documentation home</A>
    </section>
  );
}
