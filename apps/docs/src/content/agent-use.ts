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
      text: 'This guide covers personal Core. Managed service model profiles are a separate, bounded path: managed tools/computer actions, Memory/Relevance and routing are deferred from the first profile. The selected Core database does not itself enable or disable a plugin’s independent Memory store or grant model access.',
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
      type: 'paragraph',
      text: 'Load available models or compatible capabilities before saving. Provider labels distinguish providers that expose the same model ID. “Make default” changes the default for Basic Inference or Agent. All Agent profiles share one default, including those with selected tools. Adding tools preserves the profile identity, creation history, existing selections and default, while current Runs retain their original configuration.',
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
      text: 'A collection holds learned memories shared by profiles that use the same Memory plugin and collection name. Use default to share the existing collection, choose another existing name, or enter a new name for a separate collection. Conversation history and related-message embeddings are separate. Changing the embedding target preserves the current index until an explicitly approved rebuild succeeds. Querying Memory and forgetting one exact item are provider-private manager operations; logical forget removes the item from active query, recall, and future revectorization, but is not physical or forensic erasure and does not prevent a later distinct observation from being learned.',
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Embedding-generation mismatch recovery',
      text: 'Open System → Settings → Profiles and choose Memory collections from the category menu. Select the collection used by your Run profile and refresh its status. Compatible embeddings need no rebuild: retry your message. An unrelated provider code update preserves the stored vector identity when all declared embedding semantics match. A real model, revision, dimension or preprocessing change needs a rebuild; deleting conversations or inventing a new collection is unnecessary.',
    },
    {"type": "heading", "level": 2, "text": "Rebuild a Memory collection", "id": "rebuild-memory"},
    {"type": "list", "items": ["In Profiles → Memory collections, review the current index model and selected embedding model.", "To change the target, select a saved Embedding profile and click Use embedding profile for Memory. This updates that Memory plugin’s setting for all its collections; each existing index remains intact until its own rebuild succeeds. Merely creating an Embedding profile does not change Memory’s target.", "If a rebuild is needed, review the collection and target, then choose Approve and rebuild collection. Local providers and OpenAI/cloud providers use their existing saved connections. Cloud rebuilding sends this collection’s learned memories to the selected provider and may incur usage charges.", "That approval also authorizes the Memory plugin to use the exact selected embedding model. It creates one durable rebuild Job; individual batches do not require more clicks. Progress and cancellation remain available after reload, and Core can recover the Job after restart.", "The current index remains preserved until the replacement is complete. Cancel stops further batches; already transmitted data cannot be unsent. If a start response is interrupted, Check the previous start reuses its original request identity. Uncertain dispatched embedding batches are not automatically retried."]},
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
        ['Ollama', 'Local-process inference and embeddings against an already-running compatible daemon and already-installed models. Branespace does not start Ollama or download models.'],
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
      text: 'At MCP call review, choose Allow once, Allow for this conversation, Remember for this Profile, or Deny. Remembered approval covers future arguments to the exact tool and connection within that scope; initial Run consent, current grants, readiness, and limits still apply. Inspect or revoke choices under Profile permissions → Remembered MCP approvals.',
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
