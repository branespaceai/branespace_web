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
  const [data] = createResource(() => params.slug, (slug: string) => registryApi.getPublisher(slug));

  usePageMeta(() => ({
    title: data() ? `${data()!.publisher.displayName} — branespace Publisher` : 'Publisher — branespace',
    description: data()?.publisher.description ?? 'Publisher profile in the official branespace registry.',
  }));

  return (
    <Show when={data()} fallback={<div class="loading-panel page-width">Loading publisher…</div>}>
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
          <div class="section-heading"><div><h2>Published plugins</h2><p>{result().plugins.length} visible releases</p></div><A href="/plugins">Browse all →</A></div>
          <div class="plugin-grid"><For each={result().plugins}>{(plugin) => <PluginCard plugin={plugin} />}</For></div>
        </section>
      )}
    </Show>
  );
}
