import type { DocPage } from './types';

export const relatedMessages: DocPage = {
  slug: 'related-messages',
  title: 'Particles, related messages, and feedback',
  summary: 'Manage particle cards and interactive results, find relevant messages, and adjust their usefulness in the current conversation.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Personal relevance and particles',
      text: 'The workflows on this page apply to personal Core. Managed Memory/Relevance, contextual feedback and tool-result presentation are not enabled by the first managed profile. Selecting a remote personal Core database is separate from selecting a relevance provider, its private index and embedding destination.',
    },
    {
      type: 'paragraph',
      text: 'The related-message cards and spatial particles consider every retained eligible text message in the open conversation, including newly submitted input. They search messages from other active conversations, so an older topic in a long conversation can still find useful context. Archived and deleted conversations are excluded.',
    },
    { type: 'heading', level: 2, text: 'Use the particle controls', id: 'particle-controls' },
    {
      type: 'paragraph',
      text: 'In the non-spatial layout, a vertical rail stays available at the left edge of the particle panel. It contains Show particles / Hide particles, the spatial-view control, the add control and a vertical minimum-relevance slider. Hover or focus the controls for their labels; the slider’s tooltip shows the threshold.',
    },
    {
      type: 'paragraph',
      text: 'Relevant particles appear automatically unless you hide the panel. Show particles reveals them again when items are available. Hiding the panel changes the presentation; it does not delete particles or change their feedback. A circular indicator reports Calculating relevance… or Waiting for related sources… while work is pending. It is a status indicator, not a numeric progress estimate.',
    },
    {
      type: 'paragraph',
      text: 'The matching-item count and Load more related objects stay at the bottom. The threshold controls which loaded related objects are shown; lowering it can reveal weaker matches. Captured interactive tool results are presented separately from fuzzy relevance ranking, so a result card can remain visible even when the related-object count is zero.',
    },
    {
      type: 'table',
      columns: ['Card control', 'Use'],
      rows: [
        ['Stretch to full width', 'Use the button beside the compact options menu to span the particle container. Click again to restore the normal width. This applies to non-spatial particle cards, including message, record and mini-app cards.'],
        ['Options menu (…)', 'Open actions appropriate to this particle, such as opening its conversation, previewing an available image, or changing automatic-view behavior.'],
        ['Compact feedback footer', 'Vote on contextual usefulness and adjust or clear the assessment. These controls change feedback, not the source content.'],
      ],
    },
    { type: 'heading', level: 2, text: 'Images in message cards', id: 'images' },
    {
      type: 'paragraph',
      text: 'Message cards can show thumbnails for eligible image artifacts available from that exact message. Use the image preview action when offered. A text-only message, an unavailable artifact, or a file outside the current source authority will not produce a thumbnail. An image mentioned in text is not itself an attached image.',
    },
    { type: 'heading', level: 2, text: 'Interactive results and mini-apps', id: 'interactive-results' },
    {
      type: 'paragraph',
      text: 'Compatible installed plugins can present interactive particles for records and captured tool results. For example, a successful CRM query may offer a chart and table for the captured selection. A CRM-related question alone does not guarantee a mini-app: the selected tool must produce an eligible result and the installed plugin must supply a compatible view.',
    },
    {
      type: 'paragraph',
      text: 'Eligible captured-result mini-apps open automatically using their verified installed assets. To require a click for one particle, choose Revoke automatic view from its options menu. This closes the frame and saves a browser-local preference for that particle; it then uses the explicit Allow and open interactive view action. This preference is not a durable permission grant and does not automatically apply in another browser.',
    },
    {
      type: 'paragraph',
      text: 'A captured result is historical: filtering its chart or table does not change source records or rerun the query. Record-editing views have a different permission path and still require their own host review before writes. Automatic captured-result presentation does not grant general access to CRM records, tools or connections.',
    },
    {
      type: 'paragraph',
      text: 'Ordinary module settings saves do not change the identity of a Core-local record dataset or invalidate a captured result just because settings were saved. Actual authority selection, source accessibility or installed view-release changes still matter. If a particle is missing, check the tool’s outcome, the installed view, source access and the relevance threshold rather than assuming that every settings edit requires reauthorization.',
    },
    { type: 'heading', level: 2, text: 'How messages are selected', id: 'selection' },
    {
      type: 'paragraph',
      text: 'The default Local Vector provider caches one compatible embedding per immutable message. It compares candidate vectors with the whole conversation and uses each candidate’s highest cosine similarity as its raw score. The matching message in the current conversation supplies the anchor. Short messages and greetings remain eligible; there are no language-specific stop words, length-based importance factors, or recent-conversation cutoffs.',
    },
    {
      type: 'paragraph',
      text: 'Small corpora use an exact scan. For larger corpora, HNSW finds candidate neighbors for every focus message, and the provider reranks their union against the complete focus. HNSW is approximate; it does not calculate every pair of vectors in O(log N). Ranking is performed before the Shell’s limit of 256 results and pages of up to 24.',
    },
    { type: 'heading', level: 2, text: 'Tell the system what is useful', id: 'feedback' },
    {
      type: 'paragraph',
      text: 'Message and record particles have thumbs up/down controls in the reader and inspector. Choose a direction, then adjust its strength or clear it. Saved feedback appears when the card loads and survives a page reload.',
    },
    {
      type: 'table',
      columns: ['Control', 'Effect with the Local Vector provider'],
      rows: [
        ['Thumbs up / down', 'Raise or lower this particle’s priority in this conversation.'],
        ['Slight', 'Add or subtract half a standard deviation.'],
        ['Normal', 'Add or subtract one standard deviation.'],
        ['Strong', 'Add or subtract one and a half standard deviations.'],
        ['Clear', 'Return the current assessment to neutral; its history remains durable.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'An assessment applies to the exact target in this conversation. Other messages and conversations have independent assessments. Repeated clicks replace the current choice, so they do not accumulate a larger penalty or boost. A thumbs down lowers priority without permanently hiding the particle.',
    },
    {
      type: 'code',
      language: 'text',
      code: `raw cosine = maximum similarity to any message in the current conversation
sigma = population standard deviation of the neutral candidate scores
priority = raw cosine + direction × strength × sigma / 2

direction: -1 (down) or +1 (up)
strength: 1 (Slight), 2 (Normal), 3 (Strong)`,
    },
    {
      type: 'paragraph',
      text: 'The neutral candidate pool is measured before votes and pagination. With HNSW, this is the union of its nominations, not just the visible cards. Eligible positively assessed targets may re-enter ranking without changing sigma. When sigma is zero, assessments break score ties. The raw cosine stays separate from priority; positive feedback cannot restore an archived, deleted, unauthorized, or outdated target.',
    },
    {
      type: 'paragraph',
      text: 'Core stores your assessments as durable branes and events, independently of the replaceable index. Each relevance provider owns its interpretation. Another plugin may use a different formula for its own brane types while retaining the same user feedback.',
    },
    { type: 'heading', level: 2, text: 'Set up embeddings and permissions', id: 'setup' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Use matching development Core and Local Vector plugin sources. Fresh onboarding activates the inert Core Conversations source and Local Vector Relevance, and initializes the relevance embedding target from your selection. Existing provider settings are preserved.',
        'For an existing home, check those plugins in System → Settings → Plugins Manager and review Local Vector Relevance’s embedding_target settings. Choose the actual model.embed provider and model you intend to use.',
        'With a conversation open, go to System → Settings → Permissions. Review the Core Conversations route under Conversation relevance and its separate Host-managed semantic indexing scope. The selected embedding provider also requires its exact model embedding authority.',
        'Return to the conversation. Authorized background indexing catches up with the eligible corpus, and related messages refresh asynchronously after prompts and source changes.',
      ],
    },
    {
      type: 'paragraph',
      text: 'A cloud embedding target receives eligible message text under the indexing grant, including messages from other active conversations. A local embedding target keeps that computation local. Inference and embeddings are independent choices; local index storage alone does not determine where embedding computation happens.',
    },
    { type: 'heading', level: 2, text: 'Related messages, Memory, and Agent context', id: 'memory-and-context' },
    {
      type: 'table',
      columns: ['Feature', 'What it does'],
      rows: [
        ['Related-message retrieval', 'Finds and presents eligible messages from other conversations using the relevance provider’s index.'],
        ['Memory', 'Recalls and observes information in the Profile’s selected Memory collection, using that provider’s own storage and embedding settings.'],
        ['Agent conversation context', 'Supplies the current Run with context admitted by its Profile and disclosure grants. A visible particle or vote alone does not add it to the model’s prompt.'],
      ],
    },
    { type: 'heading', level: 2, text: 'A short R&D test', id: 'test' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Keep two active conversations with related material. Open a conversation containing several topics and inspect matches to an older topic as well as the latest one.',
        'Submit a new prompt and watch the background refresh. Previously loaded cards become stale while their replacement is being checked.',
        'Vote on a particle, change its strength, reload, and clear it. Observe priority changes rather than expecting the raw cosine to change.',
        'Archive the particle’s source conversation and confirm its messages disappear. Restore it and allow indexing to catch up before checking again.',
      ],
    },
    { type: 'heading', level: 2, text: 'Plugin updates and existing vectors', id: 'index-updates' },
    {
      type: 'paragraph',
      text: 'An ordinary plugin update does not automatically require embedding every record again. Existing vectors remain reusable when their owner verifies compatible embedding semantics and provenance. A changed model revision, dimension, preprocessing or indexing recipe can require a new generation and an explicit rebuild. Newly added or archived records are handled through normal background catch-up; a temporary read failure alone is not evidence that vectors need rebuilding.',
    },
    { type: 'heading', level: 2, text: 'If related messages are unavailable', id: 'troubleshooting' },
    {
      type: 'paragraph',
      text: 'A persistent related-item read problem appears as a small information button by the relevance controls, with a tooltip such as Related records unavailable. Open it for details and the available refresh action. Brief background checks do not need a large composer warning. You can continue the conversation while related results are unavailable or incomplete; separate permission and confirmed indexing problems keep their own review actions.',
    },
    {
      type: 'table',
      columns: ['Observation', 'What to check'],
      rows: [
        ['Indexing or updating', 'The Shell retries pending indexing in the background. Stale cards cannot be used for navigation until the new result is validated.'],
        ['Related records unavailable', 'Open the information button and refresh the affected read when available. This does not by itself require reindexing or a new permission grant.'],
        ['Reindexing needed', 'Review the affected indexes and the owner’s reason. Start a rebuild only when the current embedding or index generation is incompatible.'],
        ['Permission or provider unavailable', 'Inspect the exact query, indexing, and model grants, provider settings, and runtime state. A saved API key alone is insufficient.'],
        ['Oversized message', 'Each text item must fit 32,768 characters, 64 KiB of UTF-8 text, and the chosen model’s input limit. Oversized material is reported unavailable rather than silently truncated. Image-only retrieval is outside this text path.'],
        ['Authorize this profile before sending', 'Review the Agent Profile’s current required grants. Its model, Memory and context permissions are separate from relevance permissions.'],
        ['An old answer still looks wrong', 'Stored answers retain their original text. Submit a fresh turn to test updated Agent behavior; a source update does not rewrite conversation history.'],
      ],
    },
    {
      type: 'links',
      items: [
        { label: 'Provider-neutral relevance', href: '/relevance', description: 'Read the authority, coverage, score and presentation contracts.' },
        { label: 'Build a relevance provider', href: '/semantic-relevance#focus-and-feedback', description: 'Use bounded focus and feedback reads, with provider-owned interpretation.' },
        { label: 'Profiles and Memory', href: '/agent-profiles#profile-memory', description: 'Manage Memory collection, embeddings and Agent roles independently.' },
      ],
    },
  ],
};
