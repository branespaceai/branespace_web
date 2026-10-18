import type { DocPage } from './types';
import { textTransformManifest } from './sdk';

export const constructionHistory: DocPage = {
  slug: 'construction-history',
  title: 'Construction History (LOS)',
  summary: 'An explicit, host-sealed sequence of immutable candidate transformations before one exact release.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Terminology',
      text: 'This documentation uses Construction History as a reader-facing analogy for the transient immutable generation chain inside a construction flow. Construction flow is the normative source and architecture term. “Linear operator stack” (LOS) is another explanatory name, not a separate public contract.',
    },
    {
      type: 'code',
      language: 'text',
      code: `producer truth
  -> immutable X0
  -> O1(X0) = immutable X1
  -> ...
  -> On(Xn-1) = immutable Xn
  -> mandatory host gate
  -> one-use destination-bound release
  -> exact sink`,
    },
    {
      type: 'paragraph',
      text: 'The producer supplies one candidate. The host seals the exact participant order before candidate content exists. Each selected operator receives one immutable generation and returns a fresh replacement of the same exact contracted subject. Only the host can advance the chain, apply the mandatory gate, and release the accepted final generation to the pre-bound sink.',
    },
    { type: 'heading', level: 2, text: 'What “agnostic” means' },
    {
      type: 'table',
      columns: ['Kernel owns', 'Operation and plugins own'],
      rows: [
        ['Opaque identities and commitments', 'The exact subject’s semantics and canonical codec'],
        ['Sealed-plan validation and total order', 'The source adapter that derives X0'],
        ['Ordered, one-shot state transitions', 'Contract-compatible endomorphic transforms'],
        ['Failure dispositions', 'Operation-specific reveal and policy facts'],
        ['Mandatory gate transition', 'The host-owned gate decision'],
        ['One-use release semantics', 'The destination-bound sink and materialization'],
      ],
    },
    {
      type: 'paragraph',
      text: 'The kernel never decodes or transforms candidate payloads. That makes the mechanism domain- and payload-agnostic. It does not mean “accept arbitrary Any values.” Every subject still needs an exact namespaced, versioned, bounded semantic contract at its boundary.',
    },
    { type: 'heading', level: 2, text: 'What plugins can do today' },
    {
      type: 'paragraph',
      text: 'Current source exposes two deliberately separate families. A plugin can implement the specialized Core-stewarded public-text response contract, or it can steward a new exact endomorphic construction.transform contract and register a generic operator through provide_construction_operator. The host installs and activates eligible contributions, but each operation still supplies the exact ordered provider tuple.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'There is no uses_los switch',
      text: 'Construction participation is contribution-specific. The exact manifest capability and matching runtime registration make an operator eligible; they do not add it to every flow. A frontend-only plugin declares neither. A mixed application may independently contribute views and operators.',
    },
    { type: 'heading', level: 2, text: 'Not a stored edit history' },
    {
      type: 'note',
      tone: 'warning',
      title: 'Transient candidate chain',
      text: 'Branespace does not currently ship a universal history API, flow ledger, browser, editable lineage, replayable series of Xi values, or a second durable truth layer. Candidate content and hashes are not retained in a generic history store.',
    },
    {
      type: 'paragraph',
      text: 'Durable branes and events still describe what exists and what happened. Construction History builds a transient candidate before one admission. Producer Runs, Moves, original response truth, and Memory observation remain unchanged by the transformation chain. The tool-conversation operation saves the admitted final text as the canonical conversation response, together with content-free construction provenance. That durable publication does not retain intermediate candidates or create a history store.',
    },
    { type: 'heading', level: 2, text: 'Current operation families' },
    {
      type: 'table',
      columns: ['Property', 'Specialized public text', 'Generic exact subject'],
      rows: [
        ['Capability', 'agent.run.sequential.response.transform', 'construction.transform'],
        ['Contract steward', 'Core Agent runtime', 'The subject-owning plugin'],
        ['Registration', 'provide_capability plus declare_provider_contract', 'provide_construction_operator only'],
        ['Stages', '0–32 explicit required ordinals', '0–32 explicit required ordinals'],
        ['Execution', 'Local, synchronous, same-process, one attempt', 'Local, synchronous, same-process, one attempt'],
        ['Current surface', 'Sequential CLI and loopback operation; tool-conversation response filters through CLI, HTTP, and Web Shell', 'Trusted local construction apply CLI'],
        ['Automatic interception', 'Never', 'Never'],
      ],
    },
    {
      type: 'links',
      items: [
        {
          label: 'Write a public-text operator',
          href: '/public-text-operator',
          description: 'Implement the public-text contract used by sequential responses and tool-conversation filters.',
        },
        {
          label: 'Safety and failure semantics',
          href: '/construction-safety',
          description: 'Understand host authority, withholding, trust, and V1 non-goals.',
        },
        {
          label: 'Publish a generic operator',
          href: '/generic-construction-roadmap',
          description: 'Steward an exact subject contract, register its operator, and test it through the local CLI.',
        },
      ],
    },
  ],
};

export const publicTextOperator: DocPage = {
  slug: 'public-text-operator',
  title: 'Write a public-text operator',
  summary: 'Build a current Construction History provider against the exact Core-stewarded contract.',
  availability: 'source',
  blocks: [
    { type: 'heading', level: 2, text: '1. Create the source manifest' },
    { type: 'code', language: 'json', code: textTransformManifest },
    { type: 'heading', level: 2, text: '2. Implement a synchronous provider' },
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
    return {
        "schema_version": 1,
        "blocks": [
            {"type": "text", "text": block["text"].replace("TODO", "DONE")}
            for block in payload["blocks"]
        ],
    }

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
      title: 'Harden before real use',
      text: 'The compact sample omits full shape, Unicode, size, alias, and fixed-error validation. A real operator must validate the exact request and result contract, return fresh data, keep failures content-free, and prove those properties with adversarial tests.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Qualification is coordinate-specific',
      text: 'Historical frozen coordinates of the host operation and an earlier first-party link-filter candidate passed canonical qualification. That private candidate is superseded. The current source checkout and this example have focused R&D evidence only. Neither inherits old qualification; every exact plugin release needs its own review, tests, and release evidence.',
    },
    { type: 'heading', level: 2, text: '3. Install and activate' },
    {
      type: 'code',
      language: 'shell',
      code: `export CORE_CATALOG=/absolute/path/to/branespace/plugins
export MY_CATALOG=/absolute/path/to/my-catalog
export DEV_HOME="$(mktemp -d /tmp/branespace-plugin-dev.XXXXXX)"

branespace init --home "$DEV_HOME"

branespace plugins install com.example.provider.my_text_transform \
  --home "$DEV_HOME" \
  --plugin-source-root "$CORE_CATALOG" \
  --plugin-source-root "$MY_CATALOG"

branespace plugins enable com.example.provider.my_text_transform \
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
    { type: 'heading', level: 2, text: '4. Select exact order' },
    {
      type: 'code',
      language: 'argument fragment · not a command',
      copyable: false,
      code: `# Append these flags to a fully authorized sequential-invoke command.
--plugin-source-root "$CORE_CATALOG" \
--plugin-source-root "$MY_CATALOG" \
--response-construction \
--response-operator-provider-id com.example.provider.my_text_transform.default`,
    },
    {
      type: 'paragraph',
      text: 'Repeat --response-operator-provider-id to declare the exact execution order. The host resolves and seals that list; enabled providers do not join automatically. The invocation still needs all ordinary exact agent, model, Memory, computer, and approval arguments for the selected sequential-run profile.',
    },
    { type: 'heading', level: 2, text: 'Use the same operator for a tool conversation', id: 'conversation-filters' },
    {
      type: 'paragraph',
      text: 'The tool-conversation operation reuses this exact public-text package with its own source, port, host gate, and conversation-publication sink. In Web Shell Run details, enable response filtering and enter installed provider IDs in order. Select the stack before initial Run approval. Installation does not select a filter.',
    },
    {
      type: 'code',
      language: 'argument fragment · not a command',
      copyable: false,
      code: '--response-construction \\\n--response-operator com.example.provider.my_text_transform.default',
    },
    {
      type: 'paragraph',
      text: 'Append these flags to agent-sessions run-tools with its ordinary Profile, conversation, goal, and approval arguments. Repeat --response-operator to preserve exact order. The older sequential-invoke surface retains its --response-operator-provider-id flag. Neither operation changes the original Run or Memory truth.',
    },
    {
      type: 'links',
      items: [
        {
          label: 'Select response filters in a conversation',
          href: '/mcp-tools-oauth#response-filters',
          description: 'Run the source-testing flow and inspect a withheld conversation response.',
        },
      ],
    },
    { type: 'heading', level: 2, text: 'Request and result shape' },
    {
      type: 'code',
      language: 'json',
      code: `{
  "schema_version": 1,
  "blocks": [
    { "type": "text", "text": "non-empty Unicode scalar text" }
  ]
}`,
    },
    {
      type: 'paragraph',
      text: 'Zero blocks is valid for the operator contract and means the candidate has no public text left. The tool-conversation gate still withholds publication when there is no publishable message text. Extra fields, empty block text, surrogate code points, more than 4,096 blocks, or more than 1 MiB of canonical UTF-8 are invalid.',
    },
  ],
};

export const constructionSafety: DocPage = {
  slug: 'construction-safety',
  title: 'Construction safety and failure semantics',
  summary: 'The host controls reveal and release; failure withholds instead of silently falling back.',
  availability: 'source',
  blocks: [
    { type: 'heading', level: 2, text: 'Host authority at every boundary' },
    {
      type: 'paragraph',
      text: 'Immediately before revealing a candidate to each stage, the host revalidates provider identity, active runtime revision, contract and sidecar, handler, permission, privacy, reveal, locality, and egress authority. Compatibility is never permission. The mandatory host gate still runs for a zero-stage flow.',
    },
    { type: 'heading', level: 2, text: 'Fail closed' },
    {
      type: 'list',
      items: [
        'Any required-stage denial, invalid result, drift, failure, or uncertainty withholds the entire disclosure.',
        'There is no automatic raw-X0 fallback, last-good fallback, provider substitution, or retry.',
        'Generic exact-subject construction reports released, withheld, failed, outcome_unknown, or inapplicable. The specialized sequential public-text result instead uses not_applicable, released, withheld, failed, outcome_unknown, or not_replayed. Unreleased states expose no candidate content in diagnostics.',
        'One-use release authority prevents a second host release, but socket delivery itself is not claimed to be exactly once.',
        'An uncertain external effect remains uncertain and must not be silently retried.',
      ],
    },
    { type: 'heading', level: 2, text: 'Conversation publication is a separate outcome', id: 'conversation-publication' },
    {
      type: 'paragraph',
      text: 'For a tool conversation, response construction runs after model completion and durable Memory readback. Core publishes the admitted final text and content-free provenance atomically through the conversation sink. Intermediate candidates and commitments stay transient; the original Run response, lifecycle, Memory facts, and generated-artifact publication rules remain unchanged.',
    },
    {
      type: 'paragraph',
      text: 'A required filter failure withholds the assistant message while the completed Run remains successful. Inspect Run and tool receipts separately from the failed conversation publication. There is no raw-response fallback, saved-response replay, or automatic rerun of the tools. An explicit empty operator stack still passes through the mandatory gate.',
    },
    { type: 'heading', level: 2, text: 'Trusted-host limitation' },
    {
      type: 'note',
      tone: 'warning',
      title: 'Policy is not a sandbox',
      text: 'Current operators execute as same-user trusted code with containment=none. Protocol rules forbid nested effects in the construction authority, but Core cannot stop a malicious same-user plugin from using ambient OS access. The final gate cannot undo content an operator already exfiltrated.',
    },
    {
      type: 'paragraph',
      text: 'A non-returning provider can delay the operation indefinitely; V1 makes no hard-cancellation guarantee. Install only reviewed plugins, and use a separate operating-system account or machine when stronger isolation is required.',
    },
    { type: 'heading', level: 2, text: 'V1 is not a workflow engine' },
    {
      type: 'paragraph',
      text: 'V1 has no optional stages, retry, fallback, type-changing transforms, streaming, parallelism, fan-in or fan-out, DAGs, nested flows, checkpoints, restart resume, hot reload, arbitrary configuration, remote operators, or effectful operators.',
    },
    { type: 'heading', level: 2, text: 'Current first-party provider' },
    {
      type: 'paragraph',
      text: 'The current source link-filter provider performs one deterministic lexical replacement of matching HTTP(S) spans with [link removed]. It stays on the specialized public-text family and must not be registered with provide_construction_operator. It is not a sanitizer, semantic safety filter, redaction-completeness guarantee, or confidentiality boundary.',
    },
  ],
};

export const genericConstructionRoadmap: DocPage = {
  slug: 'generic-construction-roadmap',
  title: 'Publish a generic Construction History operator',
  summary: 'Steward one exact endomorphic subject contract and register a typed construction.transform provider.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'Generic construction is available in current source for trusted local CLI use. The contract steward defines one bounded JSON-object subject. Compatible providers replace a value with another value of that exact contract; Core remains payload-blind while it validates identities, seals order, mediates reveal, gates release, and owns the one-use local-return sink.',
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'Generic envelope, exact semantics',
      text: 'Do not publish an untyped Any contract. The ADR-117 package needs a namespaced contract ID, semantic profile, distinct request and response schema IDs, closed JSON-object roots, and byte-identical normalized request/response schema bodies. construction.transform is always high risk.',
    },
    { type: 'heading', level: 2, text: 'Manifest contribution', id: 'generic-construction-manifest' },
    {
      type: 'code',
      language: 'text · plugin.json excerpt',
      copyable: false,
      code: `"capabilities": {
  "contracts": [
    {
      "contract_id": "construction.transform.asset_metadata.v1",
      "capability_name": "construction.transform",
      "semantic_profile": { "profile_id": "...", "media_type": "...", "document": "..." },
      "request_schema": { "schema_id": "...request...v1", "schema_language": "branespace.closed_json_schema.v1", "schema": { "...": "closed JSON-object schema" } },
      "response_schema": { "schema_id": "...response...v1", "schema_language": "branespace.closed_json_schema.v1", "schema": { "...": "the identical closed JSON-object schema" } }
    }
  ],
  "provides": [
    {
      "name": "construction.transform",
      "risk_class": "high",
      "contract_references": [
        {
          "steward_plugin_id": "com.example.metadata",
          "contract_id": "construction.transform.asset_metadata.v1",
          "contract_digest": "sha256:<digest of the exact package>"
        }
      ]
    }
  ],
  "requires": []
}`,
    },
    {
      type: 'paragraph',
      text: 'A contract-stewarding plugin publishes the package under capabilities.contracts and references it from exactly one construction.transform provision. A provider for another plugin’s subject publishes only the exact reference. One provider ID implements one contract version; use another provider ID for another contract.',
    },
    { type: 'heading', level: 2, text: 'Typed runtime registration', id: 'generic-construction-registration' },
    {
      type: 'code',
      language: 'python',
      copyable: false,
      code: `def handle(payload):
    return {
        "schema_version": 1,
        "record": {
            "classification": "shared",
            "title": payload["record"]["title"],
        },
    }

def register(context):
    context.provide_construction_operator(
        provider_id="com.example.metadata.shared_projection",
        steward_plugin_id="com.example.metadata",
        contract_id="construction.transform.asset_metadata.v1",
        contract_digest="sha256:<digest of the exact package>",
        handler=handle,
    )`,
    },
    {
      type: 'paragraph',
      text: 'The typed call atomically publishes the descriptor, handler, and exact contract sidecar. Do not use provide_capability for construction.transform and do not follow the typed call with declare_provider_contract. The synchronous function receives the deeply frozen current payload Xi, not the envelope, whole history, conversation, Run, gate, sink, or earlier generations—and returns a fresh ordinary mapping for Xi+1.',
    },
    { type: 'heading', level: 2, text: 'Invoke the trusted local surface', id: 'generic-construction-cli' },
    {
      type: 'code',
      language: 'shell',
      copyable: false,
      code: `branespace construction apply \
  --home "$DEV_HOME" \
  --plugin-source-root "$CORE_CATALOG" \
  --plugin-source-root "$MY_CATALOG" <<'JSON'
{
  "schema_id": "construction.exact_subject_request.v1",
  "schema_version": 1,
  "subject": {
    "schema_id": "construction.subject_envelope.v1",
    "schema_version": 1,
    "subject_contract": {
      "steward_plugin_id": "com.example.metadata",
      "contract_id": "construction.transform.asset_metadata.v1",
      "contract_digest": "sha256:<digest of the exact package>"
    },
    "contract_schema_id": "construction.transform.request.asset_metadata.v1",
    "payload": {
      "schema_version": 1,
      "record": { "classification": "internal", "title": "Draft" }
    }
  },
  "operator_provider_ids": ["com.example.metadata.shared_projection"]
}
JSON`,
    },
    {
      type: 'paragraph',
      text: 'Standard input is one closed atomic request. operator_provider_ids is the exact zero-to-32 ordered tuple; repeated IDs remain distinct ordinals. Core resolves every package, active artifact, handler, sidecar, and authority before X0. It quarantines ordinary plugin output, validates every replacement, runs the mandatory gate, shuts down the runtime, then projects one closed result. Exit 0 means released, 1 means another valid disposition or operation failure, and 2 means malformed input.',
    },
    { type: 'heading', level: 2, text: 'Current limits', id: 'generic-construction-limits' },
    {
      type: 'list',
      items: [
        'No HTTP, Web Shell, background, or plugin-initiated generic construction surface.',
        'No arbitrary source, gate, remote/effectful operator, durable sink, saved operator profile, automatic membership, or discovery-order execution.',
        'No retry, fallback, substitution, reordering, resume, replay, checkpoint, stream, fan-in, fan-out, or DAG semantics.',
        'Candidate generations and commitments are transient; this creates no universal history ledger, brane, event, or second canonical truth.',
        'Same-user runtime code still has containment=none; the construction protocol is not an OS sandbox or hard timeout.',
      ],
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Events and Construction History solve different problems',
      text: 'A durable lead.created-style event tells observers that a fact already happened. It should not become a blocking transformation broadcast. Construction History is the pre-release ordered transformation path for one exact candidate; ordinary observers use durable events or streams after commit.',
    },
  ],
};
