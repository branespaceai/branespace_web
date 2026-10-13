import { A } from '@solidjs/router';
import { CodeBlock } from '../components/CodeBlock';
import { usePageMeta } from '../lib/meta';
import { SITE } from '../config/site';

export function GetStartedPage() {
  usePageMeta(() => ({
    title: 'Get Started — branespace',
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
          digest it presents. Lifecycle and onboarding continue to use explicit local plugin
          source roots because remote package acquisition is not admitted yet.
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
      <h1>Prepare to run branespace locally.</h1>
      <p class="page-lead">Catalog browsing requires no account. Optional Registry sign-in uses an operator-configured issuer; public release and hosted ID availability are separate.</p>

      <div class="notice warning"><strong>Installation commands are intentionally withheld.</strong><p>This milestone has no authoritative version-pinned, integrity-verified public release command. Do not run copied bootstrap scripts or floating container tags from this registry. Use the release instructions published with a specific branespace release once they are available.</p></div>

      <h2>Open the local Shell</h2>
      <p>The proposed default address is:</p>
      <CodeBlock code={SITE.defaultLocalBranespaceUrl} label="Local URL" />
      <p>This registry currently supports browsing and release inspection only. Remote plugin acquisition from the website is not yet available in branespace Core.</p>

      <div class="next-links">
        <A href="/plugins">Browse registry-claimed official plugins →</A>
        <A href={SITE.docsHrefFor('/status-and-support')}>Read current availability and support →</A>
      </div>
    </section>
  );
}
