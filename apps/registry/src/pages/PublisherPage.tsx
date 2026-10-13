import { A, useParams } from '@solidjs/router';
import { For, Show, createResource } from 'solid-js';
import { registryApi } from '../api/client';
import type { PublisherResponse } from '../api/client';
import { Badge } from '../components/Badge';
import { PluginCard } from '../components/PluginCard';
import { usePageMeta } from '../lib/meta';
import { registryVerificationClaimLabel } from '../lib/verification';

export function PublisherPage() {
  const params = useParams<{ slug: string }>();
  const [data, { refetch }] = createResource(() => params.slug, (slug: string) => registryApi.getPublisher(slug));

  usePageMeta(() => ({
    title: !data.error && data() ? `${data()!.publisher.displayName} — branespace Publisher` : 'Publisher — branespace',
    description: (!data.error && data()?.publisher.description) || 'Publisher profile in the branespace Registry.',
  }));

  return (
    <Show when={!data.error && data()} fallback={data.error
      ? <section class="empty-state page-width" role="alert"><h1>Publisher details are unavailable.</h1><p>Try again to load this profile.</p><button class="secondary-button" type="button" onClick={() => refetch()}>Try again</button><A class="text-button" href="/plugins">Browse plugins</A></section>
      : data.loading ? <div class="loading-panel page-width" role="status">Loading publisher…</div>
        : <section class="empty-state page-width"><h1>Publisher not found.</h1><A class="secondary-button" href="/plugins">Browse plugins</A></section>}>
      {(result: () => PublisherResponse) => (
        <section class="publisher-page page-width">
          <div class="publisher-hero">
            <p class="eyebrow">Plugin publisher</p>
            <h1>{result().publisher.displayName}</h1>
            <p class="page-lead">{result().publisher.description}</p>
            <Badge tone={result().publisher.verification === 'official' ? 'official' : result().publisher.verification === 'verified' ? 'verified' : 'neutral'}>{registryVerificationClaimLabel(result().publisher.verification)}</Badge>
            <div class="publisher-links">
              <Show when={result().publisher.websiteUrl}>{(url: () => string) => <a href={url()} target="_blank" rel="noopener noreferrer">Website ↗</a>}</Show>
              <Show when={result().publisher.sourceProfileUrl}>{(url: () => string) => <a href={url()} target="_blank" rel="noopener noreferrer">Source profile ↗</a>}</Show>
            </div>
          </div>
          <div class="section-heading"><div><h2>Plugins</h2><p>{result().plugins.length} listed plugins</p></div><A href="/plugins">Browse all →</A></div>
          <Show when={result().plugins.length === 0}><div class="empty-state"><h2>No public plugins yet.</h2><p>This publisher has no plugins listed in the current catalog.</p></div></Show>
          <div class="plugin-grid"><For each={result().plugins}>{(plugin) => <PluginCard plugin={plugin} />}</For></div>
        </section>
      )}
    </Show>
  );
}
