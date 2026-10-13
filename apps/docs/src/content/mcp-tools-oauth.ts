import type { DocPage } from './types';

export const mcpToolsAndOAuth: DocPage = {
  slug: 'mcp-tools-oauth',
  title: 'MCP tools and OAuth',
  summary: 'Connect a service, select tools in a Profile, remember approvals, and inspect outcomes in the current R&D implementation.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Personal tool connections',
      text: 'These MCP and service OAuth workflows apply to personal Core. They are separate from braneID sign-in and managed-host authentication. Managed tools and computer actions are deferred from the first managed profile; a managed login grants no MCP access.',
    },
    {
      type: 'note',
      tone: 'info',
      title: "R&D testing: OAuth standards support",
      text: "The Connections wizard supports MCP 2026-07-28 OAuth discovery, Client ID Metadata Documents, native public-client registration and supplied client IDs. Focused tests cover signed setup reviews, the local browser callback, token custody and failure paths. Real Cloudflare client registration was checked separately; account consent, live token exchange and account tools remain for the operator to test. This is R&D validation, not release qualification or a guarantee of compatibility with every service.",
    },
    {
      type: 'heading',
      level: 2,
      text: 'What is available',
      id: 'available',
    },
    {
      type: 'table',
      columns: [
        'Path',
        'Current behavior',
      ],
      rows: [
        [
          'Typed tools',
          'An exact capability contract, request/response projection, registered provider, and declared approval policy. Local/secretless and admitted OAuth contexts are supported; legacy static-secret typed contexts remain deferred.',
        ],
        [
          'Remote MCP',
          'Explicit source and gateway selection, reviewed catalog discovery, saved tool bindings, bounded serial calls, and durable outcome receipts. Anonymous HTTPS, Bearer-token HTTPS, and OAuth are separate connection choices.',
        ],
        [
          'OAuth',
          'Reviewed public-client registration for custom MCP URLs, existing client selection (plugin or local operator), Connect or reauthorization, PKCE callback and code exchange, optional same-scope refresh, inspection, reconciliation, and disconnect.',
        ],
        [
          'Existing roles',
          'Compatible tool Profiles retain Memory, computer actions, native image generation and Web search. Contextual variants retain selected artifact inputs and generated files.',
        ],
        [
          'Response filters',
          'An optional, explicitly selected stack transforms the final response text before canonical conversation publication.',
        ],
      ],
    },
    {
      type: 'heading',
      level: 2,
      text: '1. Add the connection',
      id: 'add-connection',
    },
    {
      type: 'list',
      ordered: true,
      items: [
        'Open System → Settings → Connections. The local MCP Connections, MCP Gateway, and Core Connection Authorization plugins must be activated and loaded for the corresponding setup paths. Source-development installations also need the inert Core Remote Tool Catalog Caller plugin activated before catalog discovery.',
        'Choose Add connection. Follow Service → Connection details → Review → Finish. Select the MCP service type and enter a name and Server URL. A Bearer value belongs in its credential field, never in endpoint settings, Profile text, or a prompt.',
        'For OAuth, select MCP with OAuth and choose OAuth sign-in as authentication. The wizard saves the connection and source, then opens Sign-in and tools. Follow Sign in → Connection method → Tools. Choose Connect and review the sign-in steps. A compatible existing client skips registration; supported new services can register a public client here.',
        'The single Connections grid holds accounts, providers and MCP servers. Use Setup to reopen sign-in and tools, or Details, Edit and Delete to manage a row. After sign-in, confirm the compatible gateway with Next; a sole gateway is preselected but is not saved automatically. The Tools step reads the current access review. Allow catalog access, discover tools, then choose Finish. Previous returns to an earlier step.',
      ],
    },
    {
      type: 'paragraph',
      text: 'Creating a connection, discovering tools, and signing in are separate from selecting a Profile or approving a Run. MCP descriptions and results are untrusted service content. They cannot select another endpoint or lower a capability’s risk.',
    },
    {
      type: 'heading',
      level: 2,
      text: '2. Prepare a custom OAuth source',
      id: 'oauth-client-setup',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Client identity is an explicit setup step',
      text: "For a new OAuth server, choose Connect → Read sign-in settings. If multiple sign-in services are advertised, select the issuer for your account. Choose an advertised client identity method: public client metadata, native-client registration or a supplied public client ID. Review scopes and choose Review client setup → Confirm client setup. Then Continue to sign-in, choose a client or adapter when a choice is offered, review the lookup and browser ceremony, and authorize your account at the provider. Existing compatible clients skip creation. Client setup alone does not sign in or authorize tools.",
    },
    {
      type: 'paragraph',
      text: "Discovery honors the resource metadata URL in a Bearer challenge, the standard resource path/root fallback and RFC 8414/OpenID Connect issuer discovery order. Native public clients use PKCE S256. Any returned issuer must match exactly; an omitted issuer is accepted only when the service did not advertise that parameter. Challenge scopes take precedence over the advertised basic scope list, and expanded permissions require a fresh review. A lost registration response remains uncertain across retries and restarts.",
    },
    {
      type: 'paragraph',
      text: "The default public client identity is https://branespace.ai/oauth/client-metadata.json. It describes the application and its allowed local callback; it does not forward sign-in responses. The provider redirects your browser directly to Branespace on your computer, normally http://127.0.0.1:8765/api/v1/oauth/callback (8774 in development). State and PKCE bind the response to the local attempt. No authorization code or token passes through the Branespace website.",
    },
    {
      type: 'paragraph',
      text: "To change an existing custom connection’s issuer, client ID or scopes, open the Sign in step → Sign-in options → Change client setup. Review the replacement and sign in again. Registration history remains inspectable; credentials are never reused across issuer identities. A 401/403 does not silently broaden permissions or replay the current tool call.",
    },
    {
      type: 'paragraph',
      text: 'The following CLI commands are an alternative for a service that already supplied a compatible client registration. The wizard flow above requires no copied client ID. Save the OAuth connection and source first. The source-create command below is only needed when you did not create the source through the wizard. These commands assume the branespace CLI is on PATH. Set BRANESPACE_DEMO_HOME to the existing home, CORE_CATALOG to Core’s plugins directory, and PLUGIN_CATALOG to your external plugin catalog; use the same catalog roots as the running node. Replace uppercase selectors with the returned IDs and your service’s registered issuer, resource, client ID, and scope. The examples use Core port 8774; your client registration and running Core must agree on the exact callback http://127.0.0.1:8774/api/v1/oauth/callback.',
    },
    {
      type: 'code',
      language: 'shell',
      code: 'branespace agent-tools remote-sources create \\\n  --connection CONNECTION_ID --display-name "My MCP source" \\\n  --authentication oauth_bearer \\\n  --home "$BRANESPACE_DEMO_HOME" \\\n  --plugin-source-root "$CORE_CATALOG" \\\n  --plugin-source-root "$PLUGIN_CATALOG"',
    },
    {
      type: 'paragraph',
      text: 'Use the returned source ID and its current revision for registration. The resource constraint must match the validated source endpoint. The scope names come from the service; SCOPE is a placeholder.',
    },
    {
      type: 'code',
      language: 'shell',
      code: 'branespace connections oauth-client-registrations register \\\n  --source SOURCE_ID --expected-source-revision SOURCE_REVISION \\\n  --issuer-constraint https://issuer.example \\\n  --resource-constraint https://your-service.example/mcp \\\n  --client-id PUBLIC_CLIENT_ID --client-class public --client-auth none \\\n  --default-scope SCOPE --allowed-scope SCOPE --core-port 8774 \\\n  --home "$BRANESPACE_DEMO_HOME" \\\n  --plugin-source-root "$CORE_CATALOG" \\\n  --plugin-source-root "$PLUGIN_CATALOG"\n\nbranespace connections oauth-client-selections select \\\n  --source SOURCE_ID --expected-source-revision SOURCE_REVISION \\\n  --core-port 8774 --home "$BRANESPACE_DEMO_HOME" \\\n  --plugin-source-root "$CORE_CATALOG" \\\n  --plugin-source-root "$PLUGIN_CATALOG"',
    },
    {
      type: 'paragraph',
      text: 'Review the immutable registration and select its current compatible option. One available registration still needs an explicit selection. A plugin-declared integration may supply a registration through its own exact declaration; discovery never invents one. The selected registration, source, endpoint, scopes, and callback must remain current throughout authorization.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Sign-in needs attention',
      text: 'Provider consent and a confirmed local credential are separate steps. Choose Check sign-in result to inspect and reconcile the saved attempt. If no usable result can be recovered, choose Sign in again to start a fresh reviewed attempt. The old authorization code is never replayed. Disconnect, manual status refresh and client configuration are under Sign-in options.',
    },
    {
      type: 'paragraph',
      text: 'For source-development updates, the opaque-token interoperability fix requires current Core and MCP Gateway 0.1.2. Replace and activate the gateway through its plugin lifecycle, then restart the development Core with the same home and catalog roots. A restart alone keeps the previous saved plugin copy. Existing uncertain sign-ins are preserved; check recovery, then sign in again. Conversations do not need to be deleted.',
    },
    {
      type: 'heading',
      level: 2,
      text: '3. Connect and maintain OAuth',
      id: 'oauth-connect',
    },
    {
      type: 'list',
      ordered: true,
      items: [
        'Open Connections → Setup → Sign-in and tools for the saved connection and choose Connect. Review any offered metadata-adapter selection; an adapter only normalizes public documents and cannot choose an issuer or grant access.',
        'The first approval permits bounded public metadata discovery only.',
        'The second review shows the verified service, client, requested scopes, destination, and optional refresh access. Approve it before opening the browser and completing sign-in.',
        'Returning to Branespace refreshes local sign-in status automatically. Once Core confirms the local credential, the wizard advances to Connection method. Refreshing status only reads saved state; it never repeats sign-in or authorizes tools.',
      ],
    },
    {
      type: 'code',
      language: 'shell',
      code: 'branespace connections oauth connect \\\n  --source SOURCE_ID --expected-source-revision SOURCE_REVISION \\\n  --core-port 8774 --home "$BRANESPACE_DEMO_HOME" \\\n  --plugin-source-root "$CORE_CATALOG" \\\n  --plugin-source-root "$PLUGIN_CATALOG"',
    },
    {
      type: 'paragraph',
      text: 'Add --allow-refresh only when you want refresh access included in the second review. The same command group contains reauthorize, show, reconcile, and disconnect; use each command’s --help for exact selectors. OAuth-backed typed integrations use --consumer-class typed_capability, their provider as --source, and the explicit connection.',
    },
    {
      type: 'table',
      columns: [
        'Operation',
        'What it means',
      ],
      rows: [
        [
          'Refresh',
          'When authorized, Core refreshes proactively before dispatch, with one writer and unchanged effective scopes. An expired access token does not prevent reviewing catalog access; explicit discovery renews the credential before contacting the MCP server. Reading settings and reviewing access do not refresh credentials. If automatic refresh was left off or later revoked, sign in again after the access token expires; a refresh token returned by the service does not override your choice. A 401/403 does not authorize reactive refresh or replay of a tool call.',
        ],
        [
          'Reauthorize',
          'Run both reviews again for a new authorization generation. Review affected Profile bindings and grants before starting a new Run.',
        ],
        [
          'Reconcile',
          'Inspect and settle an already validated local outcome where its original conditions still hold. It never resends an uncertain code exchange or token request.',
        ],
        [
          'Disconnect',
          'Block new use and complete local credential cleanup. This does not claim that the remote service revoked its token.',
        ],
      ],
    },
    {
      type: 'heading',
      level: 2,
      text: '4. Add tools to an Agent profile',
      id: 'tool-profile',
    },
    {
      type: 'list',
      ordered: true,
      items: [
        'Open System → Settings → Profiles. Edit the Agent profile you already use, or choose Create profile → Agent. Basic Inference is the separate option for direct model responses.',
        'Choose the Agent engine, model and computer, with Memory Off or a selected collection. Open Tools & connections and choose the conversation inputs for tool runs. The selected engine and model must support those inputs and tools.',
        'For each MCP source, inspect or renew the catalog, include it, and load current tool options. Select up to 32 exact typed and MCP tools in the order you want saved.',
        'Choose Review → Finish to save the same profile, then review its required permissions. Its identity, creation history, other selections and Agent default are preserved. Catalog access, Profile grants, initial Run approval, and per-tool approval each cover a different boundary.',
        'Select this profile in a conversation, or make it the shared Agent default. Review the Run limits and submit the current goal. An existing Run keeps its original finite selection; changing a saved Profile does not rewrite it.',
      ],
    },
    {
      type: 'paragraph',
      text: 'If choices or catalog data expire, refresh them and review the resulting selection before saving. A Profile can be saved with no tools, but a model can only call tools that were actually selected and authorized for its Run.',
    },
    {
      type: 'heading',
      level: 2,
      text: 'Remember an MCP approval',
      id: 'remember-approval',
    },
    {
      type: 'table',
      columns: [
        'Review choice',
        'Scope',
      ],
      rows: [
        [
          'Allow once',
          'Only the exact reviewed call.',
        ],
        [
          'Allow for this conversation',
          'Future arguments to this exact MCP tool and connection in this conversation and selected Profile.',
        ],
        [
          'Remember for this Profile',
          'Future arguments to this exact MCP tool and connection across conversations selecting this Profile.',
        ],
        [
          'Deny',
          'Refuse this call without dispatching it.',
        ],
      ],
    },
    {
      type: 'paragraph',
      text: 'For example, five database updates through the same selected MCP tool can use one remembered approval. A different tool or connection needs its own decision. Initial Run consent, current grants, argument checks, OAuth readiness, and Run budgets still apply. Changed tool definitions, authority, model, connection, or provider identity require fresh consent.',
    },
    {
      type: 'paragraph',
      text: 'These are durable local choices. Inspect or revoke them in Profile permissions → Remembered MCP approvals, including records whose old binding is no longer available. Revocation prevents new admission; it cannot undo a call already admitted or alter past receipts.',
    },
    {
      type: 'code',
      language: 'shell',
      code: 'branespace agent-tools remembered-approvals list \\\n  --profile PROFILE_ID --home "$BRANESPACE_DEMO_HOME"\n\nbranespace agent-tools remembered-approvals revoke CONSENT_ID \\\n  --profile PROFILE_ID --expected-revision CONSENT_REVISION \\\n  --home "$BRANESPACE_DEMO_HOME"',
    },
    {
      type: 'heading',
      level: 2,
      text: 'Finite typed-read allowances',
      id: 'typed-reads',
    },
    {
      type: 'paragraph',
      text: 'A typed tool may declare a finite read allowance instead of individual approval. In Run details, enter its exact argument objects and maximum call count. Core materializes the fixed contract fields and shows the exact requests, destinations, limits, and deadline in the initial review. Only those requests may execute. There are at most 32 listed requests and 32 allowed calls in total. Arbitrary MCP annotations cannot opt into this policy.',
    },
    {
      type: 'paragraph',
      text: 'For the CLI, add --read-request-set reads.json to agent-sessions run-tools. Each entry contains the selected binding_id, maximum_call_count, and arguments array, in Profile order. Use the Profile’s actual binding IDs and ordinary argument fields.',
    },
    {
      type: 'heading',
      level: 2,
      text: 'Optional response filters',
      id: 'response-filters',
    },
    {
      type: 'list',
      ordered: true,
      items: [
        'In the conversation’s Run details, enable Filter this response before saving it to the conversation.',
        'Enter installed filter provider IDs in order, one per line. The supplied example is ai.branespace.provider.public_text_link_filter.default.',
        'Review the exact stack in the initial Run approval. Filters are selected per turn; installation and a saved answer never select or replay them.',
      ],
    },
    {
      type: 'paragraph',
      text: 'The stack runs after model completion and Memory processing. For conversation publication, Core keeps intermediate candidates transient, validates the final gate, and stores the admitted response text with content-free construction provenance. The original Run response and Memory facts remain unchanged. Generated artifacts retain their existing publication rules. A required filter failure withholds the conversation response while preserving the completed Run and tool receipts. Filters cannot undo earlier model or Memory disclosures.',
    },
    {
      type: 'paragraph',
      text: 'The CLI equivalent is --response-construction with repeated --response-operator PROVIDER_ID flags on agent-sessions run-tools. An explicit empty operator list still runs the gate. The link-filter example is a lexical transform, not a sanitizer or a guarantee that sensitive information has been removed.',
    },
    { type: 'heading', level: 2, text: 'Find a pending approval', id: 'approval-delivery' },
    {
      type: 'paragraph',
      text: 'A selected MCP tool can still require an operation-specific approval. During concurrent conversations, the corresponding open view’s badge identifies a pending request even when another view is selected. Open that conversation to inspect and decide it. Optional desktop alerts are enabled through System → Notification Center and require the Shell page to remain running.',
    },
    {
      type: 'paragraph',
      text: 'Connection authorization, initial Run review and per-tool approval are separate steps. A missing approval is not proof that credentials expired: inspect the turn’s expandable activity and tool outcomes first. A call may have failed before reaching approval, or its review deadline may have expired. Approving a filesystem action in another conversation does not authorize an MCP call. Do not reconnect or resend an uncertain operation solely because the assistant suggests doing so.',
    },
    {
      type: 'links',
      items: [{ label: 'Conversation badges and desktop alerts', href: '/conversation-workspace#alerts', description: 'Enable alerts and understand browser and system delivery limits.' }],
    },
    {
      type: 'heading',
      level: 2,
      text: 'Inspect outcomes before retrying',
      id: 'recovery',
    },
    {
      type: 'table',
      columns: [
        'Result or condition',
        'Next step',
      ],
      rows: [
        [
          'Known tool failure',
          'Read the bounded outcome. The Agent may continue only as permitted by the Run’s recovery policy and remaining budgets.',
        ],
        [
          'outcome_unknown',
          'Inspect durable receipts and the remote service before taking another action. A remote error alone does not prove that no effect happened; Core does not automatically resend an uncertain operation.',
        ],
        [
          'Cancellation or restart',
          'Inspect the conversation and Run. Already dispatched effects may still complete; refresh and restart do not resume or replay the operation.',
        ],
        [
          'OAuth action_required',
          'Review the source’s authorization state and complete the requested reauthorization or local recovery. Do not assume a retry repairs credentials.',
        ],
        [
          'Response withheld',
          'Inspect the successful Run and tool receipts separately from the failed conversation publication. Do not rerun tools merely to recover filtered text.',
        ],
      ],
    },
    {
      type: 'heading',
      level: 2,
      text: 'Current compatibility limits',
      id: 'limits',
    },
    {
      type: 'list',
      items: [
        'The bundled MCP Gateway targets MCP 2026-07-28 Streamable HTTP at a fixed public HTTPS endpoint. It does not offer stdio, local/private-network MCP, redirects, proxy routing, alternate-version negotiation, or automatic retries.',
        'Catalogs are bounded at 128 tools, 16 pages, and 1 MiB of total operation traffic. Definitions must fit Core’s closed argument-schema dialect; arbitrary MCP schemas are not accepted.',
        'Remote results cross the tool boundary as bounded text and structured JSON. Native image generation and contextual artifacts use their separate contracts.',
        "The built-in OAuth profile uses Authorization Code + PKCE S256, one exact resource and RFC 9207 response validation. The wizard supports advertised Client ID Metadata Documents, RFC 7591 native public-client registration and supplied public IDs. Confidential dynamic registration, private-key client authentication, automatic website publication and automatic same-Run scope escalation remain outside the current implementation.",
        'Plugins and workers remain trusted same-user code with containment=none. Policy mediation and filter gates do not create an operating-system sandbox.',
      ],
    },
    {
      type: 'links',
      items: [
        {
          label: 'Profiles, Memory, and native tools',
          href: '/agent-profiles',
          description: 'Understand the other roles retained by a tool Profile.',
        },
        {
          label: 'Plugin SDK',
          href: '/sdk-today#function-tools-oauth',
          description: 'Choose the exact typed-tool, MCP, model, or OAuth contribution boundary.',
        },
        {
          label: 'Public-text filter providers',
          href: '/public-text-operator',
          description: 'Implement an operator for the existing public-text contract.',
        },
        {
          label: 'Security and trust',
          href: '/security',
          description: 'Review grants, credential custody, and the trusted-host boundary.',
        },
      ],
    },
  ],
};
