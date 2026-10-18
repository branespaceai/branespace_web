/** Approved copy, kept out of the illustrations so it stays selectable and accessible. */
export const HERO_COPY = 'A personal, local-first AI operating space where plugins provide everything from new AI capabilities to complete applications. It is designed to keep your conversations, artifacts, agentic work, databases, and all data connected - even as models, memory systems, agentic harnesses, local or remote computing infrastructure, devices, MCPs, tools, channels, routers, and applications change. Everything is a module plugged into a universal latent space, letting you compose working apps and features alongside the agentic AI conversations. It\'s open to everyone, from hobbyists to large-scale enterprises on private networks that require strong safety measures and a system of permissions.';

export const PLUGIN_CATEGORIES = [
  { id: 'computer', title: 'Computer', image: 'computer', summary: 'Execution, automation and local compute in one place.', detail: 'Computer-resource plugins give compatible agents a way to work with a computer. The active provider and granted authority determine what is available. Approval is not an operating-system sandbox.' },
  { id: 'memory', title: 'Memory', image: 'memory', summary: 'Persistent, replaceable memory strategies.', detail: 'Memory is a participant, not an invisible feature of one model. Compatible plugins can provide different approaches to retrieval and context, while the underlying work retains its identity.' },
  { id: 'agents', title: 'Agents', image: 'agents', summary: 'Choose how intelligence gets to work.', detail: 'Agentic harnesses participate through explicit contracts. A profile selects compatible model, memory, computer and agent components rather than hard-wiring the space to one engine.' },
  { id: 'spatial', title: '3D & Spatial', image: 'spatial', summary: 'New ways to see, navigate and create.', detail: 'The spatial interface is one view of your space. Richer editors, simulations and creative surfaces are part of the architectural direction, not a claim that every application is already available.' },
  { id: 'automation', title: 'Automation', image: 'automation', summary: 'Connect capabilities. Put intent into action.', detail: 'Tools, workflows and MCP integrations extend what agents can do. Custom tools and MCP support are part of the first-release work, with explicit capability and trust boundaries.' },
  { id: 'apps', title: 'Custom Apps', image: 'apps', summary: 'From a focused interface to a full application.', detail: 'A plugin can contribute an application, domain objects and capabilities. Computer is one visible category, while CRM and ERP fit naturally within the wider Custom Apps direction together with creative software, games and entirely new applications.' },
] as const;

/** The eight participants of the persistent-space illustration. Capabilities are replaceable; the persistent
 *  items stay with your space. Positions come from src/lib/spaceStack.ts. */
export const SPACE_LABELS = [
  { id: 'models', name: 'Models', layer: 'capability', description: 'Cloud and local intelligence, connected through provider plugins.' },
  { id: 'agents', name: 'Agents', layer: 'capability', description: 'Replaceable participants whose work remains inspectable.' },
  { id: 'memory', name: 'Memory', layer: 'capability', description: 'Memory strategies can evolve without owning your history.' },
  { id: 'applications', name: 'Applications', layer: 'capability', description: 'Specialized interfaces into the same persistent space.' },
  { id: 'compute', name: 'Computer Resources', layer: 'capability', description: 'Execution and compute providers, selected through explicit contracts.' },
  { id: 'devices', name: 'Devices', layer: 'capability', description: 'A place for future device capabilities, under explicit authority.' },
  { id: 'conversations', name: 'Conversations', layer: 'persistent', description: 'The conversations that give your work context.' },
  { id: 'artifacts', name: 'Artifacts', layer: 'persistent', description: 'Files and outputs, connected to their origin and related work.' },
] as const;
