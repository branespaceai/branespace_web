import type { DocPage } from './types';

export const conversationWorkspace: DocPage = {
  slug: 'conversation-workspace',
  title: 'Conversations, queues, and activity',
  summary: 'Use private managed conversations and queues, or the broader personal workspace with tools, steering and activity.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Choose the right workspace',
      text: 'Personal and managed conversations have different delivery boundaries. The first managed profile provides private conversations, model runs, exact-version attachments and queues. Personal Agent tools, computer actions, Memory/Relevance, routing, channels and schedules do not become managed features by joining a host; managed search and streaming extensions are also deferred.',
    },
    { type: 'heading', level: 2, text: 'Private managed conversations', id: 'managed-conversations' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Open the managed workspace configured in Settings → Managed Hosts → Hosts and sign in to its trusted issuer. Choose New conversation and an available model profile. Your enrolled Core executes that profile; the managed service owns private history and current access checks.',
        'Use Attach file for a new private upload and review the exact model recipient before Send or Queue. Attachments retain their exact artifact and version identities. Import alone does not disclose bytes to a model, and joining never shares files from your personal home.',
        'Use File transfers to upload, Check import and download an exact private version. Its list tracks this browser’s imports; Remove from this list keeps the workspace file. If an upload is unconfirmed, inspect the existing import before uploading again.',
        'Inspect queued prompts and their exact file versions. Editing waiting text keeps the captured attachments. Pause stops new queued starts, while Resume requires current signed-in human and enrolled-origin authority.',
        'After sign-out, login expiry or origin restart, sign in again and explicitly Resume. Already-started work keeps its original custody; authentication recovery never replays an uncertain operation.',
      ],
    },
    {
      type: 'paragraph',
      text: 'A shared database does not reveal teammates’ conversations. Private history, file reads and polled results still require current access. Inspect operation or the retained service receipt when acknowledgement is uncertain; a missing reply is not permission to submit a duplicate. Completed-turn file-list, download and reuse controls are not a general managed transcript feature in this slice.',
    },
    {
      type: 'links',
      items: [
        { label: 'Managed host setup and scope', href: '/managed-hosts', description: 'Review service enrollment, identity and the first managed profile.' },
        { label: 'Identity and session recovery', href: '/identity#identity-recovery', description: 'Understand expiry, independent sessions and explicit queue Resume.' },
      ],
    },
    { type: 'heading', level: 2, text: 'Personal conversation workspace', id: 'personal-workspace' },
    {
      type: 'paragraph',
      text: 'Use the conversation composer with a saved Basic Inference, Agent, or Router profile. You can prepare more work while a turn is running and follow its activity without repeatedly switching between open views.',
    },
    {
      type: 'links',
      items: [{ label: 'Open an app’s document chat', href: '/agent-in-apps', description: 'Ask for an edit in the document’s own conversation and review the preview in the editor.' }],
    },
    { type: 'heading', level: 2, text: 'Paste files and images', id: 'clipboard' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Focus the composer and paste with Command+V on macOS or your browser’s paste shortcut. If the clipboard exposes files or images, Branespace imports them as attachments through the same local import path as the file picker.',
        'Review the attached items and any available image previews. Remove an unwanted attachment before sending. Pasting alone does not submit a prompt or authorize disclosure to a model.',
        'Wait for imports to finish, add your instructions, and submit using a profile that supports the selected material and has the required permissions.',
      ],
    },
    {
      type: 'paragraph',
      text: 'Plain text keeps normal paste behavior. When the clipboard contains actual files together with filenames or URLs, the file payload takes precedence. A copied path or image URL alone is text, not a file upload; use the attachment picker if the browser does not expose the copied file. Import failures remain visible for review.',
    },
    { type: 'heading', level: 2, text: 'Preview a local file or ask the model to inspect it', id: 'file-inspection' },
    {
      type: 'paragraph',
      text: 'To see a file here, ask the Agent to show it and approve the local read when prompted. A folder listing supplies names. If the review offers Allow all for this request, it covers listing and local reads within the displayed folder for this prompt. Edits and sending a file to a model each need separate approval. Once the exact file is attached, a compatible plugin can show it locally beside a CRM result.',
    },
    {
      type: 'paragraph',
      text: 'To have a model describe an image, identify the file you want inspected. Use a profile with image input and Text and files. Review which file and model will be involved before sharing. If the turn offers Set up file inspection, open it, save the profile with Text and files, review its permissions, then submit your request again.',
    },
    {
      type: 'paragraph',
      text: 'If you stop a turn during file review, wait for cancellation to be confirmed. That closes any outstanding review for the turn. Expand its activity to see any file reads or disclosures that already took place.',
    },
    { type: 'heading', level: 2, text: 'Queue the next prompt', id: 'prompt-queue' },
    {
      type: 'paragraph',
      text: 'Submit another prompt while the current turn is working to add it to the conversation’s queue. Accepted submissions clear the submitted draft; a failed or unconfirmed submission keeps it available for review. Queued prompts appear as compact rows above the composer, with their text, state, edit control and information button.',
    },
    {
      type: 'table',
      columns: ['Control or state', 'Behavior'],
      rows: [
        ['Edit queued prompt', 'Change the text while the prompt is still waiting. Once handed off, it cannot be edited or reordered.'],
        ['Queued prompt details', 'Inspect the full prompt. Waiting prompts can be moved earlier or later, or removed; the dialog also provides Pause queue and Resume queue.'],
        ['Pause queue', 'Stop further queued handoffs. The already running turn remains separate; use its stop control if you intend to stop it.'],
        ['Needs review', 'This held prompt will not run merely because the queue resumes. Review the prior outcome, then use Copy to composer if a fresh submission is appropriate. Recheck attachments and profile settings before sending.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'After a successful turn, the next waiting prompt can start. Failure, cancellation, an uncertain outcome or an interrupted handoff pauses the queue for review. Resume queue permits remaining eligible prompts to continue; it never silently retries the failed or uncertain work. Core owns the queue and rechecks the captured profile and required permissions when promoting each prompt.',
    },
    {
      type: 'note',
      tone: 'warning',
      title: 'An uncertain acknowledgement is not a new request',
      text: 'If the queue reports that its acknowledgement was not received, inspect the current queue. While that request remains pending in the composer, Send checks the same request identity. Do not submit another copy merely because the first result has not appeared.',
    },
    {
      type: 'paragraph',
      text: 'If an approval expires, expand the turn and check which actions completed. Use prompt again restores eligible text to the composer for you to review and send. If the turn included attachments, use Copy prompt text to composer and select the files you still intend to share. Resume queue lets other eligible prompts proceed.',
    },
    {
      type: 'paragraph',
      text: 'A turn can finish a tool action and then reach the profile’s context limit on its next model request. Check the completed steps in activity and inspect any resulting preview before deciding what to ask next.',
    },
    { type: 'heading', level: 2, text: 'Steer a supported running job', id: 'steering' },
    {
      type: 'paragraph',
      text: 'When the current job supports it, Steer current job adds a text update at the next model call. It is labelled user context, not a fabricated tool result. An in-flight tool continues under its existing approval and limits. Steering does not interrupt that tool, approve another action, or guarantee that the model will follow an update after the last model call has already started.',
    },
    {
      type: 'paragraph',
      text: 'Steering is available only for a compatible active job. A Basic Inference turn or another unsupported execution path can only queue a later prompt. Router selection does not itself guarantee steering: the running destination must support it. To include selected files, queue a new prompt; steering accepts text only.',
    },
    { type: 'heading', level: 2, text: 'Elapsed time, tokens, and tools', id: 'turn-activity' },
    {
      type: 'paragraph',
      text: 'Each turn has one expandable activity header. It brings together elapsed time, reported token totals and the tool outcome summary. Expand it for input/output counts, the number of model calls, tool activity and the available activity timeline.',
    },
    {
      type: 'table',
      columns: ['Token label', 'Meaning'],
      rows: [
        ['An integer total', 'Reported input plus output tokens for the turn’s model calls. For an agentic job, the total aggregates its recorded child calls rather than counting only the final answer.'],
        ['A total followed by +', 'Some calls have missing counts. The displayed number includes only reported tokens and is a lower bound.'],
        ['Tokens so far', 'The running turn’s currently recorded usage. It can grow as more model calls settle.'],
        ['No token badge', 'The provider supplied no numeric total for this turn. Expand activity for any available per-call details.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Usage reporting is optional and provider-owned. The current Ollama adapter maps prompt_eval_count and eval_count to input and output tokens when valid counters are returned. Results depend on the installed provider version and actual response, including for Gemma models. Counts are recorded usage, not an estimated price or a guarantee of complete billing coverage; older turns without recorded counters remain unavailable. Separate router classification, embeddings and other Jobs are outside this turn’s Agent Run total.',
    },
    { type: 'heading', level: 2, text: 'Approvals and desktop alerts', id: 'alerts' },
    {
      type: 'paragraph',
      text: 'A conversation tab shows activity while its prompt is being submitted or started. An approval badge identifies the conversation waiting for you. Open it to review the request, its scope and the response deadline.',
    },
    {
      type: 'list',
      ordered: true,
      items: [
        'Open System → Notification Center and choose Enable desktop alerts.',
        'Accept the browser’s notification permission prompt. If permission was previously blocked, change the browser’s site settings first.',
        'While the Shell page is running, alerts can announce new approval requests and observed completed, failed, cancelled or uncertain turns. Clicking an alert opens the corresponding view; it does not approve an action.',
        'Use Turn off desktop alerts in Notification Center to disable this browser’s preference.',
      ],
    },
    {
      type: 'note',
      tone: 'info',
      title: 'Keep the Shell page running',
      text: 'Desktop alerts require a supported browser in a secure context, such as HTTPS or localhost. They contain generic status text, not conversation content. Browser throttling, system notification settings and Do Not Disturb can delay or suppress delivery. This is not background push after the page closes, and enabling alerts does not replay every historical completion.',
    },
    { type: 'heading', level: 2, text: 'Find an issue after a turn', id: 'operational-status' },
    {
      type: 'paragraph',
      text: 'Expand the turn activity to see which calls completed or were waiting for approval. Open System → Operational status for unresolved issues and the available recovery actions. Dismissing an issue hides that revision in this browser. The menu indicator clears when the last issue needing attention is dismissed or resolved. Show dismissed lets you inspect it again.',
    },
    {
      type: 'paragraph',
      text: 'The Notification Center keeps a separate inbox. Reading or dismissing a notification does not approve or repeat the underlying operation. If an outcome is unconfirmed, inspect its activity and the service’s current state before choosing whether to submit again.',
    },
    {
      type: 'links', items: [
        { label: 'Recover a paused Memory rebuild', href: '/agent-profiles#rebuild-recovery', description: 'Check an unconfirmed database step or cancel an unfinished embedding batch.' },
      ],
    },
    { type: 'heading', level: 2, text: 'Mathematical notation', id: 'math' },
    {
      type: 'paragraph',
      text: 'The conversation renderer recognizes several common LaTeX conventions, regardless of which model a Router selects. Inline math supports dollar delimiters and backslash parentheses; display math supports double dollars, backslash brackets, fenced math blocks, and supported equation, align, alignat and gather environments.',
    },
    {
      type: 'code',
      language: 'text',
      code: String.raw`Inline: $x^2$ or \(x^2\)
Display: $$x^2 + y^2 = z^2$$ or \[x^2 + y^2 = z^2\]`,
    },
    {
      type: 'paragraph',
      text: 'Ordinary code remains code. Incomplete, unsupported or oversized formulas remain readable as source rather than being guessed or silently removed. The renderer does not convert every bare equation into LaTeX or correct the model’s mathematics.',
    },
    { type: 'heading', level: 2, text: 'Restart from the System menu', id: 'restart' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Copy any unsent text, then choose System → Restart, above About.',
        'Review the confirmation: active work will be interrupted and queued prompts will pause. Saved conversations and settings are kept.',
        'Confirm Restart. With a supported supervised launch, the Shell reconnects and reloads after it verifies the new runtime.',
        'Inspect interrupted work and paused queues before continuing. Restart does not resume jobs or automatically repeat uncertain operations.',
      ],
    },
    {
      type: 'paragraph',
      text: 'Restart refreshes the running process; it does not repair damaged storage, upgrade installed plugins, or guarantee that an external action stopped. If Core is fully unresponsive, the launch is unsupervised, or restart cannot be verified, follow the displayed recovery guidance and use the native launcher or process controls. The Shell does not automatically resend an uncertain restart command.',
    },
    {
      type: 'links',
      items: [
        { label: 'Schedule a task', href: '/scheduled-tasks', description: 'Run saved instructions at a future time or on a recurring calendar.' },
        { label: 'Particle controls and mini-apps', href: '/related-messages#particle-controls', description: 'Hide, stretch and inspect cards beside the conversation.' },
        { label: 'MCP approvals and recovery', href: '/mcp-tools-oauth#approval-delivery', description: 'Distinguish permission review from remote connection failures.' },
      ],
    },
  ],
};

export const scheduledTasks: DocPage = {
  slug: 'scheduled-tasks',
  title: 'Scheduled tasks',
  summary: 'Schedule personal one-time or recurring prompts, choose their profile and conversation behavior, and review each run.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Personal scheduling',
      text: 'This guide describes personal Core, including a deliberately selected personal database. Managed scheduling and channels are deferred from the first managed profile. Joining a host or signing in does not enable these background workflows for managed data.',
    },
    {
      type: 'paragraph',
      text: 'Open Scheduled from the Shell’s view menu. Current onboarding includes Local Scheduler. If no scheduling provider is available, install and activate a compatible plugin in System → Settings → Plugins.',
    },
    { type: 'heading', level: 2, text: 'Create a task', id: 'create' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Choose New task, enter a task name and the instructions Branespace should submit.',
        'Choose Repeat: Once, Hourly, Daily, Weekly or Monthly. Set the date, time, minute, weekday or day of month shown for that choice.',
        'Select the Basic Inference, compatible Agent or Router profile to use. Its saved settings and required permissions apply to the scheduled submission.',
        'Open Advanced to review the time zone and conversation behavior. When several scheduling providers are available, choose the Scheduler here.',
        'Choose Create task and inspect the displayed next run. Review results later under Recent runs → Open conversation.',
      ],
    },
    {
      type: 'paragraph',
      text: 'Saving an active schedule authorizes repeated submission of those instructions using the selected profile. It does not grant additional model, tool, computer or external-service permissions. Actions that need approval still require your decision in the run’s conversation and remain subject to their normal deadlines. Merely closing the browser never approves them.',
    },
    { type: 'heading', level: 2, text: 'New or reused conversations', id: 'conversations' },
    {
      type: 'table',
      columns: ['Choice', 'Behavior'],
      rows: [
        ['New conversation for each run', 'The default. Every occurrence starts a separate conversation.'],
        ['Continue this task’s conversation', 'Occurrences continue the conversation belonging to this scheduled task, subject to its normal busy and permission checks.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Change the default under System → Modules → Local Scheduler → Conversations for scheduled runs, then Save settings. The settings values are new and reuse. This default applies to newly created schedules; edit a task’s Advanced → Conversations choice to change that task. A schedule does not steer a manually running turn.',
    },
    { type: 'heading', level: 2, text: 'Time zones, sleep, and missed runs', id: 'timing' },
    {
      type: 'list',
      items: [
        'Core must be running. The scheduler does not wake the computer or install an operating-system task to launch Branespace.',
        'The conversation or Scheduled view need not stay open for Core to schedule work. The Shell must be available when you need to review an approval; desktop alert delivery requires the page to remain running.',
        'Times missed while Branespace is stopped or the computer is asleep are skipped. A recurring task waits for the next future occurrence; an overdue one-time task is marked Missed.',
        'Recurring schedules use their selected time zone. The one-time date/time field uses the device time zone shown beside it.',
        'Local Scheduler skips dates that do not exist, such as February 31, and local times skipped by daylight saving changes. A repeated local time runs once, at its first occurrence.',
      ],
    },
    { type: 'heading', level: 2, text: 'Pause, edit, and review outcomes', id: 'manage' },
    {
      type: 'paragraph',
      text: 'Select a task to see its next run, instructions, conversation policy and recent outcomes. Use Edit for its definition and the task menu for Pause task, Resume task or Delete task. Editing is unavailable while an occurrence is starting or running. Deleting a task asks for confirmation and keeps its existing conversations.',
    },
    {
      type: 'table',
      columns: ['Condition', 'What happens'],
      rows: [
        ['Previous occurrence is still active', 'A new due occurrence is skipped instead of building a backlog.'],
        ['Scheduled capacity is full', 'Due work is recorded as skipped. The current host admits at most four scheduled runs at once.'],
        ['Run failed, was cancelled or has an uncertain outcome', 'Future scheduling pauses for review. Inspect the existing conversation before deciding what to submit or resume.'],
        ['Profile changed, required bindings are unavailable, or scheduler is unavailable', 'The task pauses for review rather than silently selecting another profile or provider. Review and save the intended current profile before resuming.'],
        ['Core restarted during an occurrence', 'Inspect its recorded outcome. An uncertain occurrence is not automatically replayed.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Pausing or deleting future scheduling is separate from stopping an already running conversation turn. Use that conversation’s stop control when appropriate, and inspect any external effects that may already have been dispatched.',
    },
    { type: 'heading', level: 2, text: 'Scheduling plugins', id: 'plugin-boundary' },
    {
      type: 'paragraph',
      text: 'A scheduling plugin calculates the next calendar occurrence. Core owns the saved schedule, occurrence claims, submissions, permissions and outcomes. A provider receives a recurrence rule and UTC lower bound, not the task’s prompt, credentials, conversation history or an execution callback. Scheduling plugins therefore do not bypass the selected Agent or its normal approvals.',
    },
    {
      type: 'links',
      items: [
        { label: 'Conversation activity and alerts', href: '/conversation-workspace#alerts', description: 'Review approvals and enable optional desktop notifications.' },
        { label: 'Profiles', href: '/agent-profiles', description: 'Configure the model and tools used by a scheduled task.' },
        { label: 'Build a scheduling provider', href: '/runtime-providers#scheduling-providers', description: 'Use the bounded calendar contract without owning execution.' },
      ],
    },
  ],
};
