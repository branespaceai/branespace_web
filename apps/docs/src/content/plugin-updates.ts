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
      text: 'Use Update all in System → Settings → Plugins to review available updates as one batch. The current source workflow uses releases discovered from the configured local plugin roots. A Registry announcement by itself does not provide installable runtime files.',
    },
    { type: 'heading', level: 2, text: 'Update all', id: 'update-all' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Review the exact installed-to-new versions and the planned lifecycle actions, then confirm the batch.',
        'Let the batch apply and verify each operation. The supervised Shell reconnects if the runtime change requires it.',
        'When the batch settles, continue into the combined Finish update setup review for the verified updates.',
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
    { type: 'heading', level: 2, text: 'Finish update setup', id: 'finish-setup' },
    {
      type: 'paragraph',
      text: 'One setup dialog covers the selected updates and dependent profiles and services. Already-current items are skipped. It reuses the existing connection, module, profile and permission dialogs rather than asking you to complete a separate wizard for each plugin.',
    },
    {
      type: 'list',
      ordered: true,
      items: [
        'Select the next required item and use its primary action: Review connection, Review module settings, Review saved profile or Review permissions.',
        'Inspect the changes and save or authorize only what you intend to use. Tool selection changes and permission changes are separate; saving an updated selection is not approval for new access.',
        'Use Back to setup when the review is complete. Setup checks that owner’s current state again; merely opening or closing a dialog does not mark it ready.',
        'Continue until the checked settings and permissions are current. Later leaves the remaining work available through Plugins → Resume update setup.',
      ],
    },
    {
      type: 'paragraph',
      text: 'Routing profiles also depend on their saved destination profiles, including destinations supplied by plugins that were not themselves updated. A complete review follows those dependencies without special rules for named providers. Router access and destination access remain separate; a text-only destination needs its Text scope, and selected-file use needs the corresponding file scope.',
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
        ['Profile tools changed', 'Review the saved selection and its differences, save the intended tools, then review the resulting permissions.'],
        ['Routing profile needs review', 'Check the router and the saved destination revisions, then review each affected destination’s access.'],
        ['Related records unavailable', 'Inspect the small related-item status control. A temporary read failure alone does not require reindexing.'],
        ['A submitted operation has an unknown outcome', 'Inspect its existing status and recovery details. Do not resend it merely to clear the warning.'],
      ],
    },
    {
      type: 'links',
      items: [
        { label: 'Routing profiles', href: '/routing-profiles#permissions', description: 'Review routing and destination permissions separately.' },
        { label: 'MCP tool approvals', href: '/agent-profiles#mcp-approvals', description: 'Understand remembered approval scopes and current grants.' },
        { label: 'Related messages and existing vectors', href: '/related-messages#index-updates', description: 'Distinguish read failures from a confirmed need to rebuild.' },
        { label: 'Plugin lifecycle for developers', href: '/plugin-lifecycle#plugin-update', description: 'Use exact versions and explicit lifecycle commands in a development home.' },
      ],
    },
  ],
};
