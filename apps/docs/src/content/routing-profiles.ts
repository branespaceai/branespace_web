import type { DocPage } from './types';

export const routingProfiles: DocPage = {
  slug: 'routing-profiles',
  title: 'Routing profiles',
  summary: 'Choose a saved destination for each task, with separate routing and destination permissions.',
  availability: 'source',
  blocks: [
    {
      type: 'note',
      tone: 'info',
      title: 'Personal routing',
      text: 'Routing is available in the personal workflow. Managed routing, tools and schedules are deferred from the first managed profile. A personal Router configuration is not a managed service profile and is not uploaded or authorized by joining a host.',
    },
    {
      type: 'paragraph',
      text: 'A Router profile chooses one of your saved Basic Inference or compatible Agent profiles before a task starts. For example, a local model can handle a greeting while an Agent with Web search and image generation handles a forecast illustration. The router chooses from the destinations you saved; it does not add tools, grant access or perform the task itself.',
    },
    { type: 'heading', level: 2, text: 'Configure a router plugin', id: 'router-plugin' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Install, enable and activate a compatible routing plugin. The first-party implementation is named Branespace Task Router in Modules and the Router selector.',
        'Open System → Modules → Branespace Task Router. Choose the Classifier model provider and model. This is the decision maker, separate from the model that will answer through a destination profile. It must support the required structured inference contract.',
        'Leave Routing response budget (tokens) empty to use the selected provider’s default, or enter a positive custom maximum. Some models include reasoning tokens in this allowance. Core does not guess a model’s limit or retry an exhausted classification.',
        'Review Routing guidance. The default asks for the least complex destination able to complete every requested step. Save the module settings before creating the routing profile.',
      ],
    },
    {
      type: 'paragraph',
      text: 'Other routing plugins can implement their own selection strategy through the same contract. Branespace Task Router has no built-in inference provider, model fallback or keyword routing table. Its classifier and your destinations can use different providers.',
    },
    { type: 'heading', level: 2, text: 'Create a routing profile', id: 'create' },
    {
      type: 'list',
      ordered: true,
      items: [
        'Create and configure the destination profiles first, including the tools each Agent needs.',
        'In System → Settings → Profiles, choose Create profile and the Router purpose. Give it a recognizable name and select the routing plugin.',
        'In Destination profiles, select the saved profiles and describe when each should be used. Describe actual capabilities and limits: for example, general conversation without tools, current information using Web search, or an authorized workflow using selected connections.',
        'For If the router is unsure, either leave the task unresolved for you to choose or select one of the same destinations as a fallback.',
        'Review and save the exact destination revisions, then select the routing profile in the composer.',
      ],
    },
    {
      type: 'paragraph',
      text: 'Accurate descriptions matter. A profile name is not evidence that its model can search, generate images or access files. Classification quality depends on the chosen model and descriptions; Core checks the selected identity and permissions, not whether the model’s choice is semantically ideal. The router can choose a different destination for a follow-up while remaining selected in the composer.',
    },
    { type: 'heading', level: 2, text: 'Review both permission layers', id: 'permissions' },
    {
      type: 'table',
      columns: ['Review', 'What it authorizes'],
      rows: [
        ['Router access', 'The routing disclosure and the explicitly selected classifier model. This does not authorize any destination.'],
        ['Destination profile permissions', 'Each destination’s model, conversation context, tools, Memory and computer access, as applicable. Review permissions opens that destination’s existing review.'],
        ['Conversation content', 'Text and Text and selected files are distinct scopes. Review the scope needed for the messages you intend to send.'],
        ['Operation approval', 'Any additional approval required for a particular tool or effect during execution. Saving a profile does not approve these operations.'],
      ],
    },
    {
      type: 'paragraph',
      text: 'After completing a destination review, use Back to router to return to the main review; its destination status is checked again. Refresh routing review checks current readiness, but does not grant permissions or repair a missing provider or connection. Profile edits, changed module settings or updated tools can require another review of the saved destination revisions.',
    },
    { type: 'heading', level: 2, text: 'What the classifier receives', id: 'disclosure' },
    {
      type: 'paragraph',
      text: 'Branespace Task Router receives bounded current-task text, authorized recent conversation text, candidate labels and descriptions, attachment media type and size, and an optional previous selection. It does not receive attachment contents, names or paths, destination configuration, credentials, learned Memory or raw tool transcripts. The previous selection is context, not an instruction to use the same destination again.',
    },
    { type: 'heading', level: 2, text: 'Uncertainty and failed routing', id: 'recovery' },
    {
      type: 'paragraph',
      text: 'The configured fallback applies only when the classifier returns a valid uncertain decision. Denied access, provider failure, malformed output or an uncertain external outcome do not trigger fallback or automatic rerouting. If the outcome cannot be confirmed, inspect the existing conversation and its status before sending again; the original request is not automatically repeated.',
    },
    {
      type: 'links',
      items: [
        { label: 'Profiles and tools', href: '/agent-profiles', description: 'Configure destinations and remember your composer selection.' },
        { label: 'Update plugins and finish setup', href: '/plugin-updates', description: 'Review affected routers and their destinations after plugin updates.' },
        { label: 'Provider-neutral tool execution', href: '/runtime-providers#unified-tools', description: 'Understand the model and capability boundaries used by Agent destinations.' },
      ],
    },
  ],
};
