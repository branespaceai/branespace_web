import type { DocPage } from './types';

export const pluginUpdates: DocPage = {
  slug: 'plugin-updates',
  title: 'Update plugins and finish setup',
  summary: 'Update available plugins together, preserve their prior active state, and review only affected setup.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Local lifecycle and managed hosts',
      text: 'This guide updates plugins in the personal Core that owns the local catalog and runtime. It does not load teammate-selected code into a managed service. Service operators own that deployment’s admitted code; storage-provider maintenance is a separate Database workflow under Settings → Managed Hosts.',
    },
    {
      type: 'paragraph',
      text: 'Use Update all in System → Settings → Plugins to review releases from your configured local sources as one batch. For a signed remote release, use the separate Registry installation workflow.',
    },
    { type: 'heading', level: 2, text: 'Update all', id: 'update-all' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Review the exact installed-to-new versions and the planned lifecycle actions, then confirm the batch.',
        'Let the batch apply and verify each operation. The supervised Shell reconnects if the runtime change requires it.',
        'When the updates finish, open Review update changes to check the settings, profiles and permissions affected by this batch.',
      ],
    },
    {
      type: 'table',
      columns: ['Before the update', 'Planned state after a successful update'],
      rows: [
        ['Enabled with a successfully activated installed release', 'The new release is installed, enabled and activated through the normal checks.'],
        ['Enabled but never activated', 'The new release remains enabled; activation is not inferred.'],
        ['Disabled', 'The new release remains disabled.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'Installed, enabled and activated are different states. Discovering a newer source version can make that candidate appear not activated even when the installed release was active. Update all uses the installed release’s activation history to preserve that choice. A blocked preflight or an unconfirmed runtime change can still stop activation; inspect the reported item instead of assuming that enabling completed the update.',
    },
    {
      type: 'paragraph',
      text: 'If a command is rejected, its result is uncertain, or a reviewed release changes during the batch, remaining updates stop. Completed changes stay applied. Inspect the offered recovery details before reviewing another batch. Reloading the page does not replay mutations or resume unfinished update commands.',
    },
    { type: 'heading', level: 2, text: 'When an update prepares the database', id: 'database-preparation' },
    {
      type: 'paragraph',
      text: 'Some plugins need to prepare their record tables before activation. On a supervised personal installation, the update shows the current phase and, when the database reports a total, the number of completed steps. An accepted migration can take as long as the database needs. The current step may stay on screen while a long statement finishes.',
    },
    {
      type: 'table', columns: ['What happened', 'What to do'], rows: [
        ['You want to pause', 'Choose Stop update. The current database step finishes at a safe boundary. Later plugins in this batch also stop.'],
        ['The browser or Core restarted', 'Reopen the update in the same paired browser. If you need a fresh browser, open the retained update from the local desktop launcher. Check status reads the existing operation. Choose Resume update when offered to continue from verified progress.'],
        ['Preparation finished', 'Choose Reload to verify activation or Retry runtime verification when offered. If the release is installed and inactive, open its activation review. Continue updates applies the remaining reviewed items after verification.'],
        ['The plugin or database changed', 'Open the current plugin and review the change again. Previously completed updates stay applied.'],
      ],
    },
    { type: 'heading', level: 2, text: 'Review update changes', id: 'finish-setup' },
    {
      type: 'paragraph',
      text: 'The combined review lists the affected module settings, connections, profiles, routing destinations and indexes. Each row shows what would change. Current items are marked, and previously revoked access stays unchecked.',
    },
    {
      type: 'list',
      ordered: true,
      items: [
        'Review the selected rows and their recipients. Deselect any change you do not want. Review individually opens the underlying setup dialogs when you need to choose a different tool, destination or setting.',
        'Choose Approve selected changes. The progress bar and current item stay visible as you scroll. Stop after current item lets the active change settle and leaves the remaining work for later.',
        'If updating a tool reveals new permissions, review the newly displayed access before approving it. A removed tool, changed access or missing destination can require your choice.',
        'Choose Done after the selected changes finish. To return to pending items later, use Resume update setup in Plugins.',
      ],
    },
    {
      type: 'paragraph',
      text: 'A routing profile has its own review row. You can approve its updated destination revisions and the listed routing permissions in the same review. Destination updates are applied first. The router keeps the order, descriptions and fallback you chose. Each destination still has its own permissions.',
    },
    {
      type: 'paragraph',
      text: 'The browser remembers which verified updates need setup for this Shell and Core home. This is a navigation hint, not cached approval. If it is unavailable, use the activated plugin’s Review update setup action. Check all setup is a separate, explicit scan of every saved configuration and may include items unrelated to the latest update.',
    },
    { type: 'heading', level: 2, text: 'Settings and credentials are retained', id: 'retained-settings' },
    {
      type: 'paragraph',
      text: 'A settings review means the updated plugin needs its saved configuration checked against the current schema and revision. It does not by itself mean the connection or API key was erased. Existing connection credential references are retained. A saved reference confirms which credential is selected; it is not proof that the secret is currently available or accepted by the service. Change the reference only when you intend to use a different credential.',
    },
    {
      type: 'paragraph',
      text: 'Refresh setup is a read-only readiness check. It does not resave profiles, run inference, perform compatibility probes or approve permissions. Checks unavailable means the current state could not be determined; it is not a request to grant more access. Complete any identified configuration review, then inspect the unavailable check’s details or check again.',
    },
    {
      type: 'paragraph',
      text: 'Saving ordinary module settings is different from installing a new plugin release or selecting another canonical dataset. For Core-local application records, a settings save alone does not change the source identity or invalidate retained query-result particles. A real authority switch, changed view release or unavailable source still requires the appropriate current checks.',
    },
    { type: 'heading', level: 2, text: 'Why access may need review again', id: 'access-review' },
    {
      type: 'paragraph',
      text: 'Permissions bind exact providers, tools, destinations and disclosure scopes. An update can change those facts even when the friendly name stays the same. The review shows affected choices and skips access that is already current; updates do not grant broader access automatically. Additional operation-specific approvals may still be required during a Run, and successful setup cannot guarantee remote service availability.',
    },
    {
      type: 'table',
      columns: ['What you see', 'Next step'],
      rows: [
        ['Profile tools changed', 'Open Review update changes. Compare the saved tool with its current definition on the same provider and account. Select a replacement when the old tool is gone.'],
        ['Routing profile needs review', 'Check the router and the saved destination revisions, then review each affected destination’s access.'],
        ['Related records unavailable', 'Inspect the small related-item status control. A temporary read failure alone does not require reindexing.'],
        ['A submitted operation has an unknown outcome', 'Inspect its existing status and recovery details. Do not resend it merely to clear the warning.'],
      ],
    },
    {
      type: 'links',
      items: [
        { label: 'Signed Registry releases', href: '/registry-status', description: 'Review the signing root and exact release before installing a remote package.' },
        { label: 'Routing profiles', href: '/routing-profiles#permissions', description: 'Review routing and destination permissions separately.' },
        { label: 'MCP tool approvals', href: '/agent-profiles#mcp-approvals', description: 'Understand remembered approval scopes and current grants.' },
        { label: 'Related messages and existing vectors', href: '/related-messages#index-updates', description: 'Distinguish read failures from a confirmed need to rebuild.' },
        { label: 'Plugin lifecycle for developers', href: '/plugin-lifecycle#plugin-update', description: 'Use exact versions and explicit lifecycle commands in a development home.' },
      ],
    },
  ],
};
