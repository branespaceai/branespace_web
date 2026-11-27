import boardManifest from './examples/agent-board/plugin.json?raw';
import boardManifestUrl from './examples/agent-board/plugin.json?url&no-inline';
import boardScript from './examples/agent-board/board.js?raw';
import boardScriptUrl from './examples/agent-board/board.js?url&no-inline';
import type { DocPage } from './types';

export const workspaceAgentExample: DocPage = {
  slug: 'workspace-agent-example',
  title: 'Build an Agent-enabled board',
  summary: 'A complete two-file workspace plugin that lets the Agent read a board and preview a new card. Apply, Discard and Undo run in the editor.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'Create an agent-board directory in a local plugin source catalogue. Save these two files side by side. The board keeps its cards in memory, so you can practise staging and undoing an edit without writing a document to disk.',
    },
    {
      type: 'links', items: [
        { label: 'Download plugin.json', href: boardManifestUrl, download: 'plugin.json', description: 'The complete manifest with both capability contracts.' },
        { label: 'Download board.js', href: boardScriptUrl, download: 'board.js', description: 'The workspace view, document handlers and review controls.' },
      ],
    },
    { type: 'heading', level: 2, text: 'plugin.json', id: 'manifest' },
    { type: 'code', language: 'json', code: boardManifest.trimEnd() },
    { type: 'heading', level: 2, text: 'board.js', id: 'board-script' },
    { type: 'code', language: 'javascript', code: boardScript.trimEnd() },
    { type: 'heading', level: 2, text: 'Try the board', id: 'try-it' },
    {
      type: 'list', ordered: true,
      items: [
        'Use a disposable personal Core home with a working tool-capable Agent profile. Include the parent of agent-board among that Core’s plugin source roots. Install, enable and activate ai.example.board through the usual plugin lifecycle.',
        'Choose + View → Board and authorize the view if prompted. In the board, select Open conversation and choose a tool-capable Agent profile. Ask “What is on my board?” and review the recipients. The initial card is “Write release notes”.',
        'Ask “Add a card called Check the lights.” The title appears in the preview. Ask to rename the pending card to “Check the studio lights.” Choose Apply to add that final title. Choose Undo to restore the original board.',
        'Try proposing the existing title “Write release notes”. The editor rejects duplicates and the Agent can use its explanation to offer another title. Discard a valid preview to leave the card list as it was.',
      ],
    },
    {
      type: 'links', items: [
        { label: 'Install and activate a local plugin', href: '/plugin-lifecycle', description: 'Pass your source catalogue and disposable home to the lifecycle commands.' },
        { label: 'Workspace Agent SDK reference', href: '/workspace-agent-sdk#open-document', description: 'Adapt the handlers, schemas and preview lifecycle to your editor.' },
      ],
    },
  ],
};
