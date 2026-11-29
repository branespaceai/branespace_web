import type { DocPage } from './types';

const textTransformManifest = `{
  "id": "com.example.provider.my_text_transform",
  "name": "My Public Text Transform",
  "version": "0.1.0",
  "type": "provider",
  "entrypoints": {
    "python": "my_text_transform:register"
  },
  "runtime_artifacts": [
    "my_text_transform.py"
  ],
  "capabilities": {
    "provides": [
      {
        "name": "agent.run.sequential.response.transform",
        "risk_class": "high",
        "contract_references": [
          {
            "steward_plugin_id": "ai.branespace.core.agent_runtime",
            "contract_id": "agent.run.sequential.response.transform.public_text.v1",
            "contract_digest": "sha256:7ed9728c3260937476d825bd7b03d7756ca33e2e44fd264272e4039a1c0f716b"
          }
        ]
      }
    ],
    "requires": []
  },
  "brane_types": [],
  "relation_types": [],
  "event_types": [],
  "projections": [],
  "streams": [],
  "migrations": [],
  "settings_schema": {}
}`;

export const sdkToday: DocPage = {
  slug: 'sdk-today',
  title: 'Plugin SDK today',
  summary: 'The current SDK is a set of exact contracts and host protocols, not one broad framework package.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Core storage and managed boundaries',
      text: 'Ordinary feature plugins use kernel contracts and the selected Core ports. They do not open or mutate Core tables. Startup storage adapters are separately admitted infrastructure under ADR-175, not feature plugins activated from database state. The first managed profile does not admit the SDK’s tool, Memory/Relevance, channel or scheduling workflows merely because their personal implementations exist.',
    },
    {
      type: 'paragraph',
      text: 'Every current backend plugin begins with inert manifest declarations. A runtime provider also requires a host-loaded Python entrypoint and explicitly bound runtime artifacts. Installed packages without a Python entrypoint are admitted in narrow connection-only, capability-requirement-only, domain-record-contract-only, semantic-contract-only, skill-only, or sandboxed-view application shapes. Skill resources and sandboxed frontend assets still require explicit artifact declarations. The host keeps discovery, lifecycle, runtime composition, binding, selection, and authority as separate steps.',
    },
    {
      type: 'table',
      columns: ['Surface', 'What it provides today'],
      rows: [
        ['plugin.json', 'A closed, inert vocabulary for identity, entrypoints, capabilities, types, projections, streams, migrations, settings, and runtime artifacts.'],
        ['register(context)', 'A host-supplied registration protocol for runtime providers and exact contract sidecars.'],
        ['Capability packages', 'Versioned semantic and schema commitments owned by a contract steward.'],
        ['Workspace Agent SDK', 'A bridge v6 workspace declares tools for its own document conversation. Its handlers describe the draft and stage proposed changes for the user to apply.'],
        ['Conversation file preview', 'A bridge v7 contextual view reads one saved file version for a compatible particle.'],
        ['Lifecycle CLI', 'Explicit source inspection, install, enable, preflight, activation, settings, permissions, and runtime inspection.'],
        ['Skill resources', 'The skills manifest field and ordinary runtime_artifacts package portable instructions and supporting files through the existing plugin lifecycle.'],
        ['Contextual feedback', 'Core retains generic assessment facts; relevance providers receive scoped reads and own the ranking formula.'],
        ['branespace.plugin_api', 'Narrow, versioned leaves for models, computer actions, tools, domain records, relevance, feedback, skills, provider failures, and OAuth.'],
      ],
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'No broad internal import surface',
      text: 'Plugin authors must not treat branespace.kernel, branespace.app, bootstrap services, or data-layer modules as an SDK. Only an explicitly documented versioned plugin_api leaf is stable for import.',
    },
    { type: 'heading', level: 2, text: 'Examples of versioned SDK imports', id: 'stable-import-leaves' },
    {
      type: 'code',
      language: 'text',
      code: `branespace.plugin_api.contracts.models.infer_v1
branespace.plugin_api.contracts.models.infer_contextual_v1
branespace.plugin_api.contracts.models.embed_v1
branespace.plugin_api.contracts.models.embed_multimodal_v1
branespace.plugin_api.contracts.computer.trusted_host_v1
branespace.plugin_api.runtime.computer.execution_v1
branespace.plugin_api.runtime.provider_failure_v1
branespace.plugin_api.contracts.tools.image_generate_v1
branespace.plugin_api.contracts.tools.image_generate_v2
branespace.plugin_api.contracts.tools.web_search_v1
branespace.plugin_api.contracts.spatial.semantic_neighborhood_rank_v2
branespace.plugin_api.contracts.spatial.semantic_record_neighborhood_rank_v2
branespace.plugin_api.contracts.relevance.query_v1
branespace.plugin_api.contracts.feedback.assessments_v1
branespace.plugin_api.contracts.domain_records.external_authority_v1
branespace.plugin_api.runtime.domain_records.external_authority_v1
branespace.plugin_api.contracts.domain_records.plugin_local_authority_v1
branespace.plugin_api.contracts.agent_tools_v1
branespace.plugin_api.contracts.mcp_catalog_read_v1
branespace.plugin_api.contracts.mcp_tool_invoke_v1
branespace.plugin_api.contracts.model_infer_tools_v1
branespace.plugin_api.contracts.models.infer_contextual_tools_v4
branespace.plugin_api.contracts.profile.routing_v1
branespace.plugin_api.contracts.profile.schedule_v1
branespace.plugin_api.runtime.profile_routing_v1
branespace.plugin_api.runtime.agent_tool_contributions_v1
branespace.plugin_api.runtime.agent_tool_contributions_v1.model_arguments
branespace.plugin_api.runtime.remote_tool_client_v1
branespace.plugin_api.runtime.agent_run_provider_context_v2
branespace.plugin_api.runtime.agent_skills_v1
branespace.plugin_api.contracts.connection_authorization_oauth_v1
branespace.plugin_api.runtime.connection_authorization_v1`,
    },
    {
      type: 'paragraph',
      text: 'Each contract defines the supported imports for its version. Parent packages provide no convenience re-exports, and there is no stable imported RuntimeRegistrationContext or generic brane, event, projection, route, database, capability-invocation, or UI framework API. The host passes a narrow registration context to the entrypoint; use only the methods admitted for the exact contract and never import its private implementation type.',
    },
    {
      type: 'paragraph',
      text: 'The older spatial rank leaves retain their declared meanings. The active Shell message route now uses relevance.query_v1 with immutable message identities and paged whole-conversation focus; new message-retrieval work should use that route.',
    },
    { type: 'heading', level: 2, text: 'Skills and contextual feedback', id: 'skills-feedback' },
    {
      type: 'table',
      columns: ['Contribution', 'Public boundary'],
      rows: [
        ['Skill package', 'Declare skills and their resource files in the ordinary manifest. No dedicated skills SDK, runtime entrypoint, or capability is required for an instruction-only plugin.'],
        ['Conversation Agent', 'AgentSkillsContextV1 supplies skill_catalog() and read_skill_resource(skill_id=..., path=...). The host binds the Run’s exact catalog, resource revisions, limits, and provenance.'],
        ['Relevance source reads', 'RelevanceQuerySourceReader, exported by contracts.relevance.query_v1, describes read_focus_page, read_feedback_page and embed_focus_page. The host supplies this access for the admitted operation.'],
        ['Feedback values', 'contracts.feedback.assessments_v1 exports CONTEXT_USEFULNESS, FeedbackReference, FeedbackCommand and FeedbackAssessment. These values grant no database or write authority.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Core owns assessment identity, observed versions, revision checks, idempotent commands and durable events. Providers decide how to interpret the authorized feedback snapshot for their own brane types. Message length, language rules, cosine aggregation and priority adjustments are provider behavior. The kernel supplies no universal scoring formula.',
    },
    {
      type: 'links',
      items: [
        { label: 'Package and invoke skills', href: '/skills#engine-context', description: 'Use the existing manifest and the Run-bound resource protocol.' },
        { label: 'Consume focus and feedback', href: '/semantic-relevance#focus-and-feedback', description: 'Read bounded pages while preserving complete focus membership and current authority.' },
      ],
    },
    { type: 'heading', level: 2, text: 'Function tools and OAuth (R&D)', id: 'function-tools-oauth' },
    {
      type: 'paragraph',
      text: 'The R&D implementation adds closed typed-tool policy and projection declarations, tool-aware model contracts, a v2 Agent provider context, and OAuth lifecycle contracts. A typed tool needs an exact ordinary capability package, explicit request and response projections, and a matching runtime sidecar. Supported typed reads are local/secretless or use the admitted OAuth protected-resource context; legacy static-secret typed contexts remain deferred. MCP has a separate anonymous, static-bearer, or OAuth lane.',
    },
    {
      type: 'paragraph',
      text: 'The host supplies Run-bound tool handles and releases validated results through them. It checks any request-scoped approval against the reviewed tool or connection tool set and the active prompt. Durable conversation or Profile approvals cover the exact tool and connection. OAuth refresh and uncertain-effect reconciliation have separate host-owned state. Response operators receive a transient candidate, and the host publishes admitted text. Installing an operator leaves response filter selection to the user.',
    },
    {
      type: 'table',
      columns: ['Contribution', 'Public boundary and ownership'],
      rows: [
        ['Typed tool', 'agent_tools_v1 defines exact policy and projections; agent_tool_contributions_v1 exposes inert contribution types. The ordinary capability package and matching runtime sidecar remain required.'],
        ['MCP gateway', 'mcp_catalog_read_v1 and mcp_tool_invoke_v1 define the catalog and invocation contracts. RemoteToolClientRegistrationV1.declare_agent_tool_remote_client pairs their registered providers; it creates no approval or source selection.'],
        ['Tool-aware model', 'model_infer_tools_v1 carries the earlier closed tool exchange. models.infer_contextual_tools_v4 adds one unified callable catalogue and correlated exchange for selected tools and bound operations. The model proposes calls; Core admits them.'],
        ['Profile router', 'contracts.profile.routing_v1 and runtime.profile_routing_v1 supply the finite candidate contract and optional host-bound classifier. A router selects an existing profile; it cannot start a Run or grant destination access.'],
        ['Agent strategy', 'AgentRunProviderContextV2 supplies tool_definitions, tool_definition_set_digest, invoke_bound_tool_model_inference, and invoke_bound_tool. It retains separately bound Memory, computer, native-tool, and artifact roles where the selected contract supports them.'],
        ['OAuth integration', 'connection_authorization_oauth_v1 and runtime.connection_authorization_v1 expose exact authorization contracts. Client identity, two-stage approval, credential custody, refresh, and uncertain outcomes remain host-owned.'],
      ],
    },
    {
      type: 'links',
      items: [
        {
          label: 'Exercise MCP, typed tools, and OAuth',
          href: '/mcp-tools-oauth',
          description: 'Use the current CLI and Shell setup, approval, response-filter, and recovery paths.',
        },
      ],
    },
    { type: 'heading', level: 2, text: 'A useful first target' },
    {
      type: 'paragraph',
      text: 'Choose the path that matches the contribution: package a skill, implement an exact capability provider, declare a domain-record application and sandboxed view, publish a generic Construction History operator, or participate in provider-neutral relevance. These contributions can coexist in one plugin. Skills become available in current conversation Profiles through their owning plugin’s enabled activation; effects still need their own authority.',
    },
    {
      type: 'links',
      items: [
        {
          label: 'Plugin anatomy',
          href: '/plugin-anatomy',
          description: 'Create the source-catalog directory, manifest, and runtime entrypoint.',
        },
        {
          label: 'Build an application plugin',
          href: '/frontend-extensions',
          description: 'Declare records, host-owned presentations, and a sandboxed application view.',
        },
        {
          label: 'Connect an editor to the Agent',
          href: '/workspace-agent-sdk',
          description: 'Declare live document tools, handle a revision change and keep Apply and Save in your editor.',
        },
        {
          label: 'Publish a generic operator',
          href: '/generic-construction-roadmap',
          description: 'Author an exact endomorphic subject contract and typed construction provider.',
        },
        {
          label: 'Add semantic relevance',
          href: '/semantic-relevance',
          description: 'Declare semantic facets and an authority-affine route for every storage mode.',
        },
        {
          label: 'Lifecycle and local testing',
          href: '/plugin-lifecycle',
          description: 'Install, enable, preflight, activate, and inspect it locally.',
        },
      ],
    },
  ],
};

export const pluginAnatomy: DocPage = {
  slug: 'plugin-anatomy',
  title: 'Plugin anatomy',
  summary: 'A source plugin is one directory containing plugin.json; a Python runtime plugin also names its entrypoint and bound artifacts.',
  availability: 'source',
  blocks: [
    { type: 'heading', level: 2, text: 'Catalog layout' },
    {
      type: 'code',
      language: 'text',
      code: `/absolute/path/to/my-catalog/
└── provider.my_text_transform/
    ├── plugin.json
    └── my_text_transform.py`,
    },
    {
      type: 'paragraph',
      text: 'Pass the catalog directory—not the individual plugin directory, as --plugin-source-root. Discovery reads root/*/plugin.json as inert data and does not import Python.',
    },
    { type: 'heading', level: 2, text: 'Current manifest' },
    { type: 'code', language: 'json', code: textTransformManifest },
    {
      type: 'note',
      tone: 'info',
      title: 'Reference, do not copy, a stewarded contract',
      text: 'This provider references the Core-owned public-text contract by exact steward, contract ID, and digest. It does not redeclare or weaken that semantic package.',
    },
    { type: 'heading', level: 2, text: 'Closed manifest vocabulary' },
    {
      type: 'table',
      columns: ['Required field', 'Purpose'],
      rows: [
        ['id / name / version / type', 'Canonical plugin identity and release description.'],
        ['entrypoints', 'Host-recognized runtime entrypoints. The current runtime consumes only the python module:function entrypoint. Runtime providers require it; exact declaration-only shapes may leave entrypoints empty.'],
        ['capabilities', 'Provided and required capability declarations plus exact contract packages or references.'],
        ['brane_types / relation_types / event_types', 'Inert domain vocabulary owned by the plugin.'],
        ['projections / streams', 'Rebuildable projections and declared stream surfaces.'],
        ['migrations', 'Closed migration declarations; discovery does not execute them.'],
        ['settings_schema', 'Closed settings shape. Secret values are never ordinary settings.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Optional current fields are metadata_facet_schemas, connection_types, connection_authorization_declarations, skills, domain_record_types, domain_record_presentations, domain_record_authority, semantic_facets, relevance_routes, view_types, runtime_artifacts, provider_runtime_artifacts, and settings_actions. Unknown fields are rejected. The Registry release descriptor describes a distribution package. Keep the Core plugin.json in the package so Core can validate its runtime declarations.',
    },
  ],
};

export const manifestReference: DocPage = {
  slug: 'manifest-reference',
  title: 'Manifest and contract rules',
  summary: 'Declarations are exact, bounded, inert, and owned by one canonical plugin identity.',
  availability: 'source',
  blocks: [
    {
      type: 'list',
      items: [
        'Use one canonical namespaced plugin ID. Never infer trust or capability risk from a friendly label.',
        'When a plugin has runtime code, list every runtime artifact explicitly; activation binds an exact content revision. Declaration-only shapes may have no artifacts.',
        'Declare capability risk from the registered capability contract, not from caller input.',
        'Treat contract steward, contract ID, and digest as one exact compatibility identity.',
        'Keep schemas closed and bounded. Unknown fields and ambiguous aliases are rejected.',
        'Use secret references and connection records for credentials; never place secret values in settings, manifests, logs, prompts, or errors.',
        'A manifest is a declaration. It cannot grant permission, activate a runtime, select a provider, or authorize an effect.',
      ],
    },
    { type: 'heading', level: 2, text: 'Provider-scoped runtime artifacts', id: 'provider-runtime-artifacts' },
    {
      type: 'paragraph',
      text: 'provider_runtime_artifacts can bind a provider and capability to the exact non-empty subset of runtime_artifacts that implements it. Each declaration contains only provider_id, capability_name, and artifact_paths; provider/capability pairs are unique, and the registered handler must originate inside that subset. Current source admits this field for model.embed and relevance.query providers, and a relevance plugin that uses the field must cover every relevance provider it declares. It narrows artifact identity; it is not a permission or lifecycle shortcut. For model.embed, existing Memory descriptors remain usable across executable changes only when verified activation history reconstructs their provenance and every provider-declared semantic field still matches. Provider authors must change model revision or preprocessing identities when embedding behavior changes; a model name or dimension count alone is insufficient. Runtime integrity and effect authority always bind the current activated release.',
    },
    { type: 'heading', level: 2, text: 'Contract packages versus references' },
    {
      type: 'table',
      columns: ['Role', 'Use'],
      rows: [
        ['Contract steward', 'Publishes the exact semantic package: schemas, authority, effects, lifecycle, cardinality, and digest.'],
        ['Provider', 'References the stewarded package and declares a matching runtime sidecar for its handler.'],
        ['Caller or operation host', 'Selects an exact compatible provider and independently supplies policy authority.'],
      ],
    },
    {
      type: 'links',
      items: [{ label: 'Declare a workspace app’s Agent tools', href: '/workspace-agent-sdk#manifest', description: 'Reference your two same-release contract packages from view_types.agent_access.' }],
    },
  ],
};

export const runtimeProviders: DocPage = {
  slug: 'runtime-providers',
  title: 'Runtime providers',
  summary: 'Register one exact handler and declare its exact provider-to-contract association.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'A contract does not enable a deployment profile',
      text: 'These provider examples describe the personal runtime and exact SDK boundaries. Managed tools, Memory/Relevance, channels, routing and scheduling remain deferred. Database adapter availability does not admit those features to the managed service; startup storage also uses its own infrastructure admission rather than ordinary runtime-provider activation.',
    },
    {
      type: 'code',
      language: 'python',
      code: `PLUGIN_ID = "com.example.provider.my_text_transform"
PROVIDER_ID = f"{PLUGIN_ID}.default"
CAPABILITY = "agent.run.sequential.response.transform"
STEWARD = "ai.branespace.core.agent_runtime"
CONTRACT_ID = "agent.run.sequential.response.transform.public_text.v1"
CONTRACT_DIGEST = (
    "sha256:7ed9728c3260937476d825bd7b03d7756ca33e2e44fd264272e4039a1c0f716b"
)

def handle(request):
    payload = object.__getattribute__(request, "payload")
    blocks = [
        {"type": "text", "text": block["text"].replace("TODO", "DONE")}
        for block in payload["blocks"]
    ]
    return {"schema_version": 1, "blocks": blocks}

def register(context):
    context.provide_capability(
        provider_id=PROVIDER_ID,
        capability_name=CAPABILITY,
        risk_class="high",
        handler=handle,
    )
    context.declare_provider_contract(
        provider_id=PROVIDER_ID,
        steward_plugin_id=STEWARD,
        contract_id=CONTRACT_ID,
        contract_digest=CONTRACT_DIGEST,
    )`,
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'The sample is intentionally small',
      text: 'A production provider must validate the exact closed request shape, Unicode scalar constraints, block count, canonical byte size, and fresh output; translate failures into fixed content-free errors; and include adversarial tests. Follow the first-party link-filter provider’s discipline.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'A sidecar is not authority',
      text: 'declare_provider_contract records an exact association. By itself it does not prove conformance, enforce schemas, select or route the provider, grant permission, or authorize invocation. The operation host performs those checks for each supported contract path.',
    },
    { type: 'heading', level: 2, text: 'Handler discipline' },
    {
      type: 'list',
      items: [
        'Pure transform handlers use one plain synchronous argument and return one fresh ordinary JSON-object mapping. Nested lists are valid only where the exact contract schema permits them. Do not retain the input or mutable aliases.',
        'Context-bound providers such as Web search and relevance use the exact request/context signature defined by their host path. They may use only the facilities placed in that operation-scoped context.',
        'Generic construction uses provide_construction_operator, not provide_capability followed by declare_provider_contract. The typed call publishes the descriptor, handler, and one sidecar atomically.',
        'relevance.query is invoked only through its specialized authorized route; it is deliberately unavailable through generic capability invocation.',
        'Do not return a coroutine, generator, callback, runtime handle, custom object, or authority token unless the exact contract explicitly admits it.',
        'Do not perform model, network, filesystem, storage, secret, routing, or nested capability effects inside a pure transform.',
        'Do not catch policy denial or uncertainty and turn it into a successful value.',
      ],
    },
    { type: 'heading', level: 2, text: 'Optional native token reporting', id: 'native-token-usage' },
    {
      type: 'paragraph',
      text: 'An admitted model invocation context may expose record_native_stats. A provider may report ai.tokens.input and ai.tokens.output as final counts for that individual inference or embedding invocation. Reporting is optional: missing counts stay unknown, and metrics must not fail or retry the model operation. Do not add native fields to immutable response usage or terminal usage_summary objects; those existing fields keep their contract.',
    },
    {
      type: 'code',
      language: 'python',
      code: `from contextlib import suppress

# Inside the admitted operation, after validating the provider's counters:
report = getattr(context, "record_native_stats", None)
if callable(report):
    # A reporting failure must not change or retry the model operation.
    with suppress(Exception):
        report({"ai.tokens.input": input_count, "ai.tokens.output": output_count})`,
    },
    {
      type: 'paragraph',
      text: 'Counts must be nonnegative integers, not booleans, strings, estimates or deltas; each value and their sum must fit 2**53 − 1. Omit an unavailable metric instead of reporting zero. Embeddings may report output zero. Cached or reasoning tokens already included in a provider total must not be added again. Repeating a metric does not accumulate usage. Keep native wire parsing in the provider and report no response text, credentials, prices or provider request IDs through this boundary.',
    },
    {
      type: 'paragraph',
      text: 'Core fixes invocation and provider attribution, retains canonical observations and derives turn totals from distinct model calls in the exact Agent Run. Engines do not repeat their children’s totals. Partial reports remain partial; unsuccessful calls can still contribute valid reported consumption. Separate routing-classifier calls, embeddings and other Jobs are outside that turn’s Run total.',
    },
    { type: 'heading', level: 2, text: 'Scheduling providers', id: 'scheduling-providers' },
    {
      type: 'paragraph',
      text: 'The schedule.next capability implements schedule.next.v1, stewarded by ai.branespace.core.tools. Its public value/helper leaf is branespace.plugin_api.contracts.profile.schedule_v1. Register an exact low-risk provider and its matching contract association through the existing runtime registration mechanism. The calendar operation is admitted only through its specialized owner, not generic capability invocation.',
    },
    {
      type: 'paragraph',
      text: 'ScheduleNextRequest contains a bounded recurrence rule and an exclusive UTC lower bound. Return schema_version: 1 and next_at as a strictly later UTC timestamp, or an empty string when exhausted. The provider performs pure local calendar calculation: it receives no prompt, Profile, secret, database handle or execution callback, and starts no background timer or Agent. Core owns durable schedules, occurrence claims, overlap handling, permissions and execution.',
    },
    {
      type: 'links',
      items: [
        { label: 'Turn usage in the Shell', href: '/conversation-workspace#turn-activity', description: 'Understand integer totals, partial coverage and unavailable counters.' },
        { label: 'Local Scheduler behavior', href: '/scheduled-tasks', description: 'Review recurrence choices, conversation defaults and missed-run policy.' },
      ],
    },
    { type: 'heading', level: 2, text: 'One model-facing tool catalogue', id: 'unified-tools' },
    {
      type: 'paragraph',
      text: 'The model.infer.contextual_tools.v4 contract supplies one finite catalogue for the selected plugin tools and available host-bound Web search, image, computer, file-acquisition and skill-read operations. The model provider translates definitions and the correlated exchange into its own representation. The Agent can iterate over several inference steps; unified means one callable vocabulary per step, not one inference for an entire task. Only validated typed proposals select operations. Assistant text is a proposed final response and is never executed as action JSON.',
    },
    {
      type: 'paragraph',
      text: 'Web search remains a separate capability provider, so a model needs no vendor-native search API. An inference provider may adapt a model without native function calls internally, provided it satisfies the same exact contract. No Core provider-name switch, cross-plugin import or fallback to a weaker model contract is needed. This additive contract does not rewrite older saved profiles or their grants.',
    },
    { type: 'heading', level: 2, text: 'Strict schemas and optional values', id: 'strict-tool-schemas' },
    {
      type: 'paragraph',
      text: 'Keep provider-native schema encoding reversible. The OpenAI adapter makes supported optional properties required in the wire schema and uses null as an omission marker. When null is itself the optional property’s value type, a presence wrapper distinguishes omission from an explicit null. Nested objects, arrays and admitted prior calls use the same encoding. Decoding removes only adapter-introduced markers, then validates against the original portable schema. Unsupported native constraints fail before dispatch rather than being silently dropped.',
    },
    { type: 'heading', level: 2, text: 'Normalize complete tool-argument JSON', id: 'tool-argument-json' },
    {
      type: 'paragraph',
      text: 'Model providers can opt into the shared pure SDK helper below. It returns one complete JSON object string after bounded lexical normalization; it does not choose tools, validate a tool-specific schema, authorize an effect, or retry a request. OpenAI and Ollama use this helper instead of maintaining separate repair rules.',
    },
    {
      type: 'code',
      language: 'python',
      code: `from branespace.plugin_api.runtime.agent_tool_contributions_v1.model_arguments import (
    ToolArgumentsJSONError,
    normalize_tool_arguments_json,
)

# This illustrative bound must fit the calling contract's actual argument limit.
normalized = normalize_tool_arguments_json('{count: 3,}', max_bytes=4096)
# Result: '{"count": 3}'
# Next: apply the exact tool schema and normal host proposal validation.`,
    },
    {
      type: 'table',
      columns: ['Input shape', 'Behavior'],
      rows: [
        ['A complete object with identifier keys, trailing commas, or one enclosing JSON code fence', 'Normalize formatting within byte, nesting and node limits; preserve values.'],
        ['A missing closing bracket, incomplete value or string', 'Reject with ToolArgumentsJSONError; do not infer the missing content.'],
        ['Concatenated objects, duplicate keys or non-finite numbers', 'Reject ambiguity; do not dispatch the first object or guess the intended action.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Pass a positive max_bytes no larger than 2 MiB; the helper also bounds nesting to 64 levels and nodes to 65,536. The calling contract may require a smaller bound. Errors contain no raw input. Providers may use another parser, but the original schemas, duplicate-key rejection, permissions, correlation and uncertain-effect handling still apply. Formatting repair must never invent a successful tool result.',
    },
    { type: 'heading', level: 2, text: 'Native Agent tool providers', id: 'native-agent-tool-providers' },
    {
      type: 'code',
      language: 'python',
      code: `from branespace.plugin_api.contracts.tools.image_generate_v2 import ImageGenerationRequest
from branespace.plugin_api.contracts.tools.web_search_v1 import WebSearchRequest
from branespace.plugin_api.runtime.provider_failure_v1 import CapabilityProviderFailure`,
    },
    {
      type: 'paragraph',
      text: 'Image generation and Web search are separate high-risk capabilities. A provider registers its handler and exact contract sidecar, then declares its provider class, egress class, optional connection type, and closed provider options through the host-supplied context. Cloud credentials belong to connection secret references, not the manifest, settings, request, or provider option list.',
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'Available is not selected or authorized',
      text: 'Installation and activation do not expose a tool to an Agent. Core must bind the exact role into the selected execution profile and hold its separate, current, revocable grant. Search evidence remains untrusted evidence, and an uncertain external effect is never automatically retried.',
    },
  ],
};

export const pluginLifecycle: DocPage = {
  slug: 'plugin-lifecycle',
  title: 'Lifecycle and local testing',
  summary: 'Exercise each lifecycle boundary explicitly in a disposable Branespace home.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Use a disposable personal home',
      text: 'These local lifecycle commands do not deploy plugins into a shared managed service. Do not initialize or migrate an administrator’s shared namespace from a teammate client. Personal plugin catalogs, service code admission and startup storage-provider maintenance have different owners.',
    },
    { type: 'heading', level: 2, text: 'Discover and install' },
    {
      type: 'code',
      language: 'shell',
      code: `export CORE_CATALOG=/absolute/path/to/branespace/plugins
export MY_CATALOG=/absolute/path/to/my-catalog
export DEV_HOME="$(mktemp -d /tmp/branespace-plugin-dev.XXXXXX)"

branespace init --home "$DEV_HOME"

branespace plugins list \
  --home "$DEV_HOME" \
  --plugin-source-root "$CORE_CATALOG" \
  --plugin-source-root "$MY_CATALOG"

branespace plugins install com.example.provider.my_text_transform \
  --home "$DEV_HOME" \
  --plugin-source-root "$CORE_CATALOG" \
  --plugin-source-root "$MY_CATALOG"`,
    },
    { type: 'heading', level: 2, text: 'Enable, preflight, and activate' },
    {
      type: 'code',
      language: 'shell',
      code: `branespace plugins enable com.example.provider.my_text_transform \
  --home "$DEV_HOME"

branespace plugins preflight \
  --home "$DEV_HOME" \
  --plugin-source-root "$CORE_CATALOG" \
  --plugin-source-root "$MY_CATALOG"

branespace plugins activate com.example.provider.my_text_transform \
  --home "$DEV_HOME" \
  --plugin-source-root "$CORE_CATALOG" \
  --plugin-source-root "$MY_CATALOG"`,
    },
    {
      type: 'paragraph',
      text: 'Keep both catalogs present through the exercise. Install, preflight, and activation do not prove that a referenced steward package can be resolved; runtime composition performs that exact join. Preflight is a read-only diagnostic and can exit successfully while reporting blocked items, so inspect its report. Activation fails nonzero when it cannot proceed; it stages bound runtime artifacts and executes declared plugin-private SQL migrations, so it is a mutating step. Activation still does not grant runtime permission or select the provider for an operation.',
    },
    { type: 'heading', level: 2, text: 'Updating an installed runtime', id: 'plugin-update' },
    {
      type: 'paragraph',
      text: 'A plugin version identifies exact runtime bytes. If those bytes change, publish a new plugin version, then install, enable, preflight, and activate that version in the intended home. The supervised Web Shell reconciles approved runtime changes and reconnects as needed; a separately managed serving process must load the newly activated runtime. Restarting alone does not upgrade an installed plugin, and reusing an installed version for different runtime bytes is rejected. Review compatible providers, saved Profiles, and grants after an update.',
    },
    {
      type: 'links',
      items: [{ label: 'Update plugins in the Web Shell', href: '/plugin-updates', description: 'Update all composes normal lifecycle operations, then Finish update setup reviews affected dependencies.' }],
    },
    { type: 'heading', level: 2, text: 'Replace settings as one document', id: 'plugin-settings' },
    {
      type: 'code',
      language: 'shell',
      code: `printf '%s\n' '{"example":"value"}' |
branespace plugin-settings replace com.example.provider.my_text_transform \
  --home "$DEV_HOME" \
  --plugin-source-root "$CORE_CATALOG" \
  --plugin-source-root "$MY_CATALOG" \
  --settings-json-stdin \
  --expect-absent`,
    },
    {
      type: 'paragraph',
      text: 'Settings replacement is a complete-document compare-and-swap. Use --expect-absent only for the first write; after plugin-settings read, use --expected-revision with the exact current revision. The example key is illustrative and must be replaced by a document accepted by your plugin’s closed settings_schema. Never put secret values in it.',
    },
    { type: 'heading', level: 2, text: 'Load and inspect the runtime route' },
    {
      type: 'code',
      language: 'shell',
      code: `branespace capability-routes inspect \
  --home "$DEV_HOME" \
  --plugin-source-root "$CORE_CATALOG" \
  --plugin-source-root "$MY_CATALOG" \
  --capability-name agent.run.sequential.response.transform \
  --provider-id com.example.provider.my_text_transform.default`,
    },
    {
      type: 'paragraph',
      text: 'Activation does not runtime-load Python. This inspection does not persist a route selection, but it composes the active runtime in a fresh process: activated plugin Python is imported and executed as the current operating-system user with containment=none. Inspect only reviewed plugin sources. Do not rely on the command’s exit code alone: require “Capability route: selected”, the exact selected_provider_id, no lifecycle or activation error, and zero source, conflict, import, entrypoint, and provider-validation failure counts. Starting branespace serve also loads, mounts, and starts active runtimes.',
    },
    { type: 'heading', level: 2, text: 'Testing checklist' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Unit-test exact valid inputs plus empty, maximum, malformed, oversized, wrong-type, aliasing, and exception cases.',
        'If the provider claims deterministic behavior, prove identical output from the same canonical input; determinism is recommended hardening, not a generic public-text contract guarantee.',
        'Prove the input is unchanged and the result shares no mutable container with it.',
        'Prove errors contain no candidate text or secret-bearing values.',
        'Install and activate from a fresh process and disposable home.',
        'Invoke through the real operation surface with explicit selection and approval.',
        'Restart and inspect durable lifecycle state; do not assume an interrupted operation resumes.',
      ],
    },
  ],
};

export const frontendExtensions: DocPage = {
  slug: 'frontend-extensions',
  title: 'Application plugins and sandboxed views',
  summary: 'Declare record views, workspace editors with Agent tools, and read-only previews for files in a conversation.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Canonical authority and placement',
      text: 'Core-local records belong to Core’s selected canonical store, which can use an admitted database adapter. The local home still has separate object and credential custody. Plugin data-authority selection is a different decision from choosing Core storage; this personal application-view surface is not a claim of managed multi-user availability.',
    },
    {
      type: 'table',
      columns: ['Manifest family', 'Responsibility'],
      rows: [
        ['domain_record_types', 'Closed record schema plus stable/version brane, relation, event, display, reference, and semantic-field identities.'],
        ['domain_record_presentations', 'Inert create, read, update, and delete form declarations rendered and controlled by the trusted host.'],
        ['view_types', 'A packaged classic-JavaScript entry and optional CSS for each sandboxed view. Workspace views can also declare file actions, workers and live Agent access.'],
        ['domain_record_authority', 'Selects one canonical authority mode. Omission is Core-local; explicit modes may also be plugin-local or external when their specialized contracts are available.'],
      ],
    },
    { type: 'heading', level: 2, text: 'A bounded view declaration', id: 'view-type-declaration' },
    {
      type: 'code',
      language: 'json',
      code: `{
  "entrypoints": {},
  "runtime_artifacts": ["web/entries.js", "web/entries.css"],
  "view_types": [
    {
      "view_type_id": "example.entries.view.v1",
      "title": "Entries",
      "description": "Review and manage entries.",
      "script_path": "web/entries.js",
      "style_path": "web/entries.css",
      "record_access": [
        {
          "record_type_id": "example.entry.v1",
          "operations": [
            "query",
            "read",
            "present_create",
            "present_update",
            "present_delete"
          ]
        }
      ]
    }
  ]
}`,
    },
    {
      type: 'paragraph',
      text: 'A frontend-only application can use empty entrypoints and list its declared view assets and resources in runtime_artifacts. The host verifies packaged classic JavaScript and optional CSS. A mixed plugin can also contribute a Python runtime, capability providers, construction operators or relevance providers.',
    },
    { type: 'heading', level: 2, text: 'Record-view bridge', id: 'sandbox-view-bridge' },
    {
      type: 'code',
      language: 'text',
      code: `branespace.sandbox_view.bridge.v1

domain_records.query
domain_records.read
domain_records.present_create
domain_records.present_update
domain_records.present_delete`,
    },
    {
      type: 'paragraph',
      text: 'The host runs the view in an opaque-origin iframe with exactly sandbox="allow-scripts". The frame receives no bearer, generic transport, record writer, connection, secret, or cross-plugin data API. The three present_* calls do not mutate; they request trusted host-owned forms. The host later validates and submits any canonical mutation from its own UI, and tombstone confirmation is always host-owned. Delete creates a logical tombstone rather than claiming physical erasure. Present operations require matching same-manifest presentation declarations.',
    },
    {
      type: 'paragraph',
      text: 'Current host-owned form controls are text, email, tel, multiline_text, select, tags, integer, and record_reference. A presentation is inert schema and copy; it does not execute plugin code or confer authority.',
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'Consent reduces authority; it is not process isolation',
      text: 'Record-access views require the host’s scoped in-memory consent, bound to the exact plugin release, declaration, assets and record scopes. Close, refresh, drift, disablement or revocation tears down that access. The captured-result profile described below has a separate automatic-presentation rule. The opaque sandbox and child CSP reduce ambient authority, but current source does not claim confidentiality from malicious code, main-thread availability or an OS sandbox. Install only reviewed views for sensitive records.',
    },
    { type: 'heading', level: 2, text: 'Workspace files and workers', id: 'workspace-files' },
    {
      type: 'paragraph',
      text: 'Use workspace placement and bridge_version 5 for a file-based editor. Bridge v6 retains the same file and worker APIs and adds Agent document handlers. The host supplies window.braneView. Declare just the file actions your editor uses in file_access.',
    },
    {
      type: 'table', columns: ['Declaration', 'App API and ownership'],
      rows: [
        ['file_access', 'files.open() returns a user-selected Blob. files.save() and files.export() take a snapshot. Each disk write requires a trusted Shell action. files.release(target) forgets a previous destination.'],
        ['resources', 'Package each named data or worker resource in runtime_artifacts. Use readAsset(resourceId) to read a verified data resource.'],
        ['worker_access', 'Declare true and name a worker resource to use createWorker(resourceId). The worker belongs to the mounted app.'],
        ['agent_access (v6)', 'Name a describe and a propose contract owned by the release. Open conversation creates or reopens a chat owned by this app window and document.'],
      ],
    },
    {
      type: 'links',
      items: [{ label: 'Workspace Agent SDK', href: '/workspace-agent-sdk', description: 'Register the current draft, let the editor validate proposals and implement a human-controlled preview.' }],
    },
    { type: 'heading', level: 2, text: 'Preview a saved conversation file', id: 'file-previews' },
    {
      type: 'paragraph',
      text: 'For a read-only file particle, declare a contextual view with bridge_version 7. Its subject_access identifies one file format. Package the script as a runtime artifact. The following example matches a Shumbark scene.',
    },
    {
      type: 'code',
      language: 'json',
      code: `{
  "view_type_id": "shumbark.scene.preview.v1",
  "title": "3D scene",
  "description": "Explore a saved Shumbark scene.",
  "bridge_version": 7,
  "placement": "contextual",
  "script_path": "web/shumbark-preview.js",
  "record_access": [],
  "operation_access": [],
  "subject_access": [{
    "kind": "file_version",
    "media_type": "application/vnd.branespace.shumbark",
    "extensions": [".shumbark"],
    "magic": "SHUMBARK",
    "max_bytes": 16777216
  }]
}`,
    },
    {
      type: 'code',
      language: 'javascript',
      code: 'const { name, mediaType, sizeBytes, sha256, capturedAt, blob } = await window.braneView.request("context.read");',
    },
    {
      type: 'paragraph',
      text: 'Use a nonempty printable ASCII byte prefix for magic and a size limit of up to 16 MiB. The host checks the installed renderer, conversation ownership, saved version, suffix, size and prefix. A specific stored media type must agree. Generic binary files can qualify through the other checks. Two matching renderers prevent automatic opening. The frame receives the Blob and metadata for that version. Model sharing needs separate approval.',
    },
    { type: 'heading', level: 2, text: 'Captured tool-result views', id: 'captured-results' },
    {
      type: 'paragraph',
      text: 'A compatible local, secretless typed tool may opt in to one bounded presentation snapshot after successful settlement. The host retains only that declared snapshot with the exact invocation and conversation provenance; failed or uncertain calls publish none. Discovery does not expose the result bytes, and reading a retained result neither reruns the tool nor reuses its execution grants.',
    },
    {
      type: 'paragraph',
      text: 'Eligible captured-result particles automatically mount verified installed view assets. Their bridge exposes only the assigned historical snapshot and appearance, with no record query or mutation methods. Revoke automatic view closes the frame, fences pending reads and stores a browser-local per-particle opt-out. Manual opening is then required. Missing preference access disables automatic opening, and failed preference saves are reported. This does not make general record-access views automatically authorized.',
    },
    {
      type: 'paragraph',
      text: 'A compatible renderer update from the same installation can present older results automatically when the view type and read-only result contract still match. The host checks the original successful capture and current source authority. Changing a module setting cannot retarget the snapshot to another dataset. A new theme updates the mounted view in place.',
    },
    { type: 'heading', level: 2, text: 'Canonical authority is singular', id: 'record-authority' },
    {
      type: 'table',
      columns: ['Mode', 'Meaning'],
      rows: [
        ['core_local', 'Core owns canonical branes, versions, relations and events through its selected store, with separately owned content-object custody. This authority name does not mean SQLite-only or physically local.'],
        ['plugin_local_provider', 'The selected same-release provider owns logical canonical truth in a host-custodied private database. The contract leaf exists, but current source does not expose a general external runtime registration path.'],
        ['external_provider', 'The selected remote service is canonical through an exact provider and connection. Core creates no local mirror, dual-write, or fallback dataset.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'A plugin may expose a closed storage-mode setting such as local or supabase and exhaustively map each mode to its authority and relevance route. Switching modes selects a distinct dataset; it does not copy, synchronize, delete, or silently fall back. Remote provisioning remains explicit and plugin-owned.',
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'Remote mutation and secret discipline',
      text: 'External mutations use exact compare-and-swap and action-idempotency facts. Preserve outcome_unknown after ambiguous dispatch; never automatically retry it, and reconcile only through the exact read-only inspect_action path. In the current Supabase examples, project_url is ordinary connection configuration while secret_key is an elevated secret reference that never belongs in browser data, plugin settings, logs, prompts, or evidence.',
    },
  ],
};

export { textTransformManifest };
