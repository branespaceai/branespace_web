import { A, useParams } from '@solidjs/router';
import type { PluginDetail } from '@branespace/registry-contracts';
import { For, Show, createResource } from 'solid-js';
import { registryApi } from '../api/client';
import { architectureLabel, publishedArchitectures } from '../api/published-architectures';
import { Badge } from '../components/Badge';
import { CodeBlock } from '../components/CodeBlock';
import { PluginGallery } from '../components/PluginGallery';
import { RegistryIcon } from '../components/RegistryIcon';
import { catalogSearch } from '../lib/catalog-query';
import { formatBytes, formatDate, shortHash } from '../lib/format';
import { usePageMeta } from '../lib/meta';
import { registryVerificationClaimLabel } from '../lib/verification';
import './PluginDetailPage.css';

export function PluginDetailPage() {
  const params = useParams<{ slug: string }>();
  const [plugin, { refetch }] = createResource(() => params.slug, (slug) => registryApi.getPlugin(slug));
  const currentPlugin = () => plugin.error || plugin.loading ? undefined : plugin();
  const [architectures] = createResource(currentPlugin, item => publishedArchitectures(item));
  usePageMeta(() => ({
    title: currentPlugin() ? `${currentPlugin()!.displayName}: branespace registry` : 'Plugin: branespace registry',
    description: currentPlugin()?.summary ?? 'Explore plugin capabilities, permissions and releases.',
  }));

  return (
    <Show when={currentPlugin()} fallback={plugin.error
      ? <section class="empty-state page-width" role="alert"><h1>Plugin details are unavailable.</h1><p>Try again to load this release.</p><button type="button" class="secondary-button" onClick={() => refetch()}>Try again</button><A class="text-button" href="/plugins">Browse plugins</A></section>
      : plugin.loading ? <div class="loading-panel page-width" role="status">Loading plugin…</div>
        : <section class="empty-state page-width"><RegistryIcon name="package" /><h1>Plugin not found.</h1><p>This plugin may have moved or is no longer publicly listed.</p><A class="secondary-button" href="/plugins">Browse plugins</A></section>}>
      {(item: () => PluginDetail) => (
        <section class="plugin-detail-shell page-width">
          <nav class="detail-breadcrumb" aria-label="Breadcrumb"><A href="/plugins">Plugins</A><span aria-hidden="true">/</span><A href={`/publishers/${item().publisher.slug}`}>{item().publisher.displayName}</A><span aria-hidden="true">/</span><span>{item().displayName}</span></nav>
          <header class="plugin-detail-hero">
            <img src={item().iconUrl} alt="" width="64" height="64" />
            <div>
              <div class="plugin-badges"><Badge tone={item().verification === 'official' ? 'official' : item().verification === 'verified' ? 'verified' : 'neutral'}>{registryVerificationClaimLabel(item().verification)}</Badge><Badge tone={item().releaseChannel === 'stable' ? 'success' : 'warning'}>{item().releaseChannel}</Badge></div>
              <h1>{item().displayName}</h1>
              <p class="page-lead">{item().summary}</p>
              <p class="publisher-line">By <A href={`/publishers/${item().publisher.slug}`}>@{item().publisher.slug}</A><span>·</span><code class="plugin-id">{item().id}</code></p>
            </div>
          </header>
          <div class="detail-categories"><For each={item().categories}>{(category) => <A href={`/plugins${catalogSearch({ category })}`}>{category}</A>}</For></div>
          <div class="plugin-detail-layout">
            <div class="plugin-main-content">
              <nav class="detail-nav" aria-label="Plugin sections"><a href="#overview">Overview</a><a href="#permissions">Permissions <span>{item().permissions.length}</span></a><a href="#versions">Versions <span>{item().versions.length}</span></a></nav>
              <section id="overview" class="detail-section">
                <h2>About this plugin</h2>
                <For each={item().description.split('\n\n')}>{(paragraph) => <p>{paragraph}</p>}</For>
                <Show when={item().contributions.length > 0}>
                  <h3>What it brings to your space</h3>
                  <div class="contribution-grid"><For each={item().contributions}>{(contribution) => <div><strong>{contribution.count}</strong><span>{contribution.label}</span><code>{contribution.kind}</code></div>}</For></div>
                </Show>
                <Show when={item().screenshots.length > 0}><PluginGallery screenshots={item().screenshots} name={item().displayName} /></Show>
              </section>
              <section id="permissions" class="detail-section">
                <h2>Permissions & execution</h2>
                <p>Review the capabilities this plugin requests. Registry descriptions do not grant permission to run on your instance.</p>
                <div class="execution-note"><Badge tone="neutral">Registry claim · {item().trustMode}</Badge><p>{item().trustMode === 'trusted-native' ? 'This release declares native execution in the local branespace process or Shell.' : item().trustMode === 'sandbox-only' ? 'This release declares execution through a mediated sandbox host.' : 'This release declares backend capabilities without a native frontend.'}</p></div>
                <div class="permission-list"><For each={item().permissions}>{(permission) => <article class="permission-row"><Badge tone={permission.risk === 'high' ? 'danger' : permission.risk === 'medium' ? 'warning' : 'neutral'}>{permission.risk}</Badge><div><h3>{permission.title}</h3><code>{permission.id}</code><p>{permission.description}</p></div></article>}</For></div>
                <Show when={item().permissions.length === 0}><p>No requested permissions are listed in this release’s metadata.</p></Show>
              </section>
              <section id="versions" class="detail-section">
                <h2>Version history</h2>
                <div class="version-list"><For each={item().versions}>{(version) => <article><header><h3>v{version.version}</h3><Badge tone={version.status === 'published' ? 'success' : 'warning'}>{version.status === 'published' ? (version.signatureStatus === 'registry-signed' ? 'Packaged' : 'Listed') : version.status}</Badge><time dateTime={version.publishedAt}>{formatDate(version.publishedAt)}</time></header><p>{version.changelog}</p><dl><div><dt>Package size</dt><dd>{formatBytes(version.artifactSizeBytes)}</dd></div><div><dt>SHA-256</dt><dd><code title={version.artifactSha256}>{shortHash(version.artifactSha256, 18)}</code></dd></div><div><dt>Signature status</dt><dd>{version.signatureStatus}</dd></div></dl></article>}</For></div>
              </section>
            </div>
            <aside class="plugin-sidebar" aria-label="Release information">
              <section class="release-availability"><RegistryIcon name="package" /><h2>Install this plugin</h2><p>In your Branespace Shell, open System → Registries, add this registry, and confirm its signing root. Browse the catalog and choose Install.</p><p>Installation keeps the plugin disabled until you enable it.</p><A class="secondary-button" href="/get-started">Installation guide <RegistryIcon name="arrow" /></A><CodeBlock label="After trusting the registry" code={`branespace plugin-registries install SOURCE_ID ${item().id} --version ${item().currentVersion} --expected-revision SOURCE_REVISION`} /></section>
              <section><h2>Release details</h2><dl><div><dt>Current version</dt><dd>v{item().currentVersion}</dd></div><div><dt>Last updated</dt><dd><time dateTime={item().updatedAt}>{formatDate(item().updatedAt)}</time></dd></div><div><dt>License</dt><dd>{item().licenseSpdx}</dd></div></dl></section>
              <section><h2>Compatibility</h2><dl>
                <div><dt>Kernel</dt><dd>{item().compatibility.kernel}</dd></div>
                <Show when={item().compatibility.frontendSdk}><div><dt>Frontend SDK</dt><dd>{item().compatibility.frontendSdk}</dd></div></Show>
                <Show when={item().compatibility.backendSdk}><div><dt>Backend SDK</dt><dd>{item().compatibility.backendSdk}</dd></div></Show>
                <div><dt>Platforms</dt><dd>{item().compatibility.platforms.map(platform => ({ darwin: 'macOS', linux: 'Linux', win32: 'Windows' }[platform] ?? platform)).join(', ')}</dd></div>
                <Show when={!architectures.loading && architectures()}>
                  {values => <div><dt>CPU architectures</dt><dd>{values().map(arch => architectureLabel(arch, item().compatibility.platforms)).join(', ')}</dd></div>}
                </Show>
              </dl></section>
              <section class="release-links"><h2>Inspect the source</h2><Show when={item().sourceRepositoryUrl}>{(url) => <a href={url()} target="_blank" rel="noopener noreferrer">Source repository ↗</a>}</Show><a href={`/api/registry/v1/plugins/${encodeURIComponent(item().id)}/versions/${encodeURIComponent(item().currentVersion)}`} target="_blank" rel="noopener noreferrer">Release descriptor ↗</a><a href={`/api/registry/v1/plugins/${encodeURIComponent(item().id)}/versions/${encodeURIComponent(item().currentVersion)}/manifest`} target="_blank" rel="noopener noreferrer">Manifest ↗</a></section>
              <Show when={item().dependencies.length > 0}><section><h2>Dependencies</h2><For each={item().dependencies}>{(dependency) => <p><code>{dependency.pluginId}</code><br />{dependency.versionRange}{dependency.optional ? ' · optional' : ''}</p>}</For></section></Show>
            </aside>
          </div>
        </section>
      )}
    </Show>
  );
}
