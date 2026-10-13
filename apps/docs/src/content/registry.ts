import type { DocPage } from './types';

export const registryStatus: DocPage = {
  slug: 'registry-status',
  title: 'Registry status',
  summary: 'Read-only catalog browsing and optional private sign-in exist; remote package installation and publishing remain unavailable.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'The Registry application exposes anonymous metadata browsing. Core can explicitly probe a registry, record its reviewed identity, enable the source and browse its catalog. A recommendation does not contact or trust the service. These source implementations do not establish a live public service or a release-qualified package channel.',
    },
    {
      type: 'table',
      columns: ['Implemented in source', 'Remaining boundary'],
      rows: [
        ['Explicit registry probe, identity review and catalog browsing', 'No remote package acquisition or .bspkg ingestion in Core.'],
        ['Local source roots and closed plugin.json discovery', 'Runtime installation uses compatible files already present in an explicit local catalog.'],
        ['Local install, enable, preflight and activate lifecycle', 'Catalog metadata and a website button cannot grant install, selection or permission authority.'],
        ['Optional OIDC sign-in to one configured braneID issuer', 'Sign-in grants no publisher, namespace, release, Core or device authority.'],
        ['Read-only release metadata and artifact routes', 'Authenticated publisher writes return 501; broad publishing, signing and moderation remain future work.'],
      ],
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'Keep source and distribution manifests distinct',
      text: 'Core discovers inert plugin.json source manifests. The Registry models distribution metadata and package descriptors separately. Neither a catalog record nor its distribution manifest replaces the accepted Core runtime contract.',
    },
    { type: 'heading', level: 2, text: 'Optional Registry identity', id: 'registry-identity' },
    {
      type: 'paragraph',
      text: 'A private Registry can use the independently configured ID application. It has no password database, receives no ID or Core database credential and never links accounts by email. The current integration uses oauth4webapi 3.8.8 for authorization code, S256 PKCE, state, nonce and issuer verification. Only the exact issuer plus subject identifies the account.',
    },
    {
      type: 'paragraph',
      text: 'Registry sessions last 15 minutes and are independently owned. Logout ends that Registry session; it does not end the ID session. ID account recovery or revocation is not promised to revoke an already-issued Registry session immediately. Public catalog access remains anonymous when sign-in is disabled or unavailable.',
    },
    {
      type: 'links',
      items: [
        { label: 'Identity and private access', href: '/identity', description: 'Review operator-provisioned accounts, runtime choices and recovery limits.' },
        { label: 'Registry read protocol', href: '/registry-protocol', description: 'Distinguish metadata routes from package-install authority.' },
        { label: 'Local plugin lifecycle', href: '/plugin-lifecycle', description: 'Use exact compatible source releases through normal admission.' },
      ],
    },
  ],
};

export const registryProtocol: DocPage = {
  slug: 'registry-protocol',
  title: 'Registry read protocol',
  summary: 'Current discovery and catalog reads are separate from future package acquisition and publishing.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Source behavior, not hosted availability',
      text: 'The Registry implements the following read routes. Core consumes the explicitly reviewed metadata source through its registry integration; this does not admit remote acquisition. The intended registry.branespace.ai origin is not evidence that a public service or current packages are available.',
    },
    {
      type: 'code',
      language: 'text',
      code: `GET /.well-known/branespace-registry.json
GET /api/registry/v1/health
GET /api/registry/v1/plugins
GET /api/registry/v1/plugins/:pluginId
GET /api/registry/v1/plugins/:pluginId/versions/:version
GET /api/registry/v1/artifacts/:sha256`,
    },
    {
      type: 'paragraph',
      text: 'In Core, plugin-registries list shows configured sources and uncontacted recommendations. Probe is an explicit network operation. Review the presented registry identity digest and key fingerprints before add or replace; catalog reads use an enabled source. Use each command’s --help for its required confirmation fields. The Shell uses Core’s bounded proxy rather than contacting arbitrary registry origins directly.',
    },
    {
      type: 'list',
      items: [
        'Health reports metadata availability separately from acquisitionAvailable: false.',
        'Published artifact identity and digests do not by themselves establish trusted authorship, compatibility or permission to execute.',
        'Core remains the authority for installation, activation, selection and operation permissions.',
        'Private registry configuration and optional Registry sign-in are separate from the default personal installation. Signing in does not enable catalog credentials or remote acquisition in Core’s anonymous-browsing profile.',
      ],
    },
  ],
};

export const publishingRoadmap: DocPage = {
  slug: 'publishing-roadmap',
  title: 'Packaging and publishing roadmap',
  summary: 'Future immutable plugin releases, publisher authority, validation, moderation and self-hosted distribution.',
  availability: 'planned',
  blocks: [
    {
      type: 'note',
      tone: 'warning',
      title: 'Publishing is not enabled',
      text: 'Optional ID authentication exists, but publisher memberships, namespace claims and release admission are not implemented by that slice. The publisher API rejects writes. No public upload, signing, moderation or Core package-install service is claimed.',
    },
    {
      type: 'code',
      language: 'text',
      code: `draft -> uploaded -> validating -> needs changes
      -> pending review -> approved -> published
      -> quarantined / yanked`,
    },
    {
      type: 'list',
      items: [
        'Deterministic package construction and a source/dependency inventory.',
        'Immutable content-addressed artifacts and release descriptors.',
        'Explicit publisher authority, license decisions and key-rotation policy.',
        'Schema, security, permission and compatibility checks with bounded claims.',
        'Moderation plus transparent quarantine and appeal records.',
        'A Core-side install-intent protocol that never gives the website a privileged local token.',
        'Authenticated trust roots and explicit review of private or self-hosted registries.',
      ],
    },
    {
      type: 'paragraph',
      text: 'This is a roadmap, not a public release instruction. Personal use stays independent of identity and the official Registry. Public publication and hosted operations require their own reviewed release and deployment decisions.',
    },
  ],
};
