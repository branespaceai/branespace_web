import { A } from '@solidjs/router';
import { CodeBlock } from '../components/CodeBlock';
import { usePageMeta } from '../lib/meta';
import { SITE } from '../config/site';

export function PublishPage() {
  usePageMeta(() => ({
    title: 'Publish a plugin — branespace',
    description: 'Planned publisher workflow for the official branespace registry.',
  }));

  return (
    <section class="content-page page-width narrow-page">
      <p class="eyebrow">Publisher console · Phase 2</p>
      <h1>Publish into the official registry.</h1>
      <p class="page-lead">The public read-only registry is implemented first. Optional braneID sign-in is available when configured. Publishing permissions, signing, automated scanning and moderation remain disabled.</p>
      <div class="notice warning"><strong>Publishing is currently limited to official plugins.</strong><p>Official releases use authenticated publication with signed, immutable packages. Community publisher enrollment is not open yet. A Registry sign-in does not grant publisher or namespace authority.</p></div>

      <h2>Planned workflow</h2>
      <ol class="numbered-flow">
        <li><strong>Authenticate</strong><span>Sign in with braneID; publishing requires a separate authorized relationship.</span></li>
        <li><strong>Claim a publisher namespace</strong><span>Prove source-repository and organization ownership.</span></li>
        <li><strong>Upload an immutable .bspkg</strong><span>The registry computes its digest immediately.</span></li>
        <li><strong>Validate and scan</strong><span>Manifest, archive paths, permissions, compatibility, source, license and SBOM.</span></li>
        <li><strong>Review and sign</strong><span>Automated checks plus initial human moderation.</span></li>
        <li><strong>Publish</strong><span>The immutable version becomes discoverable through the read API.</span></li>
      </ol>

      <CodeBlock code="draft → uploaded → validating → pending-review → approved → published" label="Release state" />
      <button type="button" class="primary-button" disabled>Publishing is not enabled</button>
      <p><A href={SITE.docsHrefFor('/publishing-roadmap')}>Read the publishing roadmap →</A></p>
    </section>
  );
}
