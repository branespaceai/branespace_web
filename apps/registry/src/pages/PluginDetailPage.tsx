import { A, useParams } from '@solidjs/router';
import type { PluginDetail } from '@branespace/registry-contracts';
import { For, Show, createResource, createSignal } from 'solid-js';
import { registryApi } from '../api/client';
import { Badge } from '../components/Badge';
import { InstallDialog } from '../components/InstallDialog';
import { PluginGallery } from '../components/PluginGallery';
import { formatBytes, formatDate, shortHash } from '../lib/format';
import { usePageMeta } from '../lib/meta';
import { registryVerificationClaimLabel } from '../lib/verification';
import { SITE } from '../config/site';

export function PluginDetailPage() {
  const params = useParams<{ slug: string }>();
  const [plugin, { refetch }] = createResource(() => params.slug, (slug: string) => registryApi.getPlugin(slug));
  const currentPlugin = () => plugin.error ? undefined : plugin();
  const [installOpen, setInstallOpen] = createSignal(false);

  usePageMeta(() => ({
    title: currentPlugin() ? `${currentPlugin()!.displayName} — branespace Plugins` : 'Plugin — branespace',
    description: currentPlugin()?.summary ?? 'Plugin detail from the branespace registry.',
  }));

  return (
    <Show
      when={currentPlugin()}
      fallback={plugin.error
        ? <section class="empty-state page-width" role="alert"><h1>Plugin details could not be loaded</h1><button type="button" class="secondary-button" onClick={() => refetch()}>Try again</button></section>
        : plugin.loading ? <div class="loading-panel page-width">Loading plugin…</div> : <section class="empty-state page-width"><h1>Plugin not found</h1><A href="/plugins">Return to registry</A></section>}
    >
      {(item: () => PluginDetail) => (
        <>
          <section class="plugin-detail-shell page-width">
            <div class="plugin-detail-hero">
              <div class="plugin-detail-title">
                <img src={item().iconUrl} alt="" width="82" height="82" />
                <div>
                  <div class="plugin-badges">
                    <Badge tone={item().verification === 'official' ? 'official' : item().verification === 'verified' ? 'verified' : 'neutral'}>
                      {registryVerificationClaimLabel(item().verification)}
                    </Badge>
                    <Badge tone={item().releaseChannel === 'stable' ? 'success' : 'warning'}>{item().releaseChannel}</Badge>
                  </div>
                  <h1>{item().displayName}</h1>
                  <p class="plugin-id">{item().id}</p>
                  <p class="page-lead">{item().summary}</p>
                  <p class="publisher-line">by <A href={`/publishers/${item().publisher.slug}`}>{item().publisher.displayName}</A></p>
                </div>
              </div>
              <div class="plugin-detail-actions">
                <button type="button" class="primary-button install-primary" onClick={() => setInstallOpen(true)}>Installation status</button>
                <Show when={item().sourceRepositoryUrl}>{(url: () => string) => <a class="secondary-button" href={url()} target="_blank" rel="noopener noreferrer">Source ↗</a>}</Show>
                <span>v{item().currentVersion} · {item().licenseSpdx}</span>
              </div>
            </div>

            <PluginGallery screenshots={item().screenshots} name={item().displayName} />

            <div class="plugin-detail-layout">
              <article class="plugin-main-content">
                <h2>About this plugin</h2>
                <For each={item().description.split('\n\n')}>{(paragraph) => <p>{paragraph}</p>}</For>

                <h2>Contributions</h2>
                <div class="contribution-grid">
                  <For each={item().contributions}>{(contribution) => (
                    <div><strong>{contribution.count}</strong><span>{contribution.label}</span><code>{contribution.kind}</code></div>
                  )}</For>
                </div>

                <h2>Permissions and trust</h2>
                <p class="section-intro">Review execution mode and requested capabilities while inspecting this release. Remote plugin installation is not yet available.</p>
                <div class="permission-list">
                  <For each={item().permissions}>{(permission) => (
                    <div class="permission-row">
                      <div><Badge tone={permission.risk === 'high' ? 'danger' : permission.risk === 'medium' ? 'warning' : 'neutral'}>{permission.risk}</Badge></div>
                      <div><h3>{permission.title}</h3><code>{permission.id}</code><p>{permission.description}</p></div>
                    </div>
                  )}</For>
                </div>

                <h2>Versions</h2>
                <div class="version-list">
                  <For each={item().versions}>{(version) => (
                    <article>
                      <div><h3>{version.version}</h3><Badge tone={version.status === 'published' ? 'success' : 'warning'}>{version.status === 'published' ? 'Listed' : version.status}</Badge></div>
                      <p>{version.changelog}</p>
                      <dl>
                        <div><dt>Listed</dt><dd>{formatDate(version.publishedAt)}</dd></div>
                        <div><dt>Package</dt><dd>{formatBytes(version.artifactSizeBytes)}</dd></div>
                        <div><dt>SHA-256</dt><dd><code title={version.artifactSha256}>{shortHash(version.artifactSha256, 18)}</code></dd></div>
                        <div><dt>Signature</dt><dd>{version.signatureStatus}</dd></div>
                      </dl>
                    </article>
                  )}</For>
                </div>
              </article>

              <aside class="plugin-sidebar">
                <section>
                  <h2>Compatibility</h2>
                  <dl>
                    <div><dt>Kernel</dt><dd>{item().compatibility.kernel}</dd></div>
                    <div><dt>Frontend SDK</dt><dd>{item().compatibility.frontendSdk ?? '—'}</dd></div>
                    <div><dt>Backend SDK</dt><dd>{item().compatibility.backendSdk ?? '—'}</dd></div>
                    <div><dt>Platforms</dt><dd>{item().compatibility.platforms.join(', ')}</dd></div>
                  </dl>
                </section>
                <section>
                  <h2>Execution</h2>
                  <p><Badge tone={item().trustMode === 'trusted-native' ? 'warning' : 'neutral'}>Registry claim · {item().trustMode}</Badge></p>
                  <p>{item().trustMode === 'trusted-native' ? 'The registry claims this release runs native code in the local branespace process or Shell realm.' : item().trustMode === 'sandbox-only' ? 'The registry claims this release runs through a mediated sandbox host.' : 'The registry claims this release contributes backend capabilities without a native frontend.'}</p>
                </section>
                <section>
                  <h2>Links</h2>
                  <A href={item().documentationUrl ?? SITE.docsHrefFor('/plugins')}>Documentation</A>
                  <Show when={item().sourceRepositoryUrl}>{(url: () => string) => <a href={url()} target="_blank" rel="noopener noreferrer">Source repository ↗</a>}</Show>
                  <a href={`/api/registry/v1/plugins/${encodeURIComponent(item().id)}/versions/${encodeURIComponent(item().currentVersion)}`} target="_blank" rel="noopener noreferrer">Release descriptor ↗</a>
                  <a href={`/api/registry/v1/plugins/${encodeURIComponent(item().id)}/versions/${encodeURIComponent(item().currentVersion)}/manifest`} target="_blank" rel="noopener noreferrer">Manifest ↗</a>
                </section>
                <Show when={item().dependencies.length > 0}>
                  <section>
                    <h2>Dependencies</h2>
                    <For each={item().dependencies}>{(dependency) => <p><code>{dependency.pluginId}</code><br />{dependency.versionRange}{dependency.optional ? ' · optional' : ''}</p>}</For>
                  </section>
                </Show>
              </aside>
            </div>
          </section>
          <InstallDialog plugin={item()} open={installOpen()} onClose={() => setInstallOpen(false)} />
        </>
      )}
    </Show>
  );
}
