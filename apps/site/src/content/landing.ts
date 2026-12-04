/** Approved copy, kept out of the illustrations so it stays selectable and accessible. */
export const HERO_COPY = 'A personal, local-first AI operating space where plugins provide everything from new AI capabilities to complete applications. It is designed to keep your conversations, artifacts, agentic work, databases, and all data connected - even as models, memory systems, agentic harnesses, local or remote computing infrastructure, devices, MCPs, tools, channels, routers, and applications change. Any software can be delivered as a module: once installed, it plugs into a universal latent space and your whole AI stack, letting you compose working apps and features alongside the agentic AI conversations. It\'s open to everyone, from hobbyists to large-scale enterprises on private networks that require strong safety measures and a system of permissions.';

export const PLUGIN_CATEGORIES = [
  { id: 'computer', title: 'Computer', image: 'computer', summary: 'Execution and compute in one place.', detail: 'Computer-resource plugins let compatible agents interact with a computer and use its resources. What is available depends on the provider and permissions. A plugin that supplies computer resource functionality can use a local computer\'s sandbox or a remote compute or cloud provider based on Firecracker or similar technology (such as E2B, Modal, Cloudflare, etc.). Similar clusters can also run on a LAN if needed. A plugin can also use VMs for compute on any cloud provider or LAN. From branespace\'s perspective, all options are available because they are simply plugins. A plugin can always achieve the working setup you need and cover options not listed here.' },
  { id: 'memory', title: 'Memory', image: 'memory', summary: 'Replaceable memory strategies.', detail: 'Memory plays an active role, rather than remaining hidden within a single model. Compatible plugins can offer different ways to memorize what matters, retrieve information, and provide context, while the core work stays the same. Changing memory strategies and architectures is as simple as installing a memory plugin and setting a profile. All your data stays untouched.'},
  { id: 'agents', title: 'Agents', image: 'agents', summary: 'Choose how intelligence gets to work.', detail: 'Agentic harnesses work through clear contracts. Instead of locking everything to one engine, a profile lets you choose the model, memory, computer, MCPs, tools, and agent components that fit best. Changing agentic strategies and architectures is as simple as installing an agentic plugin and setting a profile. All your data stays untouched.' },
  { id: 'spatial', title: '3D & Spatial', image: 'spatial', summary: 'New ways to see, navigate and interact.', detail: 'The spatial 3D interface lets you view your space differently. This mode gives you another way to explore your workspace and is ready for future AR and VR features. Our goal is to make your experience with the AI ecosystem smooth, even when you use smart VR or AR glasses outside.' },
  { id: 'automation', title: 'Automation', image: 'automation', summary: 'Any workflows.', detail: 'You can set up custom profiles across the whole intelligence stack. This includes agents, harnesses, memory systems, model providers (open, local, or closed), compute resources, tools, MCPs, and AI model routers. Create as many profiles as you need for different tasks and goals. With custom plugins and the ability to complement your workspace with any additional custom software (both AI and non-AI), you can automate almost any workflow.' },
  { id: 'apps', title: 'Custom Apps & DBs', image: 'apps', summary: 'Full-blown apps. Custom DBs.', detail: 'A plugin can be a complete application, like a CRM, ERP, or other software. It could also be a game, a video editor, or something simple like a Gmail connector. Almost anything is possible. You can even swap out the database backend. Start with SQLite for private use, or choose an enterprise database such as Oracle, MSSQL, Postgres, or MySQL for team deployments on your org’s LAN or cloud network. These options include admin controls, permissions, and auditing. Plugin registries can be public, private, or both.' },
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

/** The "why" of branespace, in the founder's launch wording. One chapter per arrangement of the story stage;
 *  ids match src/lib/storyStage.ts. */
export const STORY_HEADING = { lead: 'Why', accent: 'modular intelligence?' } as const;

export const STORY_STEPS = [
  { id: 'worlds', title: 'Today’s software is fragmented.', copy: 'On one side, you have non-AI software, SaaS, business apps, and databases scattered across orgs and users. On the other side, you have the modern AI paradigm and its assistants. Coding agents can now write almost any software, but coding an app and running it in a team or production enterprise are two completely different things. Attempts to adopt and unify these two worlds are often messy or painfully slow.' },
  { id: 'space', title: 'A single, unified experience.', copy: 'That’s what branespace wants to solve. Think of it as a universal, highly customizable AI-native assistant that gives you the modern agentic stack and replaces or merges with most legacy software. Any part of the software can be delivered as a module and, once installed, becomes part of the larger system, fully connected to the AI stack.' },
  { id: 'modular', title: 'Truly modular, down to the last component.', copy: 'From agents and harnesses to memory architectures, open/local or closed model providers, compute resources, tools, MCPs, channels, AI model routers, and full-blown applications. Everything is a plugin (branespace itself is an invisible, abstract kernel). You can configure and switch the entire intelligence stack at any time with a single-click profile system.' },
  { id: 'compose', title: 'Composing software like building blocks.', copy: 'Built from the ground up around intelligence. AI is native to any module you install, and you can install as many plugins as you want and switch between them at any time without losing data. You can compose dashboards and fully working interfaces, like an interactive building-block GUI, using natural language.' },
] as const;

/** The twelve tiles of the story stage: everyday software on one side, the AI stack on the other. */
export const STORY_TILES = [
  { id: 'saas', label: 'SaaS' },
  { id: 'crm', label: 'CRM' },
  { id: 'apps', label: 'Business apps' },
  { id: 'databases', label: 'Databases' },
  { id: 'erp', label: 'ERP' },
  { id: 'email', label: 'Email' },
  { id: 'models', label: 'Models' },
  { id: 'agents', label: 'Agents' },
  { id: 'memory', label: 'Memory' },
  { id: 'compute', label: 'Compute' },
  { id: 'tools', label: 'Tools' },
  { id: 'mcps', label: 'MCPs' },
] as const;

export const STORY_LABELS = {
  software: 'Non-AI software',
  ai: 'Modern AI',
  space: 'One operating space',
  kernel: 'kernel',
  profile: 'Profile',
  profiles: { local: 'Local', remote: 'Remote', combined: 'Combined' },
  runsOn: { local: 'Local', remote: 'Remote' },
} as const;
