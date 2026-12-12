import { A } from '@solidjs/router';
import { Show, createResource } from 'solid-js';
import { registryApi } from '../api/client';
import { CodeBlock } from '../components/CodeBlock';
import { usePageMeta } from '../lib/meta';
import { SITE } from '../config/site';

function PluginInstallationSteps() {
  return <>
    <h1>Install a plugin in Branespace</h1>
    <p class="page-lead">Use the Plugins Manager in your Branespace Web Shell.</p>
    <ol>
      <li>Open <strong>System → Settings → Plugins Manager</strong>. If you’re in <strong>All settings</strong>, select the <strong>Plugins</strong> tab.</li>
      <li>Search for the plugin by name or ID. Open its card and review the release. If several registries offer it, choose the source you want.</li>
      <li>If the Shell asks you to trust the registry, check its package signing root and confirm that the fingerprint matches the one published by the registry. Choose <strong>Install</strong>.</li>
      <li>Under <strong>Installed</strong>, select the plugin and choose <strong>Enable</strong>. Complete any setup it requests, then choose <strong>Activate</strong> when available.</li>
    </ol>
  </>;
}

export function GetStartedPage() {
  const [acquisition] = createResource(() => registryApi.getAcquisitionStatus());
  usePageMeta(() => ({
    title: 'Install a plugin - Branespace Registry',
    description: 'Find, install, enable and activate a plugin in the Branespace Web Shell.',
  }));

  if (SITE.isDevelopment) {
    return (
      <section class="content-page page-width narrow-page" id="local-development">
        <PluginInstallationSteps />
        <h2>Set up a local development environment</h2>
        <p>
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
      <PluginInstallationSteps />
      <p>To create a workspace first, <a href={`${SITE.siteOrigin}/get-started`}>install Branespace</a> and select <strong>Set up Branespace</strong> in the app.</p>

      <h2 id="registry-setup">Connect this registry</h2>
      <p>If the plugin is missing from search, check that this registry is enabled in your Shell.</p>
      <ol>
        <li>In the Web Shell, open <strong>System → Settings → Registries</strong>.</li>
        <li>If the registry is missing, add the URL below and confirm the identity shown by Core. If it’s disabled, enable it.</li>
        <li>Return to <strong>Plugins Manager</strong> and search again. When prompted, compare the signing root with the fingerprint below.</li>
      </ol>
      <CodeBlock code={SITE.registryOrigin} label="Registry URL" />
      <Show when={!acquisition.error && acquisition()?.acquisitionAvailable && acquisition()?.rootSha256}
        fallback={<p role="status">Package signing status is currently unavailable. Try this page again before confirming a new registry.</p>}>
        <CodeBlock code={acquisition()?.rootSha256 ?? ''} label="Package signing root · SHA-256" />
      </Show>
      <p>Core checks signatures, freshness, compatibility and every package file before installation.</p>
      <h2>Use the CLI</h2>
      <p>After adding the source, get its ID and latest revision from <code>branespace plugin-registries list</code>. Use the verified fingerprint above for <code>ROOT_SHA256</code>.</p>
      <CodeBlock label="Confirm package authority" code={`branespace plugin-registries acquisition-probe SOURCE_ID --expected-revision SOURCE_REVISION
branespace plugin-registries trust SOURCE_ID --expected-revision SOURCE_REVISION --expected-root-sha256 ROOT_SHA256
branespace plugin-registries inspect SOURCE_ID`} />
      <p>Use the source revision returned after confirming trust, along with the plugin ID and version from its registry page.</p>
      <CodeBlock label="Install the release" code="branespace plugin-registries install SOURCE_ID PLUGIN_ID --version VERSION --expected-revision SOURCE_REVISION" />
      <p>Core leaves the plugin disabled and keeps your selected database. Open it in Plugins Manager when you’re ready to enable and activate it.</p>

      <div class="next-links">
        <A href="/plugins">Browse plugins →</A>
        <A href={SITE.docsHrefFor('/status-and-support')}>Read current availability and support →</A>
      </div>
    </section>
  );
}
