import type { DocPage } from './types';

export const security: DocPage = {
  slug: 'security',
  title: 'Security and trust',
  summary: 'Capabilities and approvals reduce ambient authority, but current plugins are still trusted same-user code.',
  availability: 'source',
  blocks: [
    {
      type: 'table',
      columns: ['Boundary', 'Rule'],
      rows: [
        ['Capabilities', 'Effects go through registered contracts and host policy; caller labels cannot lower contract risk.'],
        ['Permissions', 'Destructive, external, financial, privileged, privacy-sensitive, and physical effects require policy-defined authority.'],
        ['Secrets', 'Store references, not values, in Branespace settings. Keep values out of prompts, URLs, logs, fixtures, snapshots, and evidence.'],
        ['Models', 'Provider selection is a data-egress decision. Send only the minimum content required.'],
        ['MCP tools', 'Source, client, catalog, tool, model, and connection bindings remain exact. Remote descriptions, annotations, and results cannot grant authority or lower risk.'],
        ['Remembered approvals', 'A request approval ends with the current prompt and covers the displayed tool or listed tools on one connection. A saved conversation or Profile approval covers one exact MCP tool and connection. Revoking it prevents future use.'],
        ['OAuth', 'Credentials stay in the OS vault; settings carry references. Metadata discovery and service authorization require separate reviews. Refresh and local reconciliation never authorize automatic replay of an uncertain external effect.'],
        ['Relevance', 'Query content and derived query vectors are separate sensitive disclosures. Routes, destinations, egress, and grants remain exact; scores are not universal confidence.'],
        ['Skills', 'Enabled skill instructions may be disclosed to the selected model under Run authority. Importing or reading scripts does not execute them; allowed-tools metadata grants no tool or credential access.'],
        ['Contextual feedback', 'Personal assessments are durable Core-owned user facts. Providers interpret authorized snapshots; a vote never overrides source eligibility, version checks or permissions.'],
        ['Computer', 'Cancellation cannot prove an already dispatched effect stopped; outcome_unknown must not be retried automatically.'],
        ['Personal HTTP', 'Personal Core and its trusted Shell use loopback. Local browser pairing and bearer authority are not a managed-user identity and must not be exposed as a remote service.'],
        ['Managed access', 'Teammates authenticate to the designated Core service. Each bounded read and new dispatch checks current principal, private-resource and deployment authority; sharing its database grants no access.'],
        ['Database transport', 'Network and managed database connections require verified TLS. Personal loopback TCP is an explicit separate choice. A database password does not authenticate the server.'],
        ['Maintenance', 'A separately provisioned operator owns schema changes after admission closes and transactions drain. Ordinary runtime credentials and teammate clients cannot migrate the shared namespace.'],
        ['Plugins', 'Current runtime is same-user trusted code with containment=none, not an OS sandbox.'],
        ['Application views', 'Opaque-origin iframe and CSP controls reduce ambient browser authority but do not guarantee confidentiality from malicious code or main-thread availability.'],
        ['Browser profiles', 'Ordinary Shell open never mints authority. Pairing and revocation are explicit and profile-specific.'],
      ],
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'Local does not mean isolated',
      text: 'A plugin running as your operating-system user may be able to access other same-user files or processes outside Branespace’s protocol. Install only reviewed code and use an isolated account or machine for stronger separation.',
    },
    { type: 'heading', level: 2, text: 'Installed Shell browser pairing', id: 'browser-pairing' },
    {
      type: 'paragraph',
      text: 'Each browser profile may hold one independent non-extractable signing key for the stable installed-Shell origin; Core stores only the public key and durable binding lifecycle. Initial registration requires an explicit short-lived trusted pairing flow. Later renewal requires the exact origin, proxy-validated Host, an active binding, and a fresh one-use signature. Durable revocation immediately purges or denies that profile’s challenges, pairing launches, grants, renewal results, and binding-derived presenters, while other browser profiles remain independent. It cannot retroactively stop an ordinary command already admitted solely by the shared bearer.',
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'Non-extractable is not invulnerable',
      text: 'The browser prevents key export, not use by compromised same-origin Shell code. Plain loopback HTTP also cannot authenticate an absent Core against a malicious same-user native process able to impersonate the exact origin. Rebinding the installed origin revokes existing browser bindings.',
    },
    { type: 'heading', level: 2, text: 'Personal MCP OAuth custody and recovery', id: 'oauth-custody' },
    {
      type: 'paragraph',
      text: 'Custom OAuth client registration is an explicit controlling-terminal ceremony, separate from creating a connection or signing in. OAuth credential bundles require the OS vault, with no plaintext or environment fallback. A disconnect blocks new use and completes local custody cleanup; it does not prove remote token revocation. Reconciliation can settle an already validated local publication without resending an uncertain token request.',
    },
    {
      type: 'links',
      items: [
        {
          label: 'MCP and OAuth setup and recovery',
          href: '/mcp-tools-oauth',
          description: 'Follow client setup, sign-in, tool approval scopes and outcome inspection.',
        },
      ],
    },
    { type: 'heading', level: 2, text: 'Sensitive local state' },
    {
      type: 'paragraph',
      text: 'Treat Branespace homes, selected databases, object stores, recovery journals and snapshots as sensitive. Managed application administrators do not automatically gain private-conversation access, but operators controlling the service host, database, backups, keys or trusted server code remain inside the infrastructure trust boundary. Current source makes no claim of application-level encryption at rest, forensic erasure or protection from a compromised host.',
    },
  ],
};

export const identity: DocPage = {
  slug: 'identity',
  title: 'Identity and private access',
  summary: 'Personal use stays account-free. The first private braneID application and managed sign-in are implemented in source.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Private implementation, no public account service',
      text: 'braneID is an independently buildable application in apps/id. The current private slice has focused R&D evidence; it is not a published or release-qualified identity service. An intended domain does not establish that a hosted service is live. Personal Branespace, including default SQLite and a deliberately selected personal remote database, requires no online account.',
    },
    { type: 'heading', level: 2, text: 'What exists now', id: 'current-identity' },
    {
      type: 'table',
      columns: ['Area', 'Current boundary'],
      rows: [
        ['Accounts', 'An operator provisions email/password accounts. Email is an unverified attribute, not account-linking or ownership evidence. Public signup, email verification and email recovery, GitHub login, passkeys and MFA are not implemented by this slice.'],
        ['Account interface', 'Sign in, explicitly consent to scopes, inspect or revoke browser sessions, and sign out. Operator password recovery uses the authentication library and revokes ID browser sessions.'],
        ['Runtime and persistence', 'One Better Auth configuration serves Worker/native D1 and Node/PostgreSQL paths. Core’s five database adapters do not imply five ID adapters.'],
        ['Pinned implementation', 'better-auth and @better-auth/oauth-provider 1.7.7; Node >=24.16.0 <25 and pg 8.23.1 for the private PostgreSQL path. These are source pins, not an immutable public release.'],
        ['OIDC', 'An operator configures the exact issuer and registered clients. Managed native clients use authorization code with S256 PKCE; dynamic registration, refresh/offline access and machine grants are disabled in this slice.'],
        ['Registry', 'Optional sign-in establishes only a Registry session. Anonymous catalog browsing remains available; publisher membership, namespace claims and publishing authority remain separate and unavailable.'],
      ],
    },
    { type: 'heading', level: 2, text: 'Identity is separate from authority', id: 'identity-authority' },
    {
      type: 'paragraph',
      text: 'A fresh personal home creates a stable local principal and private security space offline. A managed identity binding uses the exact trusted issuer plus subject, with a stable Core principal behind it. Matching emails, display names or usernames never merge accounts. Sign-in alone grants no team membership, private-resource access, capability permission, publisher role or administrator role.',
    },
    {
      type: 'paragraph',
      text: 'Teammates join the trusted managed Core service, not its database. Their conversations and other personal resources remain private; shared infrastructure is not a collaborative conversation feature. Joining a managed context does not upload the personal home or its files. Use Settings → Managed Hosts for Hosts, braneID and Database controls.',
    },
    { type: 'heading', level: 2, text: 'Private deployment and credential custody', id: 'private-deployment' },
    {
      type: 'paragraph',
      text: 'ID, Registry and Core are separate applications with separate permissions. Core verifies identity proof and never reads ID credential tables. They may share database infrastructure while retaining distinct namespaces, roles, runtime credentials and migration owners; co-hosting neither requires shared tables nor provides availability isolation. Teammates receive no privileged database credential.',
    },
    {
      type: 'paragraph',
      text: 'The private Node ID path uses a dedicated PostgreSQL namespace and restricted runtime role. Migrations require separate operator authority and are never applied by ordinary startup. Worker ID uses its own D1 database. Secrets belong in protected files or Worker secret bindings, not checked-in settings, URLs, command arguments, logs or evidence. Remote deployment and public DNS/TLS operation remain unqualified.',
    },
    { type: 'heading', level: 2, text: 'Sign-out, expiry and recovery', id: 'identity-recovery' },
    {
      type: 'list',
      items: [
        'Signing out or an expired managed login closes new queued starts. Sign in again and explicitly Resume the queue. Already-started work retains its original execution and evidence custody; signing out does not prove that an effect stopped.',
        'ID browser-session revocation and already-issued tokens have different lifetimes. The current Core access token lasts five minutes; a relying application still applies its own current authority. Registry has an independent session lasting up to 15 minutes, and signing out there does not sign out of ID.',
        'Recognized ID restore keeps the same issuer/deployment and stable identifiers. Admission and all other writers stay closed while an operator captures independent current-state evidence, restores the selected ID namespace, reconciles it, reviews clients and explicitly finishes recovery.',
        'Only unchanged passwords with the same stable account binding proven by independent current evidence may survive. Changed, deleted or rebound accounts lose their restored password and need explicit operator recovery. Missing current-state evidence is not reconstructed from the backup.',
        'Restored sessions, one-time credentials, consent and signing keys are retired. Clients reopen only after current registration/resource reconciliation and operator approval; conflicting supported clients need explicit repair. Completion consumes the repair window. Existing cached tokens and other applications’ sessions follow their own expiry rules.',
        'ID recovery does not restore Core, renew membership or permissions, resume queues or replay effects. PostgreSQL and local native D1 have disposable recovery evidence; remote Cloudflare backup/replacement has not been rehearsed.',
      ],
    },
    { type: 'heading', level: 2, text: 'What remains future work', id: 'future-identity' },
    {
      type: 'paragraph',
      text: 'Global public identity, broad publisher self-service and peer-to-peer human/agent collaboration remain future work. The private account slice does not deliver sync, public profiles, shared conversations or universal enterprise-issuer compatibility. ID licensing and production operations still need explicit decisions before publication or customer distribution.',
    },
    {
      type: 'links',
      items: [
        { label: 'Personal and managed hosts', href: '/managed-hosts', description: 'Choose the intended deployment and understand its private model-service profile.' },
        { label: 'Core storage and recovery', href: '/storage', description: 'Keep database, object and maintenance ownership separate from authentication.' },
        { label: 'Registry status', href: '/registry-status', description: 'Anonymous browsing and optional identity do not grant installation or publishing authority.' },
      ],
    },
  ],
};

export const privacy: DocPage = {
  slug: 'privacy',
  title: 'Privacy principles',
  summary: 'Local-first is the default; every external transmission remains an explicit egress decision.',
  availability: 'source',
  blocks: [
    {
      type: 'list',
      items: [
        'Personal SQLite is local by default and needs no braneID. Choosing a remote personal database or joining a managed deployment explicitly selects a different data location; local-first does not describe that server’s physical location.',
        'Managed resources remain private to their authorized principal. Team membership and a shared database do not reveal another person’s conversations. Service, database and backup operators remain trusted infrastructure custodians.',
        'Joining a managed context does not copy personal conversations or attachments into it. Importing a file and disclosing it to a model are separate authorized operations.',
        'Cloud model providers receive the exact request content sent to them; genuinely local providers can keep that path local.',
        'An app window and document have their own conversation. Review the recipients before sharing its draft. The app can stage changes for you to apply. A conversation that used the draft retains the recipients approved for its history.',
        'A verified file-preview plugin can receive the exact saved version of a matching file already in the conversation. Sending the same file to a model requires separate approval.',
        'Every Construction History operator reveal is a disclosure and requires current authority before invocation.',
        'MCP sends the admitted arguments to the selected service. Tool definitions and validated results may also be disclosed to the selected model within its Run. Signing in alone does not authorize those disclosures.',
        'Response filters run after model and Memory processing. They control final conversation publication and cannot undo earlier disclosures; the original Run response and Memory facts remain unchanged.',
        'A relevance authority may receive bounded query content or a derived query vector. Selecting remote storage or configuring its connection does not authorize indexing, query disclosure, or downstream embedding calls.',
        'Message indexing can disclose eligible text across active conversations to the chosen embedding provider under its separate grant. A local index may use cloud embeddings; inference, Memory embeddings and relevance embeddings are independent settings.',
        'In personal mode, contextual feedback is stored through the selected Core store even when it refers to a remote target. Recording that observation does not notify the remote owner. Any later disclosure to a relevance provider uses its exact authorized operation scope.',
        'Enabled skill names and descriptions, selected instructions and requested supporting text may enter the chosen model’s Run context. Catalog/read receipts retain identities and digests rather than instruction text.',
        'External-authoritative records and their relevance index remain beside that authority instead of being silently mirrored locally. Presentation still requires a fresh authorized canonical reread.',
        'Relevance claims, raw scores, ranks, vectors, and indexes are sensitive derived projections. They grant no content access, mutation, presentation, or Agent-context authority.',
        'Registry browsing and optional identity are separate from private personal state. Registry sign-in creates no public profile, publisher authority or automatic account link.',
        'The first managed profile includes private conversations, model runs, exact-version attachments and queues. Managed tools/computer actions, Memory/Relevance, channels, schedules, search and streaming extensions are deferred; their personal guides do not promise managed availability.',
        'Diagnostics, errors, evidence, and inspection surfaces must stay bounded and content-free where contracts require it.',
      ],
    },
    {
      type: 'paragraph',
      text: 'A privacy claim is only as strong as the selected providers, host configuration, operating-system boundary, and exact data sent. Branespace does not market “local-first” as a substitute for reviewing those choices.',
    },
    {
      type: 'links',
      items: [{ label: 'Review app and chat sharing', href: '/agent-in-apps#sharing', description: 'See who can receive a draft and what happens when a later turn introduces another recipient.' }],
    },
  ],
};
