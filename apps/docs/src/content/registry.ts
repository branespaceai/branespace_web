import type { DocPage } from './types';

export const registryStatus: DocPage = {
  slug: 'registry-status',
  title: 'Registry status',
  summary: 'Browse a catalog, review a source for signed installation, or submit a plugin to a contributor-enabled registry.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'Open the official Registry in your browser to see plugins, publishers and releases. You can browse without an account or a Branespace installation. To use a Registry as an install source, open the Registries settings in your personal Core and review it there.',
    },
    { type: 'links', items: [{ label: 'Browse the official plugin catalog', href: 'https://registry.branespace.ai/plugins', description: 'Search plugins and filter by category or publisher verification.', external: true }] },
    {
      type: 'table',
      columns: ['What you want to do', 'What it requires'],
      rows: [
        ['Find and install a plugin', 'In Hotfix 4 and later, open System → Settings → Plugins Manager and choose Available. Search for the plugin and choose Review install. If several sources offer it, choose a source first.'],
        ['Confirm the installation', 'Review the release and choose Install. If asked, check the package-signing fingerprint against a trusted reference before confirming the signing root. Once installed, the plugin appears under Installed, where you can manage activation and permissions.'],
        ['Add a registry', 'Open System → Settings → Registries, choose Add registry, then Check registry. Review its identity and choose Confirm and add. Plugins Manager includes releases from your enabled sources.'],
        ['Submit your own release', 'Use the contributor portal on a registry that offers it. Sign in to its configured braneID issuer, then create a publisher profile. The current contributor workflow admits a limited declarative record profile.'],
      ],
    },
    { type: 'heading', level: 2, text: 'Optional Registry identity', id: 'registry-identity' },
    {
      type: 'paragraph',
      text: 'Registry accounts use the configured issuer and subject identifier. A consented, verified email can serve as a private contact for notifications. Publisher and reviewer access each require a separate membership.',
    },
    {
      type: 'paragraph',
      text: 'A Registry session lasts up to 15 minutes. Signing out ends that Registry session. Your braneID session has its own sign-out and recovery controls.',
    },
    {
      type: 'links',
      items: [
        { label: 'Identity and private access', href: '/identity', description: 'Sign in to the configured issuer and recover an account.' },
        { label: 'Registry read protocol', href: '/registry-protocol', description: 'Inspect a source and its signed package metadata.' },
        { label: 'Package and submit a plugin', href: '/publishing-roadmap', description: 'Prepare a source-backed package for contributor review.' },
        { label: 'Plugin lifecycle', href: '/plugin-lifecycle', description: 'Enable, review and activate an installed release.' },
      ],
    },
  ],
};

export const registryProtocol: DocPage = {
  slug: 'registry-protocol',
  title: 'Registry read protocol',
  summary: 'Inspect the discovery document, browse release metadata and confirm a trusted source before installing signed packages.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'Read these paths relative to the Registry you selected. Its health response reports catalogMetadata and acquisitionAvailable separately. When acquisition is available it also reports the rootSha256 for that source. Check the fingerprint against a trusted reference before accepting a signing root.',
    },
    {
      type: 'code',
      language: 'text',
      code: `GET /.well-known/branespace-registry.json
GET /api/registry/v1/health
GET /api/registry/v1/plugins
GET /api/registry/v1/plugins/:pluginId
GET /api/registry/v1/plugins/:pluginId/versions/:version
GET /api/registry/v1/plugins/:pluginId/versions/:version/manifest
GET /api/registry/v1/artifacts/:sha256`,
    },
    { type: 'heading', level: 2, text: 'Review and install in Core', id: 'signed-install' },
    {
      type: 'list', ordered: true,
      items: [
        'Use branespace plugin-registries list to see configured sources and recommendations. Probe contacts a source. Review the registry identity and confirm it with add before browsing its catalog.',
        'For a signed installation, use acquisition-probe and compare the signing-root digest. Use trust to confirm that digest for the exact source revision, then inspect the updated revision.',
        'Use install with the plugin ID, exact version and current source revision. Core verifies The Update Framework (TUF) metadata and the signed package target before local installation. Review activation and permissions in the normal plugin lifecycle.',
        'If the install acknowledgement is lost, inspect the source revision and use reconcile-install for that exact release. Core checks the recorded installation receipt without downloading again.',
      ],
    },
    {
      type: 'paragraph',
      text: 'These are subcommands of branespace plugin-registries. Use --help for each command’s arguments and select the same Core home throughout. Personal Core uses anonymous acquisition from a reviewed HTTPS source. A browser sign-in to the Registry grants access to that website’s account features.',
    },
  ],
};

export const publishingRoadmap: DocPage = {
  slug: 'publishing-roadmap',
  title: 'Package and submit a plugin',
  summary: 'Prepare an exact source-backed release, check its private review status and see which packages the contributor workflow can publish.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'On a contributor-enabled Registry, open /publish, sign in and create a publisher profile. The portal displays your allocated publisher ID and registry ID. Use those exact values to associate a source repository with your publisher membership.',
    },
    { type: 'heading', level: 2, text: 'Prepare a submission', id: 'submit' },
    {
      type: 'list', ordered: true,
      items: [
        'Add branespace-publisher.json with registryId and publisherId at the public GitHub repository root. Put the plugin in a dedicated directory with its plugin.json and full LICENSE.',
        'Download package-plugin.py from /tools/package-plugin.py on that Registry. Run the canonicalize command below, inspect the result, and commit the source. Make the exact commit available in the public repository.',
        'Build the .bspkg from the committed directory. In the portal, supply the package, source repository, full commit ID, plugin directory, license, description and host compatibility. Choose Submit for validation.',
      ],
    },
    {
      type: 'code',
      language: 'shell',
      code: `python3 package-plugin.py --canonicalize path/to/plugin
# Inspect and commit the canonical files before packaging.
python3 package-plugin.py path/to/plugin plugin.bspkg`,
    },
    { type: 'heading', level: 2, text: 'Read the review result', id: 'review' },
    {
      type: 'table', columns: ['Submission', 'What happens'],
      rows: [
        ['Exact record-title-v1 contract and recognized MIT license', 'The automatic path accepts only plugin.json and LICENSE matching the declared record profile. The Registry verifies the source commit, publisher claim and file inventory before approval.'],
        ['Same contract with license or notice review required', 'A separately authorized reviewer can review the license and notices. The publisher cannot approve their own submission.'],
        ['Executable or unsupported contributor plugin', 'The private validation report lists outstanding checks. The current contributor workflow blocks publication of these packages, including after human review.'],
        ['Approved', 'A separate signer rechecks the approval, content and membership before publication. Look for Published and the release entry before directing anyone to install it.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'After an interrupted upload, use Reconcile upload to check the saved object. If publication itself has an uncertain outcome, the operator can inspect its recorded receipt. Each published version identifies immutable package bytes. A change to those bytes needs a new version.',
    },
    {
      type: 'links', items: [
        { label: 'Registry status', href: '/registry-status', description: 'Check browsing, installation and publisher access for your registry.' },
        { label: 'Install a signed release', href: '/registry-protocol#signed-install', description: 'Review the signing root and select an exact version in Core.' },
      ],
    },
  ],
};
