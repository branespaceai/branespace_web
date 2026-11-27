import type { DocPage } from './types';

export const agentInApps: DocPage = {
  slug: 'agent-in-apps',
  title: 'Use the Agent in an app',
  summary: 'Work on an open scene, timeline or other draft with the Agent. Preview changes in the app and decide what to apply.',
  availability: 'source',
  blocks: [
    {
      type: 'paragraph',
      text: 'In the personal Web Shell, each app window has a private conversation for its open document. The Agent can work with the unsaved draft after you review sharing. Other open chats keep their own history and tools.',
    },
    { type: 'heading', level: 2, text: 'Open the conversation', id: 'open-conversation' },
    {
      type: 'list', ordered: true,
      items: [
        'Choose + View and open the installed app. If the Shell asks to open that release, review it and select Authorize exact release and open.',
        'Open or create your document. Use Open conversation in the app’s menu. The chat is named for the app and document. You can move or resize it and keep editing while it is open.',
        'Choose a tool-capable Agent profile in this chat. If the current profile cannot use app tools, select Choose a compatible profile. Ask for a change and review the document and named recipients before sharing.',
        'Inspect the preview in the app. Ask for a refinement in the same chat, choose Discard, or choose Apply to make one undoable edit. Use the app’s Save action when you want to write the file.',
      ],
    },
    { type: 'heading', level: 2, text: 'Try it in a studio', id: 'studio-examples' },
    {
      type: 'table', columns: ['App', 'Try asking', 'What to look for'],
      rows: [
        ['Shumbark Studio 3D', 'With a table in the scene, ask “Add four chairs around the table, warm evening light and a pendant above it.” Then try “Make the chairs wooden.”', 'Inspect the scene in the viewports. You can refine the pending objects before Apply. One Undo restores the scene from before the edit.'],
        ['Cutroom Studio', 'With a video track in the timeline, ask “Preview a two-second title reading Amber Table at the start.” Then ask for a different title.', 'Check the title, track and timing. Apply adds the final title to the cut as one edit.'],
      ],
    },
    { type: 'heading', level: 2, text: 'Who sees the draft and chat history?', id: 'sharing' },
    {
      type: 'paragraph',
      text: 'The sharing review names the model, provider and connection involved. Depending on your profile, it also lists Memory and its models, image generation, Web search or connected tool destinations. A tool marked “when used” receives its input only if the Agent calls it. For an entirely local workflow, choose a local model and local recipients throughout the profile.',
    },
    {
      type: 'paragraph',
      text: 'One confirmation covers reads and previews for this chat, document window, app release and reviewed profile. Other Run and tool approvals still apply. If a later turn would share this chat’s history with a new model, connection or service, the Shell lists the new recipients and asks once before sharing. You can cancel and return to the previous profile.',
    },
    {
      type: 'paragraph',
      text: 'Closing the chat window hides it. Open it again in the same app window and document to pick up the same conversation and consent. Opening a second app window or replacing the document creates a separate chat. Closing the document ends live access to its draft. The saved chat can contain details from the draft and keeps its reviewed history recipients across restarts.',
    },
    { type: 'heading', level: 2, text: 'If you cannot get a preview', id: 'troubleshooting' },
    {
      type: 'table', columns: ['What you see', 'What to do'],
      rows: [
        ['Open conversation is missing', 'Look in the app’s own menu with a document open. The installed workspace view needs the v6 Agent integration and a compatible personal Shell. A read-only 3D file card has its own controls.'],
        ['The Shell asks for an Agent profile with tool support', 'Select Choose a compatible profile. The selection applies to this app chat. Basic Inference and Router profiles cannot operate the live editor.'],
        ['The document changed after the Agent read it', 'Ask the Agent to read the current scene or timeline and propose again. The app checks the revision before applying a preview.'],
        ['The window closed before a preview was confirmed', 'Reopen the document and inspect the draft before asking again. A proposal already sent to a lost window can have an unknown outcome. Branespace leaves that proposal unretried. A hosted model request already sent may still incur a charge.'],
      ],
    },
    {
      type: 'links', items: [
        { label: 'Choose an Agent profile', href: '/agent-profiles#profile-families', description: 'Select a tool-capable engine and model, then configure Memory and tools.' },
        { label: 'Add Agent support to a plugin', href: '/workspace-agent-sdk', description: 'Expose your own editor’s draft and proposal format through the workspace SDK.' },
      ],
    },
  ],
};
