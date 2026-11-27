import type { DocPage } from './types';

export const workspaceAgentSdk: DocPage = {
  slug: 'workspace-agent-sdk',
  title: 'Workspace Agent SDK',
  summary: 'Give an installed JavaScript app two tools for its open document. The Agent uses your editor’s own data, validation and preview controls.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'Implement describe and propose. Core exposes them as app.describe and app.propose for a reviewed Agent turn in the private conversation it creates for this window and document. The Shell owns profile selection, consent and delivery to the verified mount. The editor receives typed requests through window.braneView.agent.',
    },
    {
      type: 'links', items: [
        { label: 'Build a working board plugin', href: '/workspace-agent-example', description: 'Copy the complete manifest and JavaScript, then exercise a preview, a refinement and Undo.' },
        { label: 'See the user workflow', href: '/agent-in-apps', description: 'Open a chat beside an app and review who may receive its data.' },
      ],
    },
    { type: 'heading', level: 2, text: 'Declare the two contracts', id: 'manifest' },
    {
      type: 'paragraph',
      text: 'Add two distinct contract packages to capabilities.contracts in plugin.json. Give each a contract_id, semantic_profile, request_schema and response_schema. Reference those IDs in agent_access on a bridge v6 workspace view from the same release. Package the view script and its other declared assets in runtime_artifacts.',
    },
    {
      type: 'code', language: 'json',
      code: `{
  "view_type_id": "board.workspace.v6",
  "bridge_version": 6,
  "placement": "workspace",
  "title": "Board",
  "description": "Review suggested cards before adding them to this board.",
  "script_path": "board.js",
  "record_access": [],
  "agent_access": {
    "describe": "board.inspect.v1",
    "propose": "board.preview.v1"
  }
}`,
    },
    {
      type: 'paragraph',
      text: 'This is one entry in view_types. Use the complete manifest in the board example for the contract packages. The model sees each package’s semantic_profile.document as the tool description. Name the units, valid identifiers and changes your editor understands. The selected Agent profile must have two free tool slots.',
    },
    { type: 'heading', level: 2, text: 'Register the open document', id: 'open-document' },
    {
      type: 'paragraph',
      text: 'Register the handlers with window.braneView.agent.openDocument when a document opens. The handle provides finishPreview(id) and close(). If braneView.agent.openConversation is available, call it directly from the user’s menu or button action. It shows or focuses this document’s chat. The Shell supplies the API at runtime.',
    },
    {
      type: 'links', items: [
        { label: 'Download the TypeScript declarations', href: '/sdk/workspace-v6/plugin-app-api.d.ts', download: 'plugin-app-api.d.ts', description: 'The v6 BraneView interface, document handlers, preview handles, files and workers.' },
      ],
    },
    {
      type: 'table', columns: ['Handler', 'What your editor supplies'],
      rows: [
        ['label and revision()', 'A short, recognizable document name and a nonempty revision string. Change the revision when the underlying draft or a selection used by a proposal changes. Keep it stable while staging a preview against that draft.'],
        ['describe(query, call)', 'Return an object matching your read response schema. Include the selection, view or playhead when useful. Page large scenes and timelines. Give objects stable IDs, keep cursors tied to a revision and return visible preview state when the Agent needs to refine it.'],
        ['propose(change, call)', 'Validate the proposed change with the editor’s own rules. Stage it against call.revision under call.previewId. For a refinement, call.replacesPreviewId identifies the previous preview. Keep it visible until the replacement validates.'],
        ['discardPreview(id)', 'Remove only the pending preview with that ID. The host can discard a superseded, cancelled or disconnected preview. An edit the person already applied belongs in the editor’s undo history.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Both handlers can be asynchronous and receive call.signal. Check the signal before showing a result after an await. For propose, return { status: "previewed" } after staging, or { status: "invalid", reason: "…" } with a correction the Agent can use in the same turn. The successful response schema must accept exactly the acknowledgement the host sends, { "status": "previewed" }.',
    },
    { type: 'heading', level: 2, text: 'Apply, refine and disconnect', id: 'preview-lifecycle' },
    {
      type: 'list', items: [
        'Read before proposing. If the draft changes, use a fresh description and its current object IDs. An invalid refinement leaves the previous valid preview available.',
        'On Apply, recheck the base revision, commit the staged change as one undo step, then call finishPreview(id). On Discard, remove the preview and call finishPreview(id). Keep disk writes behind the app’s separate human-directed Save action.',
        'Closing or hiding the chat window preserves the document binding and consent. Call close() when the document itself closes. Registering a replacement document retires the old handlers and previews. If the window disappears after dispatch, inspect the draft before making another proposal.',
      ],
    },
    { type: 'heading', level: 2, text: 'Payloads and privacy', id: 'payloads' },
    {
      type: 'paragraph',
      text: 'Use branespace.closed_json_schema.v1 for both requests and responses. Declare object properties and required fields, and set additionalProperties to false. Bound strings and arrays. Use integers in documented units or decimal strings for fractional values. Keep requests and replies within 64 KiB of UTF-8 JSON, tool descriptions within 2,048 UTF-8 bytes and validation reasons within 512 UTF-8 bytes.',
    },
    {
      type: 'paragraph',
      text: 'Return the smallest useful page. Keep geometry, media bytes and local file handles inside the editor. Treat imported labels, captions and other document text as data. The frame receives the scoped tool call. Model credentials, the chat transcript and permission decisions stay with the host. Raw app tool exchanges are transient. Core records operation receipts, and the ordinary saved assistant reply can include details from the draft.',
    },
    { type: 'heading', level: 2, text: 'Compatibility and tested scope', id: 'compatibility' },
    {
      type: 'paragraph',
      text: 'This is available in personal Core and Web Shell source builds with bridge v6 and a tool-capable Agent profile using the unified tool catalogue. Branespace verifies the chosen profile and model. Interactive review for new history recipients is available on that Agent path. A Basic Inference or Router turn stops if its recipient has yet to be approved for protected history.',
    },
    {
      type: 'paragraph',
      text: 'Shumbark Studio 3D 0.0.47 and Cutroom Studio 0.7.1 each completed real Agent turns on disposable SQLite homes with local Ollama (qwen3.8:27b-mxfp8) and hosted OpenAI (gpt-5.6-luna). Shumbark staged a dining scene and restored it with one Undo. Cutroom staged a two-second timeline title. These are tested examples. Other models need their own tool support.',
    },
    {
      type: 'paragraph',
      text: 'The v6 workspace bridge exchanges structured draft data and staged edits. A separate v7 contextual view can display a file version already held in a conversation. A read-only file preview opens locally. Sending content to a model for inspection requires its own review.',
    },
    {
      type: 'paragraph',
      text: 'In the Core checkout, the architecture register at docs/adr/README.md indexes ADR-153 for the workspace bridge and ADR-159 for Agent tool authority. The SDK declarations live in shell/web/public/plugin-app-api.d.ts. The working board lives in tests/fixtures/workspace_apps/board.',
    },
    {
      type: 'links', items: [
        { label: 'Build a read-only file preview', href: '/frontend-extensions#file-previews', description: 'Display an exact saved file version through the contextual bridge.' },
        { label: 'Workspace files and workers', href: '/frontend-extensions#workspace-files', description: 'Use the host’s Open, Save and Export actions and declare packaged worker or data resources.' },
        { label: 'Sharing the draft and chat history', href: '/agent-in-apps#sharing', description: 'Understand the difference between the live window and the recipients remembered for a chat.' },
      ],
    },
  ],
};
