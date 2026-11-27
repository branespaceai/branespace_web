import type { DocPage } from './types';

export const relevanceFederation: DocPage = {
  slug: 'relevance',
  title: 'Provider-neutral relevance federation',
  summary: 'Ask each canonical authority for bounded, current, evidence-backed relevance claims without creating a global vector store.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Personal workflow boundary',
      text: 'Conversation relevance is available in personal Core. Local Vector stores its conversation projection in the selected Core database. Embedding-model access has its own permission. Managed Memory and Relevance remain outside the first managed profile.',
    },
    {
      type: 'code',
      language: 'text',
      code: `all retained eligible conversation messages
  -> Core seals one route and disclosure scope per authority
  -> selected providers return ranked identity claims + evidence
  -> Core revalidates current authority and versions
  -> ordinal federation preserves route provenance
  -> authorized presentation rereads canonical source content`,
    },
    {
      type: 'paragraph',
      text: 'Relevance is a replaceable projection over canonical truth. A claim says that one exact brane version appears relevant to one bounded query at one time under one provider’s declared ranking basis. Features, embeddings, indexes, scores, ranks, and federation output are derived projections, not canonical source truth or universal confidence. Maintenance Jobs and checkpoints use the existing durable Core workflow.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Embeddings are a rail, not the definition',
      text: 'A provider may use lexical, graph, temporal, symbolic, vector, or hybrid ranking. Plugins do not push arbitrary vectors into a kernel-global store, and Branespace does not require every authority or device to rebuild the same index.',
    },
    { type: 'heading', level: 2, text: 'Related messages and feedback', id: 'message-feedback' },
    {
      type: 'links',
      items: [
        { label: 'Use related messages and feedback', href: '/related-messages', description: 'Follow setup, voting controls, Memory distinctions and the short R&D test.' },
      ],
    },
    {
      type: 'paragraph',
      text: 'The active message route indexes eligible text from conversations and reuses compatible stored vectors. It considers the eligible focus messages in the open conversation, including newly submitted input. Archived and deleted sources are excluded from retrieval.',
    },
    {
      type: 'paragraph',
      text: 'Local Vector selects the strongest lexical TF-IDF cosine and embedding cosine across the conversation independently. When both sides have lexical features, the score is 0.7 times lexical similarity plus 0.3 times embedding similarity. If lexical features are missing, only the dense contribution remains, normalized for the available features. The strongest dense match supplies the context anchor.',
    },
    {
      type: 'table',
      columns: ['Control', 'Effect in message relevance'],
      rows: [
        ['Thumbs up / down', 'Raise or lower this particle’s priority in this conversation.'],
        ['Slight / Normal / Strong', 'Shift priority by 0.5 / 1 / 1.5 times the population standard deviation of neutral candidate scores.'],
        ['Clear', 'Withdraw the current assessment while retaining its durable history.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Sigma is measured before votes and pagination. Positive feedback can bring eligible targets back into ranking. When scores have zero variance, assessments break ties. Votes replace the previous assessment, survive refreshes and change priority independently of the underlying match score.',
    },
    {
      type: 'paragraph',
      text: 'Core retains generic assessment branes and events, identified by actor, context authority/brane, target authority/brane and kind. Facts preserve observed versions, direction, ordinal strength, timestamp and revision. The public feedback.assessments_v1 contract and operation-scoped reads let other providers interpret the same Core-owned facts using their own formulas.',
    },
    {
      type: 'note', tone: 'info', title: 'R&D setup and limits',
      text: 'Onboarding activates Core Conversations and Local Vector Relevance and initializes the embedding target. Under System → Settings → Permissions, check Conversation relevance and Host-managed semantic indexing. The chosen model needs separate embedding authority. Background indexing reuses compatible vectors and reports text that exceeds the source or model limits.',
    },
    { type: 'heading', level: 2, text: 'Stable contract', id: 'relevance-contract' },
    {
      type: 'code',
      language: 'text',
      code: `facade       branespace.plugin_api.contracts.relevance.query_v1
steward      ai.branespace.core.relevance
capability   relevance.query
contract     relevance.query.v1
request      relevance.query.request.v1
response     relevance.query.response.v1
authority    relevance.query.authority_scope.v1
projection   relevance.federation.v1
risk         high`,
    },
    {
      type: 'table',
      columns: ['Core owns', 'Selected provider owns'],
      rows: [
        ['Request construction, route sealing, grants, currentness checks, federation, and the public projection', 'Feature construction, candidate discovery, embeddings when used, private index, ranking algorithm, score semantics, and provider-private projection state'],
        ['Authority-qualified identities, lineage validation, and final presentation mediation', 'Bounded claims and evidence for the exact authority, corpus, generation, and ranking space it serves'],
      ],
    },
    { type: 'heading', level: 2, text: 'Disclosure modes', id: 'relevance-disclosure-modes' },
    {
      type: 'table',
      columns: ['Query mode', 'What crosses the provider boundary'],
      rows: [
        ['host_vector', 'One finite canonical query vector plus the exact vector-space digest. Equal dimensions or model labels do not make spaces compatible.'],
        ['authority_query', 'A sealed whole-conversation snapshot with bounded message-reference and feedback pages, or bounded inline query material. Providers construct their own query representation; page size does not truncate the focus.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'The host binds the mode to the route and exact destination. A storage choice, configured connection, provider compatibility, or working credential does not grant indexing, query-content disclosure, query-vector disclosure, or paid downstream model use.',
    },
    { type: 'heading', level: 2, text: 'Truthful partial results', id: 'relevance-partial-results' },
    {
      type: 'table',
      columns: ['Dimension', 'Declared states'],
      rows: [
        ['Provider state', 'indexing, ready, degraded, unavailable'],
        ['Coverage', 'complete, partial, lagging'],
        ['Freshness', 'current, stale, indeterminate'],
        ['Federation state', 'complete, partial, unavailable'],
      ],
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'An empty list is not automatically “no matches”',
      text: 'Only a ready provider reporting complete, current, request-bound zero results can contribute structural no-match evidence, and Core must still revalidate the live grant, route, source, deadline, nonce, and currentness. Stale, lagging, partial, timed-out, denied, or unavailable authorities remain explicit incomplete coverage, never silent empty success or fallback.',
    },
    { type: 'heading', level: 2, text: 'Scores, lineage, and presentation', id: 'relevance-presentation' },
    {
      type: 'list',
      items: [
        'A raw score is comparable only inside the same exact ranking space, score semantics, rerank identity, corpus generation, and provider contract. Core does not normalize unrelated values into a global cosine score.',
        'Federation uses provider ordinals under a declared strategy and preserves each route’s provenance and failure state.',
        'Claims contain authority-qualified stable/version identities, facet identity, source lineage, basis, and opaque evidence, not display content.',
        'Before presentation, the host rereads the currently authorized canonical source and rejects tombstoned, stale, permission-lost, disabled, switched, or declaration-drifted identities.',
        'A claim grants no record read, mutation, relation creation, presentation, Agent-context injection, model call, connection, or additional egress authority.',
      ],
    },
  ],
};

export const semanticRelevance: DocPage = {
  slug: 'semantic-relevance',
  title: 'Declare and provide semantic relevance',
  summary: 'Keep semantic meaning stable while routing ranking work to the authority that owns each storage mode.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Storage and managed availability',
      text: 'These are relevance and plugin-authority contracts, not startup Core database adapters. core_local means Core-owned canonical records through the selected store; it does not require SQLite or physical locality. Provider-private storage remains independent. These contracts do not enable Relevance in the first managed profile.',
    },
    {
      type: 'paragraph',
      text: 'A relevance source and a relevance provider declare different halves of a route. The source plugin names stable semantic material and exhaustively chooses a route for each canonical record-authority mode. The provider registers the exact authority, placement, disclosure, destination, and egress tuple it can execute. Core joins them; neither side selects itself or grants authority.',
    },
    { type: 'heading', level: 2, text: 'Semantic facets', id: 'semantic-facets' },
    {
      type: 'code',
      language: 'text · plugin.json excerpt',
      copyable: false,
      code: `"semantic_facets": [
  {
    "facet_id": "crm.account.name.text.v1",
    "stable_brane_type": "crm.account",
    "version_brane_type": "crm.account.version",
    "has_version_relation_type": "crm.account.has_version",
    "material_kind": "text",
    "material_selector": "/name",
    "representation_recipe_id": "semantic.text.field_utf8_nfkc.v1",
    "presentable_source_relation_type": "crm.account.has_version"
  }
]`,
    },
    {
      type: 'paragraph',
      text: 'Immutable sources may use the same stable/version brane identity with has_version_relation_type set to null and empty lineage when the target is its own presentable parent. A manifest may declare up to 64 unique facets. Every named brane and relation role must exist in that same manifest. The grammar admits text, raster_image, and raster_region material, but the current host-local materializers support record text with semantic.text.field_utf8_nfkc.v1 and immutable conversation text with message.text.v1. Multimodal embedding has its own additive model.embed.multimodal.v1 contract and stable facade; text-only model.embed.v1 was not widened. Do not claim end-to-end image relevance until the selected materialization and provider route implement it.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Choose semantic material deliberately',
      text: 'The current CRM example excludes email, phone, reference IDs, amounts, and dates. The ERP example includes selected dates but excludes reference IDs and integer amounts. Those choices are plugin semantics, not fields that Core silently indexes.',
    },
    { type: 'heading', level: 2, text: 'Exhaustive authority routes', id: 'relevance-routes' },
    {
      type: 'code',
      language: 'text · plugin.json excerpt',
      copyable: false,
      code: `"domain_record_authority": {
  "selector_setting": "/storage_mode",
  "default_mode": "local",
  "modes": [
    { "id": "local", "kind": "core_local" },
    {
      "id": "supabase",
      "kind": "external_provider",
      "provider_id": "com.example.records.supabase",
      "connection_type_id": "com.example.connection.supabase"
    }
  ]
},
"relevance_routes": [
  { "authority_mode_id": "local", "kind": "host_local_projection" },
  {
    "authority_mode_id": "supabase",
    "kind": "authority_local_provider",
    "provider_id": "com.example.records.supabase_relevance",
    "connection_type_id": "com.example.connection.supabase",
    "query_mode": "authority_query"
  }
]`,
    },
    {
      type: 'table',
      columns: ['Record authority', 'Valid placement and custody'],
      rows: [
        ['core_local', 'host_local_projection. Core supplies bounded canonical material and owns the maintenance Job. The selected provider owns its ranking algorithm. Local Vector uses scoped projection storage in the selected database.'],
        ['plugin_local_provider', 'Host-local projection or a same-release, connectionless authority_local_provider. The public record contract exists, but a general external runtime registration path is not yet exposed.'],
        ['external_provider', 'A same-release authority_local_provider using the exact authority connection. The remote authority keeps canonical records, embeddings, index, maintenance, and ranking beside the data.'],
        ['any mode', 'not_participating explicitly opts that authority out; there is no route fallback.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'semantic_facets and relevance_routes occur together. A plugin may declare up to eight routes, and the set must map every declared canonical authority mode exactly once. An authority-local route names a distinct relevance provider from the record-mutation provider; it belongs to the same plugin release, references the exact high-risk Core relevance contract, and binds that provider’s runtime-artifact subset.',
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'The excerpt is not a standalone manifest',
      text: 'The selector setting must exist in the closed settings_schema. The connection type and its secret requirement, both high-risk record and relevance capabilities with exact contract references, provider_runtime_artifacts, record declarations, facets, and all ordinary required manifest fields must also appear in the same release.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'An optional remote authority mode is a plugin-owned product choice',
      text: 'A CRM or ERP plugin can expose local and Supabase modes in one closed setting and declaration. Core interprets the authority contract generically. Switching modes changes the visible canonical dataset; it never mirrors, synchronizes, copies, deletes, or silently falls back. Each current Supabase deployment uses its own trusted shared dataset and service identity, not per-user or per-tenant authorization; use a dedicated project and a separately rotatable secret reference.',
    },
    {
      type: 'paragraph',
      text: 'In those examples, Supabase SQL is a bound runtime artifact while the manifest’s top-level migrations list is empty. Discovery, installation, activation, connection configuration, and Core plugin migrations never apply that external schema automatically; the operator must provision it explicitly through the plugin’s Supabase workflow.',
    },
    { type: 'heading', level: 2, text: 'Register a host-local provider', id: 'host-local-relevance-provider' },
    {
      type: 'code',
      language: 'python',
      code: `context.provide_capability(
    provider_id=QUERY_PROVIDER_ID,
    capability_name="relevance.query",
    risk_class="high",
    handler=query_relevance,
)
context.declare_provider_contract(
    provider_id=QUERY_PROVIDER_ID,
    steward_plugin_id="ai.branespace.core.relevance",
    contract_id="relevance.query.v1",
    contract_digest="sha256:8eb345326571fa669fed6f2c7fc12a6bae2bb333453e53a21daed10397ebf078",
)
context.declare_relevance_provider_runtime(
    provider_id=QUERY_PROVIDER_ID,
    authority_kind="core_local",
    provider_class="local_runtime",
    route_kind="host_local_projection",
    query_mode="authority_query",
    connection_type_id=None,
    destination_id=QUERY_PROVIDER_ID,
    data_egress_class="local_process",
    host_vector_space_digests=(),
)`,
    },
    {
      type: 'paragraph',
      text: 'This is the public part of the first-party Local Vector Relevance 0.1.0 source pattern, not a copy-paste complete provider. Its query handler takes request and the sealed provider context. Private planner and maintenance-worker facets are registered separately, but they are not generic capabilities or stable imported APIs. Preflight dependencies before publishing any registration, and bind relevance.query to its exact provider_runtime_artifacts subset.',
    },
    {
      type: 'code',
      language: 'json',
      code: `{
  "embedding_target": {
    "provider_id": "<eligible model.embed provider id>",
    "model_id": "<model id>"
  }
}`,
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'Local has three independent meanings',
      text: 'Canonical-record authority, relevance execution placement, and embedding-model egress are separate. local_process describes only the relevance-provider hop. The configured model.embed provider still needs its own exact binding and egress authority; it may be local or external.',
    },
    { type: 'heading', level: 2, text: 'Paged focus and contextual feedback', id: 'focus-and-feedback' },
    {
      type: 'paragraph',
      text: 'The active conversation query uses material_class conversation.message_references. Its snapshot seals message_count and feedback_revision; the complete focus is supplied in bounded pages. Newly submitted input participates before its Run completes. An immutable message uses the same stable and version brane identity, an identical presentable parent, and empty source lineage.',
    },
    {
      type: 'table',
      columns: ['Host-bound context method', 'Behavior'],
      rows: [
        ['read_focus_page(after="", limit=128, include_text=False)', 'Read focus identities; request text only when needed. Follow next_cursor until null. Metadata pages allow at most 256 items, and text pages obey character and aggregate UTF-8 bounds.'],
        ['read_feedback_page(after="", limit=256)', 'Read the current actor’s context_usefulness assessments for the sealed conversation and target authority. Follow the cursor even if a filtered page contains no items.'],
        ['embed_focus_page(after="", limit=16)', 'Use the exact authorized embedding binding for a bounded focus page, returning individual message vectors. No host-computed conversation centroid is imposed.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'RelevanceQuerySourceReader is exported from branespace.plugin_api.contracts.relevance.query_v1. Its implementation is supplied by the host; plugins cannot create authority by instantiating a protocol. Focus and feedback reads revalidate the sealed snapshot and current grants. A focus, feedback or authority change invalidates the operation instead of mixing revisions.',
    },
    {
      type: 'paragraph',
      text: 'branespace.plugin_api.contracts.feedback.assessments_v1 supplies generic fact values. Assessment identity includes actor, context authority/brane, target authority/brane and kind; facts preserve observed versions, direction, ordinal strength and revision. Core owns durable storage and command conflict checks. Each provider owns eligibility, interpretation and score semantics, including whether feedback promotes candidates. Positive feedback never restores an ineligible target.',
    },
    {
      type: 'paragraph',
      text: 'The bounded exact recipe scores the eligible candidates. A native recipe nominates candidates by vector distance and adds lexical candidates before hybrid scoring. Feedback adjusts priority by direction × strength × population_sigma / 2. Claims record the underlying score, priority and winning context_match separately.',
    },
    { type: 'heading', level: 2, text: 'Register an external authority-local provider', id: 'authority-local-relevance-provider' },
    {
      type: 'code',
      language: 'python',
      code: `# After provide_capability(...) and the exact contract sidecar:
context.declare_relevance_provider_runtime(
    provider_id=RELEVANCE_PROVIDER_ID,
    authority_kind="external_provider",
    provider_class="cloud_api",
    route_kind="authority_local_provider",
    query_mode="authority_query",
    connection_type_id=CONNECTION_TYPE_ID,
    destination_id=RELEVANCE_PROVIDER_ID,
    data_egress_class="user_owned_remote",
    host_vector_space_digests=(),
)
context.declare_relevance_authority_local_readiness(
    provider_id=RELEVANCE_PROVIDER_ID,
    corpus_id=CORPUS_ID,
    handler=read_relevance_readiness,
)`,
    },
    {
      type: 'paragraph',
      text: 'The CRM and ERP Supabase routes use this pattern. The separate readiness handler is content-free and bound to the same provider, connection, authority, and corpus; it reports bounded state and watermarks and receives no query, conversation focus, material, or vector. The record-authority handler, relevance query handler, and readiness handler remain distinct contributions.',
    },
    { type: 'heading', level: 2, text: 'Maintenance ownership', id: 'relevance-maintenance' },
    {
      type: 'table',
      columns: ['Route', 'Durable work owner'],
      rows: [
        ['host_local_projection', 'Core owns Job, generation, checkpoint, dispatch fences, retries, and atomic promotion. The provider owns the representation, index, ranking algorithm, and score semantics.'],
        ['authority_local_provider', 'The record authority/provider owns work ledger, leases, retries, generation, checkpoint, promotion, vectors, and index. Core observes bounded readiness and watermarks.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Ordinary writes may atomically enqueue identity-only derived work, but they never synchronously perform embedding or indexing. Installation, activation, runtime load, Shell rendering, and queries do not start maintenance; queries do not mutate it. Tombstones, permission loss, disablement, authority switches, and facet drift immediately fence claims even when projection cleanup lags. An uncertain model effect remains unresolved and is not blindly retried.',
    },
    { type: 'heading', level: 2, text: 'Conversation embedding storage and indexes', id: 'relevance-hnsw' },
    {
      type: 'paragraph',
      text: 'For conversation text, the current integration admits up to 4,096 eligible source items. A source can count multiple facets per message. Supported Oracle and PostgreSQL deployments can use a database-maintained HNSW index. Other admitted configurations use the bounded exact recipe. A selected native recipe requires its original index to be available.',
    },
    {
      type: 'paragraph',
      text: 'On Oracle, the table name starts with MESSAGE_EMBEDDINGS_ and includes the model, vector width and a space identifier. Setup or offline maintenance prepares one table per configured conversation space. Oracle updates its index as rows change. A published generation identifies the source versions eligible for search. Incremental updates and migration to the stable table preserve compatible vectors without model calls. Private Memory has a separate storage contract.',
    },
    { type: 'heading', level: 2, text: 'Validate at the public boundary', id: 'relevance-validation' },
    {
      type: 'code',
      language: 'python',
      code: `from branespace.plugin_api.contracts.relevance.query_v1 import (
    RelevanceQueryRequest,
    RelevanceQueryResponse,
    validate_relevance_query_response_for_request,
)

request = RelevanceQueryRequest.from_payload(request_payload)
response = RelevanceQueryResponse.from_payload(response_payload)
validate_relevance_query_response_for_request(request, response)`,
    },
    {
      type: 'paragraph',
      text: 'This snippet proves only structural request/response compatibility. Core constructs and seals the route, request, scope, nonce, deadline, and grant. An authority-local provider must additionally revalidate the exact plugin/version/artifact/settings revision, authority, route, provider, connection, corpus, facets, disclosure, deadline, seal, and any required preflight receipt before an effect. It must not forge or widen host seals. Do not import Core internals, call another concrete provider, open Core tables, accept a raw database handle, or treat relevance.query as a generic capability invocation.',
    },
  ],
};
