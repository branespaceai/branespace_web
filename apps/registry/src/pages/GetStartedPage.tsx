import { A } from '@solidjs/router';
import { Show, createResource } from 'solid-js';
import { registryApi } from '../api/client';
import { CodeBlock } from '../components/CodeBlock';
import { usePageMeta } from '../lib/meta';
import { SITE } from '../config/site';

export function GetStartedPage() {
  const [acquisition] = createResource(() => registryApi.getAcquisitionStatus());
  usePageMeta(() => ({
    title: 'Get Started - branespace',
    description: 'Review the current branespace launch and installation status.',
  }));

  if (SITE.isDevelopment) {
    return (
      <section class="content-page page-width narrow-page" id="local-development">
        <p class="eyebrow">Local development</p>
        <h1>Run the Registry, Core, and Shell as separate local processes.</h1>
        <p class="page-lead">
          The Registry on port 5179 provides metadata. CLI use needs no Core HTTP server or
          browser. The Web Shell additionally needs Core on port 8774 and the Shell on port 5173.
        </p>

        <h2>CLI-only workflow</h2>
        <p>From the branespace Core repository:</p>
        <CodeBlock
          label="Core terminal"
          code={`export BRANESPACE_LOCAL_HOME=/tmp/branespace-dev
export BRANESPACE_DEVELOPMENT_MODE=1
export BRANESPACE_DEVELOPMENT_REGISTRY_URL=http://127.0.0.1:5179

branespace init --home "$BRANESPACE_LOCAL_HOME"
branespace plugin-registries list --home "$BRANESPACE_LOCAL_HOME"`}
        />
        <p>
          Probe and explicitly add the local Registry using the exact registry id and identity
          digest it presents. Local HTTP registries support browsing. Package acquisition requires
          an HTTPS registry and separate confirmation of its package signing root.
        </p>

        <h2>Web Shell workflow</h2>
        <p>Start the Shell development server from the Core repository:</p>
        <CodeBlock
          label="Shell terminal"
          code="BRANESPACE_API_TARGET=http://127.0.0.1:8774 npm --prefix shell/web run dev"
        />
        <p>Then start Core in another terminal:</p>
        <CodeBlock
          label="Core terminal"
          code={`export BRANESPACE_LOCAL_HOME=/tmp/branespace-dev
export BRANESPACE_DEVELOPMENT_MODE=1
export BRANESPACE_DEVELOPMENT_REGISTRY_URL=http://127.0.0.1:5179

branespace serve \\
  --home "$BRANESPACE_LOCAL_HOME" \\
  --plugin-source-root plugins \\
  --plugin-source-root ../branespace_plugins \\
  --host 127.0.0.1 \\
  --port 8774 \\
  --shell-url http://127.0.0.1:5173/`}
        />
        <p>
          Open the one-time <strong>Trusted Web Shell launch URL</strong> printed by Core in a
          fresh browser tab. Do not paste it into an already-loaded plain Shell tab: a fragment-only
          navigation does not reload the bootstrap. An unpaired browser cannot manage the home. After explicit pairing, that browser profile
          can reopen the same Shell origin and recover its authorized session across Core restarts.
        </p>

        <div class="next-links">
          <a href={SITE.localShellOrigin}>Open the Shell after both processes are running →</a>
          <A href="/plugins">Browse local Registry metadata →</A>
          <A href={SITE.docsHrefFor()}>Local documentation process →</A>
        </div>
      </section>
    );
  }

  return (
    <section class="content-page page-width narrow-page">
      <p class="eyebrow">Get Started</p>
      <h1>Install plugins into your Branespace.</h1>
      <p class="page-lead">Catalog browsing requires no account. Optional Registry sign-in uses an operator-configured issuer; public release and hosted ID availability are separate.</p>

      <p>Use the current development version of Core with registry installation support. A qualified public macOS distribution is still being prepared.</p>
      <h2>Connect this registry</h2>
      <ol>
        <li>Open your trusted local Shell and go to System → Registries.</li>
        <li>Add the registry URL below and confirm the identity shown by Core.</li>
        <li>Browse its catalog, check the package signing root, and confirm the fingerprint below.</li>
        <li>Open a plugin and choose Install. Enable and configure it when you are ready.</li>
      </ol>
      <CodeBlock code={SITE.registryOrigin} label="Registry URL" />
      <Show when={!acquisition.error && acquisition()?.acquisitionAvailable && acquisition()?.rootSha256}
        fallback={<p role="status">Package signing status is currently unavailable. Try this page again before confirming a new registry.</p>}>
        <CodeBlock code={acquisition()?.rootSha256 ?? ''} label="Package signing root · SHA-256" />
      </Show>
      <p>Core checks signatures, freshness, compatibility and every package file before installation. Existing registry browsing consent does not automatically trust package code.</p>
      <h2>Use the CLI</h2>
      <p>After adding the source, use its ID and latest revision from <code>branespace plugin-registries list</code>. Replace the capitalized placeholders with those values.</p>
      <CodeBlock label="Confirm package authority" code={`branespace plugin-registries acquisition-probe SOURCE_ID --expected-revision SOURCE_REVISION
branespace plugin-registries trust SOURCE_ID --expected-revision SOURCE_REVISION --expected-root-sha256 ROOT_SHA256
branespace plugin-registries inspect SOURCE_ID`} />
      <p>Each plugin page supplies its exact versioned installation command. Use the new source revision returned after trust or installation. Core leaves installed plugins disabled and keeps your selected database.</p>

      <div class="next-links">
        <A href="/plugins">Browse registry-claimed official plugins →</A>
        <A href={SITE.docsHrefFor('/status-and-support')}>Read current availability and support →</A>
      </div>
    </section>
  );
}
