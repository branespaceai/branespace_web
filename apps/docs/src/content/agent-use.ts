import type { DocPage } from './types';

export const agentProfilesAndTools: DocPage = {
  slug: 'agent-profiles',
  title: 'Agent profiles, Memory, and tools',
  summary: 'Choose Agent providers, Memory and tools, use enabled skills, and distinguish Run context from related-message retrieval.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Personal Agent profiles',
      text: 'This guide covers personal Core. Managed service model profiles have their own access rules. Local Vector Memory keeps its collection in the selected Core database. The profile and its permissions determine which Memory and model providers can receive data.',
    },
    {
      type: 'paragraph',
      text: 'Create and edit profiles in System → Settings → Profiles. A profile is durable desired composition, not proof that every provider is installed, current, configured, reachable, or authorized. The composer lists profiles that are valid for its current run family and refreshes provider-backed options from the active runtime.',
    },
    { type: 'heading', level: 2, text: 'Create or edit a profile', id: 'profile-wizard' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Choose Create profile, or Edit beside an existing profile. Purpose offers Basic Inference, Agent, and Router. A Router selects from existing saved profiles; its separate guide covers the routing wizard. Agent plans, decomposes a goal into tasks and subtasks, uses its selected capabilities, and checks results; the current engine executes this within one worker and does not spawn child agents.',
        'Use Next and Previous, or the step navigation, to work through Agent & model, optional Memory, Computer, and Tools & connections as appropriate for the chosen type. Info icons explain the settings and are also available on keyboard focus.',
        'In Memory, choose Off or Use a Memory collection. Select an existing collection from the chosen plugin, or Create a separate collection and give it a name. A new collection begins storing data when the first memory is retained; no database setup is needed.',
        'Check or manage this collection opens collection health, embedding target, and rebuild controls within the Memory step. These controls have their own explicit save or approval and apply independently of the profile draft.',
        'Review shows the selected configuration and any missing choices. Finish saves the profile. Moving between steps preserves the draft; Cancel discards unsaved profile changes. Saving does not start an agent or grant tool permissions.',
      ],
    },
    {
      type: 'paragraph',
      text: 'Embedding profiles use the same guided arrangement: Purpose, Embedding model, and Review. Refreshing available models preserves the current selection. Saving an embedding profile does not change Memory settings or rebuild existing indexes. Existing run profiles retain their run type when edited; create another profile to use a different type.',
    },
    { type: 'heading', level: 2, text: 'Choose a profile family', id: 'profile-families' },
    {
      type: 'table',
      columns: ['Family', 'Exact composition'],
      rows: [
        ['Basic Inference', 'Agent engine plus one inference provider and exact model ID for a direct response.'],
        ['Agent', 'Agent engine, compatible model and computer, with optional Memory, image-generation/Web-search roles, and selected MCP or typed tools. Add or remove tools by editing this same profile; a separate tool profile is not required.'],
        ['Router', 'A routing provider and a finite selection of saved Basic Inference or compatible Agent profiles. It chooses one destination for each submitted task; that destination retains its own permissions.'],
      ],
    },
    {
      type: 'links',
      items: [{ label: 'Use the Agent in an app', href: '/agent-in-apps', description: 'Choose a tool-capable Agent to review and refine an unsaved document in its editor.' }],
    },
    {
      type: 'paragraph',
      text: 'Load available models or compatible capabilities before saving. Provider labels distinguish providers that expose the same model ID. “Make default” changes the default for Basic Inference or Agent. All Agent profiles share one default, including those with selected tools. Adding tools preserves the profile identity, creation history, existing selections and default, while current Runs retain their original configuration.',
    },
    { type: 'heading', level: 3, text: 'Model choice and reasoning effort', id: 'model-preferences' },
    {
      type: 'paragraph',
      text: 'In Agent & model, fetch the models available on your connection or enter an exact model ID to check. For an app editor, choose a model that can use tools. For image inspection, use an image-input model and save Text and files. The wizard can suggest file input when the model reports support. Web search and image generation use separate roles.',
    },
    {
      type: 'paragraph',
      text: 'Where the provider offers Reasoning effort, set a default under Settings → Connections. To use a different level for one saved profile, open its details in Settings → Profiles, choose Reasoning effort and select Save reasoning effort. Use connection setting restores inheritance. The preference applies to new requests. Models that cannot use the selected level use their own default.',
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'Selection is not authority',
      text: 'The selected profile still needs every exact current grant required by its agent, leaf model, conversation-context disclosure, Memory, computer, image-generation, and Web-search roles. Each non-leaf grant is independently revocable. Authorization never submits a Run or silently retries one.',
    },
    { type: 'heading', level: 2, text: 'Remember the composer selection', id: 'composer-selection' },
    {
      type: 'paragraph',
      text: 'The composer remembers your explicit profile selection in this browser, including a Router profile, and restores it for new conversations and after restarts when that profile is still available. Browser storage must be available; another browser or cleared site data does not carry this preference. It is separate from Make default and does not save profile edits, grant access, or change an existing Run.',
    },
    { type: 'heading', level: 2, text: 'Learned Memory and collections', id: 'profile-memory' },
    {
      type: 'table',
      columns: ['Choice', 'Behavior'],
      rows: [
        ['Off', 'The autonomous run uses no Memory recall or observation provider. Other context admitted by the exact conversation profile remains separate.'],
        ['Use a Memory collection', 'The profile binds matching recall and observe providers plus one named Memory collection. The provider’s retention and embedding targets remain its own exact settings.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Profiles using the same Memory plugin and collection can recall the same retained facts. Choose a separate collection to keep them apart. A provider with observation enabled can retain lasting details from new turns. Earlier chats are not retrospectively processed when you enable Memory.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Embedding-generation mismatch recovery',
      text: 'Open System → Settings → Profiles and choose Memory collections from the category menu. Select the collection used by your Run profile and refresh its status. Compatible embeddings need no rebuild: retry your message. An unrelated provider code update preserves the stored vector identity when all declared embedding semantics match. A real model, revision, dimension or preprocessing change needs a rebuild; deleting conversations or inventing a new collection is unnecessary.',
    },
    { type: 'heading', level: 2, text: 'Rebuild a Memory collection', id: 'rebuild-memory' },
    {
      type: 'list', ordered: true,
      items: [
        'In Profiles → Memory collections, review the current index and selected embedding model. To change the target, select a saved Embedding profile and choose Use embedding profile for Memory. The setting applies to all collections using that plugin. Each collection keeps its current index until its replacement is ready.',
        'When the collection needs a rebuild, check the collection and recipient, then choose Approve and rebuild collection. This authorizes one job and its batches using the named model and saved connection. A cloud provider receives the learned memories in that collection and may charge for the work.',
        'Return to Memory collections after a reload or restart and choose Refresh collection to see the saved progress. If starting the job was interrupted, choose Check the previous start to look up the original request.',
      ],
    },
    { type: 'heading', level: 3, text: 'Recover an interrupted rebuild', id: 'rebuild-recovery' },
    {
      type: 'table', columns: ['What you see', 'What to do'],
      rows: [
        ['Paused (embedding outcome unconfirmed)', 'The model may already have processed a batch. Core pauses to avoid sending it twice. Choose Cancel rebuild to discard the unfinished index. Once cancellation finishes, review and approve a fresh rebuild if you still want one. It can send those memories again.'],
        ['Waiting for verification', 'The database has yet to confirm the replacement table, its access permissions or its index. Choose Check again when offered. It inspects the existing database state. A confirmed step allows the rebuild to continue. If the check is inconclusive, the current index stays in use and you can check later or cancel.'],
        ['Check recovery outcome', 'A previous verification request has an uncertain result. Use this action to inspect that request before deciding whether another check is needed.'],
      ],
    },
    { type: 'heading', level: 3, text: 'Browse and forget saved memories', id: 'saved-memories' },
    {
      type: 'paragraph',
      text: 'Open System → Modules → Local Vector Memory → Open Saved memories. Review access to the installed view if prompted. Search the table or page through it, newest first. Expand a group of identical entries on the page to inspect each copy. Forget asks you to confirm the specific revision before removing it from active recall. Private history can remain.',
    },
    {
      type: 'paragraph',
      text: 'When this plugin observes a recognized wording of a fact already active in the same collection, it keeps the first wording. Different people, owners and conflicting details can have separate entries. Similar wording alone does not authorize replacing a fact. If a new detail is missing, check which destination handled that turn and whether it had Memory observation enabled.',
    },
    { type: 'heading', level: 2, text: 'Skills available to the Profile', id: 'profile-skills' },
    {
      type: 'paragraph',
      text: 'Installing a skill through the Skills manager enables and activates its plugin. Current native and function-tool conversation Agent Profiles receive its name and description automatically; no extra Profile membership switch is required. Invoke $name within a message or /name at its start to select it explicitly, or let the Agent load relevant instructions progressively. Disable the owning plugin to remove its skills from future Runs.',
    },
    { type: 'heading', level: 2, text: 'Related messages and the current request', id: 'related-context' },
    {
      type: 'paragraph',
      text: 'Related-message particles use a separate relevance index across active conversations and can use every eligible message in the current conversation. Turning Profile Memory off does not turn off that retrieval path. Particle feedback changes contextual priority; displaying or voting on a particle does not itself authorize supplying it to an Agent.',
    },
    {
      type: 'paragraph',
      text: 'Conversation history, artifacts, Memory, skills and tool results support the current submitted goal. They do not reactivate earlier tasks. Existing stored answers preserve their original text, so test changes to the Agent engine with a fresh turn. An Authorize this profile request concerns that Profile’s exact current grants and remains separate from relevance query and indexing permissions.',
    },
    {
      type: 'links',
      items: [
        { label: 'Conversation composer, queue, and activity', href: '/conversation-workspace', description: 'Paste attachments, steer supported jobs and inspect time, tokens and tools.' },
        { label: 'Scheduled tasks', href: '/scheduled-tasks', description: 'Submit this profile’s instructions on a recurring calendar or at a future time.' },
        { label: 'Skills as plugins', href: '/skills', description: 'Import, author, invoke and disable skill packages.' },
        { label: 'Related messages and feedback', href: '/related-messages', description: 'Set up retrieval, adjust usefulness and understand its separate embedding path.' },
      ],
    },
    { type: 'heading', level: 2, text: 'Image generation and Web search', id: 'native-agent-tools' },
    {
      type: 'paragraph',
      text: 'In Tools & connections, choose a model for each tool you want. Suggestions come from the provider. For an unverified choice, Check and use model sends a real compatibility request with synthetic content and may incur a provider charge. You can cancel the choice or keep the tool off.',
    },
    {
      type: 'paragraph',
      text: 'Current conversation-capable autonomous profiles can expose exact image.generate.v2 and web.search.v1 roles when Core has bound compatible providers. The Agent may choose those tools for the current submitted goal; earlier conversation, Memory, artifacts, and tool evidence are context only and cannot reactivate old work.',
    },
    {
      type: 'list',
      items: [
        'A tool-capable profile does not guarantee the model will choose a tool. It makes only the bound, authorized roles available to the Agent strategy.',
        'Web search and image generation are independent high-risk capabilities with their own provider, destination, model or service option, egress, connection, and grant facts.',
        'Search titles, answers, and URLs are untrusted external evidence. They grant no browser, network, computer, instruction, or truth authority.',
        'The current v4 function-tool profile presents one callable catalogue per inference step, covering its selected tools and bound Web search, image, computer, file and skill operations. A task may need several inference steps and tool calls within its approved Run limits. Assistant prose is not parsed as executable action JSON.',
        'An uncertain downstream or physical-world effect remains explicit and is never automatically retried.',
      ],
    },
    {
      type: 'paragraph',
      text: 'The inference model and the Web search provider are independent choices. A compatible tool-calling local model can use a search plugin such as Brave Search; it does not need vendor-native Web search. Model providers own translation to their inference service, while Core retains tool selection, validation and permissions. Older saved profiles retain their contract; using the unified v4 path requires compatible providers and an explicit profile review.',
    },
    { type: 'heading', level: 2, text: 'OpenAI Web search action budget', id: 'web-search-budget' },
    {
      type: 'paragraph',
      text: 'Open System → Settings → Connections, edit the OpenAI connection used by Web search, and adjust Web search action budget. The default is 8 and the accepted range is 1–32. The connection setting web_search_action_budget becomes the provider request’s max_tool_calls. It counts searches, page opens and find-in-page actions within one Web search invocation; it is not a limit on searches across the whole conversation.',
    },
    {
      type: 'paragraph',
      text: 'This is a requested cost control, not a guaranteed execution ceiling. A completed response with a valid answer and at least one completed search action can remain usable when other known actions failed or are unfinished. Those actions are discarded from action-derived source evidence and their statuses are not changed to success. A budget overrun or discarded-action diagnostic alone does not mean the Agent Run failed. Incomplete responses, transport timeouts, invalid evidence or unknown action statuses still fail validation; they are not automatically retried.',
    },
    { type: 'heading', level: 2, text: 'Current provider examples', id: 'agent-provider-examples' },
    {
      type: 'table',
      columns: ['Provider', 'Current source roles and boundary'],
      rows: [
        ['OpenAI', 'Inference, embeddings, image generation, and Web search through separately bound contracts. Credentials are connection secret references.'],
        ['Anthropic', 'Chat inference. Use a workspace API key from the Claude Console, leave Base URL at its default and choose Fetch models. For an embedding model, select a provider that offers embeddings.'],
        ['Ollama', 'Local inference and embeddings. Use an existing daemon and model, or review runtime installation and model downloads in personal onboarding on a supported host. Setup starts after your approval.'],
        ['Brave Search', 'Exact web.search.v1 service role through one configured API-key connection. It is independent of the selected inference provider.'],
      ],
    },
    { type: 'heading', level: 2, text: 'MCP tools, OAuth, and response filters', id: 'mcp-approvals' },
    {
      type: 'paragraph',
      text: 'An Agent profile can save a finite selection of exact typed and MCP tools in Tools & connections. MCP connections support anonymous HTTPS, Bearer tokens, or OAuth through separate setup paths. Custom OAuth sources can be created and authorized through the Connections wizard. Use compatible Core, Agentic Engine, and model-provider sources together.',
    },
    {
      type: 'paragraph',
      text: 'Allow once covers the displayed call. When offered, Allow for this request covers the reviewed tool and source for this prompt. Allow all for this request covers the selected tools listed on one MCP connection, including any shown as able to make changes. Approval details contains the longer-lived conversation and profile choices. Review or revoke those choices under the profile’s remembered approvals.',
    },
    {
      type: 'paragraph',
      text: 'Run details also expose finite allowances for eligible typed reads and optional ordered response filters. Filters run after model and Memory processing, before the final text is saved to the conversation. A required filter failure withholds conversation publication while preserving the completed Run and tool receipts.',
    },
    {
      type: 'links',
      items: [
        { label: 'Create a routing profile', href: '/routing-profiles', description: 'Choose a classifier, describe destinations, and review each permission boundary.' },
        { label: 'Finish a plugin update', href: '/plugin-updates', description: 'Update active plugins together and review affected settings and access.' },
        {
          label: 'Set up MCP tools and OAuth',
          href: '/mcp-tools-oauth',
          description: 'Follow the connection, client registration, Profile, approval, filter, and recovery steps for source testing.',
        },
      ],
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'Inspect uncertain effects before retrying',
      text: 'An uncertain external effect remains outcome_unknown and is never automatically resent. Conversation and Run receipts survive refresh and restart. OAuth reconciliation can finish an already validated local publication; it does not resend an uncertain token exchange. This implementation has focused R&D verification and has not undergone release qualification.',
    },
  ],
};
