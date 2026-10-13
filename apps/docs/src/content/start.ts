import type { DocPage } from './types';

export const overview: DocPage = {
  slug: 'overview',
  title: 'What is Branespace?',
  summary: 'A local-first, plugin-native operating space for people, models, agents, tools, and devices.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'Branespace is a personal AI operating space built around a small capability kernel and replaceable plugins. Models, agents, Memory, computer resources, applications, and interfaces participate through explicit contracts. Personal use starts offline with bundled SQLite and a stable local identity; no braneID account is required. A new instance can explicitly select another Core database, and a person can separately join an administrator-run managed Core service. Plugin Data Authority is a different choice for a plugin’s own dataset.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Early source preview',
      text: 'Current source includes selectable Core storage, optional identity and a private managed profile. These have bounded R&D evidence, not current release qualification. The historical private candidate is superseded. Core is licensed AGPL-3.0-only; an official installed distribution, public hosted ID service and public support commitment are not established by this source preview.',
    },
    { type: 'heading', level: 2, text: 'The compact mental model' },
    {
      type: 'table',
      columns: ['Primitive', 'Meaning'],
      rows: [
        ['Brane', 'A meaningful thing with durable identity, provenance, relations, lifecycle, and policy.'],
        ['Relation', 'A typed connection between branes.'],
        ['Event', 'The canonical durable fact that something happened.'],
        ['Capability', 'A registered, policy-mediated thing a participant can do.'],
        ['Projection', 'A rebuildable view, index, summary, layout, or embedding derived from truth.'],
        ['Plugin', 'A replaceable owner or provider of concrete behavior behind kernel contracts.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'A conversation, CRM lead, model, file, agent run, memory scope, or device can be a brane. The kernel does not absorb each domain. Plugins own domain meaning and communicate through events, branes, relations, capabilities, projections, policies, and streams.',
    },
    { type: 'heading', level: 2, text: 'Personal source workflows' },
    {
      type: 'list',
      items: [
        'Private local homes with durable events, branes, typed relations, objects, settings, Jobs, Runs, and Moves.',
        'Inert plugin discovery plus explicit install, enable, activation, runtime, permission, and binding state.',
        'Import, create, edit and copy skills as ordinary plugins, with automatic availability in current conversation Agent Profiles and explicit $name or /name invocation.',
        'Local model, Memory, computer, and synchronous sequential-agent paths when exact providers and authorities are configured.',
        'A loopback HTTP surface with authenticated command and sensitive-data routes, documented read-only inspection routes, and a current Web Shell integration contract.',
        'Stopped-node local SQLite backup, independent verification and restore; personal remote-database recovery coordinated by Branespace is deferred.',
        'Plugin-authored domain-record types, host-rendered CRUD presentations, scoped application views, and automatic presentation of eligible captured tool results with a per-particle opt-out.',
        'Provider-neutral, authority-affine relevance over semantic facets, with local and authority-owned projection routes.',
        'Whole-conversation message retrieval using cached embeddings, plus durable contextual thumbs up/down with adjustable strength and Clear.',
        'A payload-blind construction-flow kernel, specialized public-text operations for sequential responses and tool conversations, and generic plugin-authored exact-subject operators through the trusted local CLI.',
        'Profile-bound native image generation and Web search for current conversation-capable autonomous runs when their exact providers and grants are available.',
        'Profile-bound typed and MCP tools, explicit OAuth setup and recovery, conversation or Profile approval memory, finite typed-read allowances, and optional response filters in R&D.',
        'Clipboard attachments, common LaTeX rendering, compact prompt queues and supported job steering, plus combined time, token and tool activity details.',
        'Conversation approval badges, optional browser desktop alerts and a confirmed System → Restart action for supported supervised launches.',
        'Plugin-based scheduled tasks with a Local Scheduler onboarding default, configurable conversation reuse and skipped missed occurrences.',
      ],
    },
    { type: 'heading', level: 2, text: 'Storage, identity and managed use' },
    {
      type: 'paragraph',
      text: 'SQLite, PostgreSQL, Oracle, SQL Server and MySQL have Core adapter implementations. Their drivers, native host requirements, admitted profiles and verification coverage differ. The first managed profile supports private conversations, model runs, exact-version attachments and queues. Personal tools, computer actions, Memory/Relevance, channels and schedules do not become managed features simply because the database is shared.',
    },
    {
      type: 'links',
      items: [
        { label: 'Choose Core storage', href: '/storage', description: 'Compare engines, database setup, account roles, maintenance and recovery.' },
        { label: 'Use Managed Hosts', href: '/managed-hosts', description: 'Keep Personal independent and join a trusted private service.' },
        { label: 'Understand braneID', href: '/identity', description: 'Implemented private sign-in, optional personal identity and future public accounts.' },
      ],
    },
    {
      type: 'links',
      items: [
        {
          label: 'Use the conversation workspace',
          href: '/conversation-workspace',
          description: 'Paste files, queue prompts, inspect activity, enable alerts and restart.',
        },
        {
          label: 'Schedule a task',
          href: '/scheduled-tasks',
          description: 'Choose instructions, a profile, a time and conversation behavior.',
        },
        {
          label: 'Use related messages and feedback',
          href: '/related-messages',
          description: 'Set up embeddings, understand ranking, and test particle usefulness in a conversation.',
        },
        {
          label: 'Import or create skills',
          href: '/skills',
          description: 'Manage plugin-packaged instructions and invoke them with $ or /.',
        },
        {
          label: 'Try MCP tools and OAuth',
          href: '/mcp-tools-oauth',
          description: 'Connect a service and test tool Profiles, remembered approvals, response filters, and recovery.',
        },
      ],
    },
  ],
};

export const statusAndSupport: DocPage = {
  slug: 'status-and-support',
  title: 'Status and support envelope',
  summary: 'Current implementation, recorded R&D evidence and release readiness are separate facts.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'warning',
      title: 'Current source is not a qualified public release',
      text: 'The historical private 0.1.0rc1 pretag candidate is superseded. Its compatibility lock, audit, evidence, bundle and receipt cannot qualify current source. The completed storage, identity and managed-host work deliberately excluded full release qualification. A source build or passing focused test does not establish a supported installed product.',
    },
    { type: 'heading', level: 2, text: 'Implementation and evidence as of 13 October 2026' },
    {
      type: 'table',
      columns: ['Area', 'Current position', 'Remaining limit'],
      rows: [
        ['Personal use', 'Offline identity and default SQLite; configurable model/plugin workflows.', 'Exact providers, configuration and permissions are still required for effects.'],
        ['Core storage', 'Five adapters implement the Core ports. Native setup, account separation and maintenance have focused evidence.', 'Driver availability and tested engine/profile are separate from full browser or production qualification.'],
        ['Managed service', 'Private conversations, model runs, exact-version attachments and explicitly resumed queues have real ID/service/browser R&D evidence.', 'Tools/computer actions, Memory/Relevance, channels, schedules and unexposed managed search/streaming extensions are deferred.'],
        ['Identity', 'Independent ID application; Node/PostgreSQL and local Worker/native D1 paths; operator-provisioned accounts.', 'No claim of a live official public ID service, public signup or broad enterprise-issuer interoperability.'],
        ['macOS', 'Native source workflows and focused storage/managed rehearsals exist.', 'The historical qualified coordinates do not qualify current code or an installer.'],
        ['Linux', 'Selected components and a disposable full workflow passed in an exact LinuxKit/aarch64 container envelope.', 'Ordinary desktop Linux and general native distribution support are not established by container evidence.'],
        ['Windows', 'Some artifact and provider transport adapters exist; native evidence remains incomplete.', 'Core storage runtime custody still requires POSIX. Native workers, vault, skills/workspace custody and Shell supervision remain blockers.'],
        ['Distribution and support', 'Source development is available to authorized checkout holders.', 'Official download channels, an ordinary-user installed lifecycle and a public support/security-response SLA are not yet established.'],
      ],
    },
    { type: 'heading', level: 2, text: 'Trust and recovery limits' },
    {
      type: 'list',
      items: [
        'The personal HTTP surface remains loopback-local. The separate managed service uses its admitted authenticated TLS and identity profile; exposing the local listener does not create a managed deployment.',
        'Plugins, workers and storage adapters are trusted code. No hostile-plugin sandbox, application-level encryption at rest or protection from infrastructure operators is claimed.',
        'Interrupted or uncertain work remains inspectable. Reconnecting, signing in, restoring a database or resuming a queue never supplies permission to replay an uncertain effect.',
        'Personal SQLite snapshots, managed restoration and independent ID recovery have different owners and procedures. Remote SQL alone is not a complete home backup.',
      ],
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Read availability narrowly',
      text: 'Available in source means the described implementation exists with the limits on that page. A manifest, package, connection test or accepted architecture decision does not prove installation, activation, permission, runtime health, native platform support or release qualification.',
    },
    {
      type: 'links',
      items: [
        { label: 'Core storage and recovery', href: '/storage', description: 'Engine prerequisites and the boundaries of backup and maintenance.' },
        { label: 'Managed Hosts', href: '/managed-hosts', description: 'The delivered private profile and its explicit deferrals.' },
        { label: 'Security model', href: '/security', description: 'Local, managed and trusted-code boundaries.' },
      ],
    },
  ],
};

export const sourceInstallation: DocPage = {
  slug: 'source-installation',
  title: 'Install from source',
  summary: 'Developer setup for a disposable personal node; official installed-user distribution is still being prepared.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'warning',
      title: 'No published installation artifact yet',
      text: 'No official end-user installer or package-manager channel is established for this preview. Use a source checkout made available to you. Proposed installer domains and future Homebrew, Chocolatey, APT or RPM channels are not download instructions.',
    },
    { type: 'paragraph', text: 'These commands are for developers in the Core checkout on a compatible POSIX host. Core requires CPython 3.14 (>=3.14,<3.15). They are not ordinary installed-user instructions; the native Windows product remains incomplete. Choose a fresh home and keep any home containing real data separate.' },
    { type: 'heading', level: 2, text: 'Create a disposable home' },
    {
      type: 'code',
      language: 'shell',
      code: `python3.14 -m venv .venv
source .venv/bin/activate
python -m pip install -e ".[server]"

export BRANESPACE_DEMO_HOME="$(mktemp -d /tmp/branespace-demo.XXXXXX)"
branespace init --home "$BRANESPACE_DEMO_HOME"
branespace doctor \
  --home "$BRANESPACE_DEMO_HOME" \
  --plugin-source-root plugins`,
    },
    {
      type: 'paragraph',
      text: 'The editable pip installation may contact configured package indexes to acquire dependencies. The subsequent init and doctor commands create and inspect a fresh temporary home and SQLite database; they do not activate plugins, contact a model, grant execution authority, or transmit node data. Use a private persistent path outside /tmp when you intend to retain data.',
    },
    { type: 'heading', level: 2, text: 'Inspect the source catalog' },
    {
      type: 'code',
      language: 'shell',
      code: `branespace plugins list \
  --home "$BRANESPACE_DEMO_HOME" \
  --plugin-source-root plugins`,
    },
    {
      type: 'paragraph',
      text: 'Listing combines inert source discovery with durable lifecycle inspection. Discovery does not import runtime modules or activate a plugin.',
    },
    { type: 'heading', level: 2, text: 'Run the personal HTTP node' },
    {
      type: 'code',
      language: 'shell',
      code: `branespace serve \
  --home "$BRANESPACE_DEMO_HOME" \
  --plugin-source-root plugins \
  --host 127.0.0.1 \
  --port 8765`,
    },
    {
      type: 'paragraph',
      text: 'The unauthenticated read-only status endpoint is http://127.0.0.1:8765/api/v1/status. Serving a node loads, mounts, and starts already-activated runtimes in that home; this freshly created home has none. This command starts the local API, not the complete Web Shell. Keep it bound to loopback; a managed service has a separate authenticated deployment profile.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Installed Shell launch is a separate contract',
      text: 'The installed Shell launch machinery requires exact Shell artifacts, compatibility records and an installed Core artifact; it is not a published installer. Source development runs the separate Shell origin and Core launcher, using the one-time trusted launch URL. Keep their proxy, pairing and supervisor contracts intact. Source development may require Node/Vite; an ordinary installed product is intended to remove that setup requirement.',
    },
    {
      type: 'paragraph',
      text: 'The Core catalog alone is not a complete model/Agent installation. Supply explicit, compatible companion plugin roots for the chosen foundation and providers. Fresh onboarding with matching plugin sources activates Core Conversations and Local Vector Relevance and initializes the selected embedding target. Existing homes need their own lifecycle, settings and permission review. Keep Core and the relevant Agentic Engine or provider sources in sync when testing new skills, tools or retrieval behavior.',
    },
    { type: 'heading', level: 2, text: 'Source updates and selected storage' },
    {
      type: 'paragraph',
      text: 'A new Core home admits an exact storage artifact. After a source or artifact change, stop all commands, Core and its Shell supervisor using that home before explicit maintenance. A foreground developer launch can be stopped with Ctrl+C. Use the same home and selected provider, then restart through that launch’s existing mechanism. A general installed start/stop/service workflow is still a distribution gap.',
    },
    {
      type: 'code',
      language: 'shell',
      code: `branespace storage-maintain --home "$BRANESPACE_DEMO_HOME"
branespace doctor --home "$BRANESPACE_DEMO_HOME"`,
    },
    {
      type: 'paragraph',
      text: 'Run doctor after maintenance while Core remains stopped, then launch Core again. Personal maintenance preserves the selected store and applies its checked forward migrations. Retain the exact target artifact if maintenance is interrupted; follow its recovery state rather than swapping binaries or starting a new home. This command refuses managed namespaces, which need administrator-owned drain and maintenance authority. Changing executable files does not roll back a schema.',
    },
    {
      type: 'links',
      items: [
        { label: 'Choose another Core database', href: '/storage', description: 'New-instance setup, driver requirements, account roles and recovery limits.' },
        { label: 'Set up message retrieval', href: '/related-messages#setup', description: 'Check message-source activation, the embedding target, query authority and background indexing.' },
      ],
    },
  ],
};

export const managedHosts: DocPage = {
  slug: 'managed-hosts',
  title: 'Personal and Managed Hosts',
  summary: 'Keep Personal independent, or explicitly join a trusted managed Core service with private resources.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'Personal works without braneID or an online account, including when you deliberately select your own remote Core database. A managed deployment is a separate service run by an administrator. Teammates authenticate to that service; they do not receive its privileged database credentials. Joining does not upload Personal conversations, merge identities or change Personal storage.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Shared infrastructure, private resources',
      text: 'Deployment membership does not grant access to another person’s conversations, objects or agent state. Administrator roles are distinct from private-content access. Infrastructure operators who control the database, server, keys or backups remain trusted. Collaborative conversations and shared Agents are not part of the first managed profile.',
    },
    { type: 'heading', level: 2, text: 'Settings → Managed Hosts', id: 'settings' },
    {
      type: 'table',
      columns: ['Tab', 'What it controls'],
      rows: [
        ['Hosts', 'Import an administrator’s non-secret configuration file or paste its JSON; review the service and issuer, sign in in the browser and explicitly complete the join. Inspect saved connections and sign-in attempts, rejoin or leave.'],
        ['braneID', 'Inspect identity associated with the configured managed hosts and navigate to host connections or Registries. This is not a global public-account registration screen.'],
        ['Database', 'Check this local Core’s selected database, connection details, Core home, provider, store/history identity and selection revision. Open Database maintenance for the current home. A joined service’s database remains its administrator’s responsibility.'],
      ],
    },
    { type: 'heading', level: 2, text: 'Join a managed host', id: 'join' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Ask the administrator for the service configuration and access. Configure your local Core and have its execution node enrolled before sending managed messages.',
        'Open Settings → Managed Hosts → Hosts. Import the supplied JSON file or paste the non-secret JSON (up to 24 KiB). Never put database passwords or tokens in this file.',
        'Review the service address, trusted identity provider and connection details. Start sign-in in the browser, then use Complete workspace join to save the reviewed context.',
        'Select the managed workspace for its conversations. Personal remains separately available. Closing Settings does not cancel a sign-in already started; inspect its attempt if the outcome is uncertain.',
        'To disconnect, use the explicit leave action. Leaving retains the remote data; it is not a delete command.',
      ],
    },
    { type: 'heading', level: 2, text: 'The first managed profile', id: 'scope' },
    {
      type: 'table',
      columns: ['Implemented private profile', 'Explicitly deferred'],
      rows: [
        ['Private conversations and selected model runs with origin-node execution.', 'Managed tools/computer actions and shared Agents.'],
        ['Private exact-version attachments, with explicit recipient confirmation for the supported contextual model profile.', 'Agent attachment extensions and additional completed-turn file-list, download and reuse controls.'],
        ['Queues tied to their exact conversation and enrolled origin, with current sign-in and explicit Resume.', 'Managed schedules, channels and unattended queue delegation.'],
        ['Bounded admitted private disclosure and operator inspection.', 'Managed Memory/Relevance and unexposed managed search/streaming extensions.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Sign-out, expired or replaced managed login, context loss and origin restart pause new queued starts. Sign in again and explicitly Resume after review; fresh sign-in alone does not restart the queue. Work already accepted retains its existing execution and evidence custody. Session loss does not prove that a model call stopped, and an uncertain handoff is never replayed by Resume.',
    },
    { type: 'heading', level: 2, text: 'Service ownership and recovery', id: 'ownership' },
    {
      type: 'paragraph',
      text: 'One designated service owns a managed Core namespace. Its operator chooses the storage provider, provisions identity trust and node enrollment, and owns maintenance. Normal runtime credentials cannot change schema. Ordinary clients must not attempt migrations or elect themselves the new service when it is unavailable.',
    },
    {
      type: 'paragraph',
      text: 'Managed recovery restores the same deployment under closed maintenance and advances its history generation. The operator retains and reviews newer or unresolved work, preserves deletion exclusions and explicitly disposes of outstanding metadata before reopening with renewed authority. Restore does not undo or retry external effects. Moving/cloning a deployment, automatic failover and recovery without the required current tail are outside this profile.',
    },
    {
      type: 'links',
      items: [
        { label: 'Core database setup and maintenance', href: '/storage', description: 'Engine availability, account roles and separate recovery domains.' },
        { label: 'Identity', href: '/identity', description: 'Private account operations and separate application authority.' },
        { label: 'Conversation workspace', href: '/conversation-workspace', description: 'Managed queues, attachment limits and personal workflow controls.' },
        { label: 'Status and support', href: '/status-and-support', description: 'Evidence and platform limits of this source implementation.' },
      ],
    },
  ],
};

export const coreStorage: DocPage = {
  slug: 'storage',
  title: 'Core database setup and recovery',
  summary: 'Select storage for a new instance, protect database credentials, and keep maintenance with its owner.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'SQLite is bundled and remains the default. Database selection is for a new personal instance or a new administrator-provisioned managed service. This work did not migrate existing development data or add a cross-engine transfer wizard. Future released updates still need safe upgrades and data preservation; the development scope is not permission to discard an installed user’s data.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Three storage decisions stay separate',
      text: 'Core storage owns the event ledger and Core metadata. A plugin’s Data Authority chooses the canonical owner of its own dataset. Objects, plugin-private stores and OS-vault credentials retain their own custody. Selecting remote Core SQL does not move every file in the home or make it a shared team service.',
    },
    { type: 'heading', level: 2, text: 'Engine and profile availability', id: 'engines' },
    {
      type: 'table',
      columns: ['Engine', 'Source prerequisites and profiles', 'Recorded evidence and limit'],
      rows: [
        ['SQLite', 'Bundled; default Personal profile; no database credentials or ID account.', 'Fresh personal CLI/browser and restart, plus local snapshot/restore evidence. Not the managed service backend.'],
        ['PostgreSQL', 'Core postgres extra: psycopg[binary] 3.3.6. Personal and bounded managed model service.', 'Native PostgreSQL and complete bounded personal/managed browser rehearsals. Not general production qualification.'],
        ['Oracle', 'Core oracle extra: python-oracledb 26.0.1. Personal and bounded managed model service.', 'Oracle 23 native adapter, TCPS setup, maintenance and recovery checks. A complete Oracle browser/model journey is not qualified.'],
        ['SQL Server', 'Core sqlserver extra: pyodbc 5.3.0, native driver manager and Microsoft ODBC Driver 18.1+. Both profiles.', 'SQL Server 2025 native contract/setup, runtime-only restart and recovery checks. Setup stays visible but unavailable when its native prerequisites are missing.'],
        ['MySQL', 'Core mysql extra: PyMySQL 1.2.3. Personal and bounded managed model service.', 'MySQL 8.4 native contract/setup, runtime-only restart and recovery checks. Other server versions and full browser/ID journeys are not qualified.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'These five adapter implementations do not establish native support on every OS or architecture. PostgreSQL, Oracle and MySQL choices require their Python driver in the Core environment; SQL Server additionally checks its native ODBC driver. Separately packaged storage adapters need explicit infrastructure admission, independent of ordinary feature-plugin activation. Five Core adapters do not imply five ID adapters.',
    },
    { type: 'heading', level: 2, text: 'Set up a new database', id: 'setup' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Open database setup through an explicit trusted native launch on a fresh home, before normal Core starts. An ordinary bookmark or braneID login cannot grant setup authority. Choose Personal, or Managed team service only when provisioning that service as its administrator.',
        'Keep local SQLite for a zero-configuration personal start, or select an available server adapter. For a server database, have the administrator provision its dedicated empty Core namespace and separate runtime/migration accounts first; Branespace does not create database logins.',
        'Enter the database host without a URL scheme or port, the port separately, and the database/schema fields supplied for the chosen adapter. Enter passwords only in their password fields.',
        'Review Connection security and use Test connection. It probes the selected destination with transient credentials; it writes neither vault credentials nor database state. Passing does not initialize storage or replace Create-time checks.',
        'Review the exact selection and choose Create. Passwords are saved in the Core host’s OS vault; Core stores references. Continue to Branespace after readiness is verified, then complete normal plugin/model onboarding with fresh Shell authority.',
      ],
    },
    {
      type: 'paragraph',
      text: 'If setup is interrupted, inspect and reconcile the saved attempt. Closing the browser or an expired setup link stops new admission but does not prove an already dispatched native operation stopped. Do not repeatedly create storage or replace credentials after an uncertain result. A missing provider, unavailable database or wrong store identity fails closed; it never silently creates a replacement SQLite home.',
    },
    { type: 'heading', level: 2, text: 'Account and destination fields', id: 'accounts' },
    {
      type: 'table',
      columns: ['Adapter', 'Fields to distinguish'],
      rows: [
        ['PostgreSQL', 'Database name identifies the existing database; Core namespace identifies its dedicated schema. Runtime and migration accounts are distinct logins.'],
        ['Oracle', 'Service name selects a database service/PDB; SID selects an instance and does not select a PDB. Core schema owner must equal the migration-account name. Use a separate restricted runtime account.'],
        ['SQL Server', 'Core database and Core schema are distinct. Provision separate runtime and migration logins. Certificate DNS name may be supplied separately from the connection host.'],
        ['MySQL', 'Core database is dedicated to this instance. Each account’s host pattern is the host part of user@host, not the database-server address; enter the actual provisioned pattern.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'A runtime account is a restricted login for everyday reads and writes to the same Core database. It is not a second database or duplicate copy of the application. The migration account owns setup and schema changes and must not be used for normal runtime work. Have the database owner provision the exact adapter-required grants and quota; broad DBA or schema-changing runtime privileges are rejected.',
    },
    {
      type: 'paragraph',
      text: 'For Oracle, use the service name supplied by the administrator (for example FREEPDB1 for an appropriate PDB), or select SID only if the connection details explicitly specify one. Schema-owner and account names use uppercase letters, digits and underscores. The schema owner and migration account are the same dedicated user; the runtime user is different. Do not use SYS, SYSTEM or PUBLIC. Provisioning SQL is deployment-specific and must match the current provider guidance.',
    },
    { type: 'heading', level: 2, text: 'TLS and password custody', id: 'connection-security' },
    {
      type: 'paragraph',
      text: 'TLS verifies the database server’s identity and protects the network connection. It is the default, using the database driver’s trust configuration. A password authenticates an account; it does not replace TLS server authentication. For a private CA, PostgreSQL, Oracle and MySQL setup accepts a bounded public PEM CA certificate and calculates its checksum. Import the administrator’s public CA certificate, never a private key. Oracle TLS needs a TCPS listener.',
    },
    {
      type: 'paragraph',
      text: 'SQL Server uses the Core host’s system certificate trust store. Its administrator installs a private CA there; setup does not expose the same custom-CA upload field. The optional Certificate DNS name must match the expected server certificate. Certificate verification is not disabled to make a connection succeed.',
    },
    {
      type: 'paragraph',
      text: 'Personal setup alone offers an explicit Local TCP · this computer only choice for localhost, 127.0.0.1 or ::1. It is unencrypted, restricted to loopback and never selected automatically. Managed and other network database connections require verified TLS. Local TCP does not protect against hostile software running as the same operating-system user.',
    },
    {
      type: 'paragraph',
      text: 'Before Create, entered passwords remain transient; Test connection does not save them. Create uses host-owned references in the supported OS vault. Passwords and credential-bearing connection strings do not belong in ordinary settings, URLs, logs, prompts or configuration exports. Runtime and migration credentials have separate custody; unavailable or uncertain vault state has explicit recovery and no plaintext fallback.',
    },
    { type: 'heading', level: 2, text: 'Maintenance belongs to the instance owner', id: 'maintenance' },
    {
      type: 'paragraph',
      text: 'Settings → Managed Hosts → Database shows this Core’s selected connection and provides Database maintenance guidance for its actual home and provider. Personal maintenance requires all Core commands and its supervisor using that home to stop, followed by explicit storage-maintain, restart, reconnect and database verification. The guide separates Installed command from Source/development. Its OS selector changes instructions and quoting; it cannot change the home, provider or authority. Windows maintenance remains unavailable because native runtime custody is not implemented.',
    },
    {
      type: 'paragraph',
      text: 'A managed service instead needs its independently authorized operator, explicit drain and the namespace’s transaction/DDL barrier. Runtime accounts and ordinary clients cannot race to migrate the shared database. Neither a logged-in administrator browser nor a failed co-hosted ID service replaces that independent maintenance authority. A failed or interrupted migration retains visible recovery; restoring older executable bytes is not schema rollback.',
    },
    { type: 'heading', level: 2, text: 'Separate recovery domains', id: 'recovery' },
    {
      type: 'table',
      columns: ['Boundary', 'Current behavior and limit'],
      rows: [
        ['Personal local SQLite', 'Stopped-node snapshots, independent verification and restore are implemented. Preserve the documented home/object/private-store boundaries and uncertain work.'],
        ['Personal remote database', 'Backup/restore coordinated by Branespace is explicitly deferred. Vendor tools can back up their database, but do not automatically reconcile Branespace objects, vault credentials, plugin state or external effects.'],
        ['Managed Core', 'Same-deployment restoration advances history under closed maintenance, retaining the current tail and review/disposition of newer or unresolved work. New authority is required before reopening; effects are never retried by restore. Native tool and complete workflow evidence varies by engine.'],
        ['ID', 'Independent operator-owned recovery. Passwords may survive only after reconciliation with independent current-state evidence. Restored sessions, one-time credentials and signing authority do not revive. Core restore is not ID recovery.'],
      ],
    },
    {
      type: 'links',
      items: [
        { label: 'Personal and Managed Hosts', href: '/managed-hosts', description: 'Service access, private conversations and administrator ownership.' },
        { label: 'Identity and recovery', href: '/identity', description: 'The private ID implementation and its separate recovery boundary.' },
        { label: 'Source installation', href: '/source-installation', description: 'A disposable developer setup with the existing CLI.' },
        { label: 'Status and support', href: '/status-and-support', description: 'Native platform limits and the absence of current release qualification.' },
      ],
    },
  ],
};

export const pluginArchitecture: DocPage = {
  slug: 'plugin-architecture',
  title: 'Plugin architecture',
  summary: 'Plugins own concrete behavior; the kernel owns stable contracts, policy, and lifecycle.',
  availability: 'source',
  blocks: [
    {
      type: 'code',
      language: 'text',
      code: `source discovery
  -> install
  -> enable
  -> activate contracts
  -> runtime load
  -> mount / start
  -> operation-specific selection and authority`,
    },
    {
      type: 'paragraph',
      text: 'Each transition is distinct. Installation is not activation; activation is not runtime availability; availability is not selection; selection is not permission; and none of them alone grants access to user content.',
    },
    { type: 'heading', level: 2, text: 'Communication rule' },
    {
      type: 'paragraph',
      text: 'Plugins communicate through kernel-mediated contracts: capabilities, events, branes, typed relations, projections, policies, settings, and streams. They do not import one another’s private implementations, share hidden mutable state, or write another plugin’s tables.',
    },
    { type: 'heading', level: 2, text: 'Normal and Alternate law', id: 'operational-status' },
    {
      type: 'paragraph',
      text: 'ADR-167 requires one provider-independent operational-failure lifecycle. Normal means the current projection is complete and contains no unresolved observed failures. Alternate means an observed failure remains active while unaffected work stays available. An incomplete status read is Status unavailable, never Normal. These states do not certify the health of every installed plugin.',
    },
    {
      type: 'table',
      columns: ['Owner', 'Required responsibility'],
      rows: [
        ['Plugin', 'Supply typed operation facts through its admitted contract; do not write operational status directly.'],
        ['Contract owner', 'Validate failure or recovery facts for the exact affected scope and publish admitted evidence through the shared lifecycle.'],
        ['Kernel', 'Apply generic failure identity, evidence and captured-revision checks; preserve events and resolve only the matching issue.'],
        ['Status backend and dialog', 'Project current state and admitted actions without interpreting native protocols or deciding provider recovery.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'This dependency boundary is mandatory. The operational kernel, status backend and dialog must not branch on a concrete plugin identity or its native implementation. A plugin ID may identify provenance or a displayed label, but cannot select special clearing behavior. Adding a provider for an existing contract must not require changes to shared status code.',
    },
    {
      type: 'paragraph',
      text: 'When normal authorized work supplies valid recovery proof, its contract owner must publish it automatically. The shared lifecycle checks the captured issue revision so a late result cannot clear a newer failure. Missing recovery integration must be fixed at that contract boundary, not replaced with a plugin-specific dismiss or retire button. Refresh and Continue only read or navigate; they do not repair an operation.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Architecture requirement and implementation limits',
      text: 'Each operation path still needs its contract-owned reporting and recovery integration. An installed or running plugin alone does not prove that an earlier failure recovered. Missing historical scope or uncertain effects can keep an issue active; later success cannot invent that proof or authorize replay. Existing owner-defined recovery actions remain subject to their own contracts and permissions.',
    },
    { type: 'heading', level: 2, text: 'Plugin shapes' },
    {
      type: 'list',
      items: [
        'A manifest can inertly declare brane, relation, event, projection, stream, settings, capability, domain-record, presentation, view, semantic-facet, relevance-route, connection, and authority vocabulary. Declaration alone performs no work.',
        'A runtime provider can implement an existing exact model, Memory, computer, native-tool, external-record, relevance, or specialized public-text contract when the host exposes its corresponding operation path.',
        'A skill-only plugin packages SKILL.md and declared supporting resources without an executable entrypoint. Enabled, activated skills are available automatically to current conversation Agent Profiles.',
        'An inert semantic source can declare its canonical event and projection types without executing them during activation. Core Conversations uses this shape for immutable messages.',
        'A plugin can steward an exact endomorphic subject contract and register generic construction.transform operators for trusted local construction apply operations.',
        'A CRM, ERP, or other application can combine closed domain records, host-owned CRUD presentations, a consent-gated sandboxed view, local or external canonical authority, and relevance declarations.',
        'Plugin-local canonical record authority has a stable contract leaf, but current source does not expose a general external runtime registration path for it. A physical contract is not proof of an end-to-end operation surface.',
      ],
    },
    {
      type: 'note',
      tone: 'info',
      title: 'First-party code follows the same boundary',
      text: 'Concrete behavior does not become a kernel feature merely because the Branespace project ships it.',
    },
  ],
};
