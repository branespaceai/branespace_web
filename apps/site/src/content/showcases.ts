import type { IconName } from '../components/Icon';

export type ShowcaseCategory = 'all' | 'composable' | 'creative' | 'enterprise' | 'spatial';

export interface ShowcaseHotspot {
  id: string;
  x: number;
  y: number;
  title: string;
  body: string;
  align?: 'left' | 'right' | 'center';
}

export interface ShowcaseFrame {
  id: string;
  tabLabel: string;
  kind?: 'image' | 'video';
  stepTitle?: string;
  stepSummary?: string;
  src: string;
  poster?: string;
  width?: number;
  height?: number;
  duration?: string;
  alt: string;
  caption: string;
  hotspots?: readonly ShowcaseHotspot[];
}

export interface ShowcaseChapter {
  id: string;
  number: string;
  eyebrow: string;
  category: Exclude<ShowcaseCategory, 'all'>;
  tone: 'violet' | 'cyan';
  title: string;
  summary: string;
  highlights?: readonly string[];
  flow?: readonly string[];
  layout: 'split' | 'split-reverse' | 'spatial-rail';
  frames: readonly ShowcaseFrame[];
}

export interface ConstellationNode {
  id: string;
  targetId: string;
  label: string;
  icon: IconName;
  angle: number;
  tone: 'violet' | 'cyan';
  summary: string;
  neighbors: readonly string[];
}

export interface ConstellationLink {
  id: string;
  from: string;
  to: string;
  bend: number;
}

export interface SwappableSlot {
  id: 'model' | 'harness' | 'storage';
  label: string;
  icon: IconName;
  tone: 'violet' | 'cyan';
  options: readonly { name: string; detail: string; scope: string }[];
}

export const SHOWCASE_FILTERS: readonly { id: ShowcaseCategory; label: string }[] = [
  { id: 'all', label: 'All showcases' },
  { id: 'composable', label: 'Composable apps' },
  { id: 'enterprise', label: 'Business & enterprise' },
  { id: 'creative', label: 'Creative studios' },
  { id: 'spatial', label: 'Spatial 3D' },
];

export const CONSTELLATION_NODES: readonly ConstellationNode[] = [
  {
    id: 'dashboard',
    targetId: 'showcase-dashboard',
    label: 'Composable UI',
    icon: 'grid',
    angle: -90,
    tone: 'violet',
    summary: 'Compose working dashboards, interactive mini-apps, and live plugin views right beside any conversation.',
    neighbors: ['business', 'studio3d', 'video'],
  },
  {
    id: 'tools',
    targetId: 'showcase-cross-plugin',
    label: 'External Services',
    icon: 'plug',
    angle: -30,
    tone: 'cyan',
    summary: 'Connect external APIs, MCP servers, tools, and skills so modules pass live context straight to one another.',
    neighbors: ['studio3d', 'dashboard'],
  },
  {
    id: 'studio3d',
    targetId: 'showcase-shumbark',
    label: '3D Creative Suite',
    icon: 'cube',
    angle: 30,
    tone: 'violet',
    summary: 'Full desktop-grade 3D modeling, animation, and rendering software running as a plugin with native agent support.',
    neighbors: ['dashboard', 'tools', 'spatial'],
  },
  {
    id: 'spatial',
    targetId: 'showcase-spatial',
    label: 'Spatial 3D Mode',
    icon: 'orbit',
    angle: 90,
    tone: 'cyan',
    summary: 'Explore conversations, artifacts, records, and plugin actions through shared branes in a 3D space built with future AR/VR in mind.',
    neighbors: ['business', 'studio3d'],
  },
  {
    id: 'business',
    targetId: 'showcase-erp-3d',
    label: 'Business Systems',
    icon: 'table',
    angle: 150,
    tone: 'cyan',
    summary: 'Bring legacy software, CRMs, ERPs, and custom enterprise databases into one unified workspace with strict permissions.',
    neighbors: ['dashboard', 'spatial'],
  },
  {
    id: 'video',
    targetId: 'showcase-cutroom',
    label: 'Full Custom Apps',
    icon: 'monitor',
    angle: 210,
    tone: 'violet',
    summary: 'Complete standalone applications built as plugins, from creative studios to specialized tools, with native access to the agentic engine.',
    neighbors: ['dashboard'],
  },
];

export const CONSTELLATION_LINKS: readonly ConstellationLink[] = [
  { id: 'dashboard-business', from: 'dashboard', to: 'business', bend: 0.24 },
  { id: 'dashboard-studio3d', from: 'dashboard', to: 'studio3d', bend: -0.24 },
  { id: 'tools-studio3d', from: 'tools', to: 'studio3d', bend: -0.18 },
  { id: 'tools-dashboard', from: 'tools', to: 'dashboard', bend: 0.18 },
  { id: 'business-spatial', from: 'business', to: 'spatial', bend: 0.2 },
  { id: 'studio3d-spatial', from: 'studio3d', to: 'spatial', bend: -0.2 },
  { id: 'video-dashboard', from: 'video', to: 'dashboard', bend: -0.18 },
];

export const SWAPPABLE_SLOTS: readonly SwappableSlot[] = [
  {
    id: 'model',
    label: 'Model provider',
    icon: 'spark',
    tone: 'cyan',
    options: [
      { name: 'Local & open models', scope: 'Private hardware or LAN', detail: 'Run open-source inference and embeddings privately through local provider plugins.' },
      { name: 'Cloud model providers', scope: 'Explicit egress policy', detail: 'Connect closed or hosted frontier providers and control exactly what leaves your workspace.' },
      { name: 'Hybrid & enterprise endpoints', scope: 'Combined setup', detail: 'Mix local models with private cloud clusters or enterprise endpoints per profile.' },
    ],
  },
  {
    id: 'harness',
    label: 'Agentic harness',
    icon: 'bolt',
    tone: 'violet',
    options: [
      { name: 'Modular agentic engine', scope: 'Durable tool runs', detail: 'Multi-step execution, explicit human approvals, and inspectable activity history.' },
      { name: 'AI model & profile router', scope: 'Single-click profiles', detail: 'Switch models, memory strategies, compute, and tools at any time through saved profiles.' },
      { name: 'Custom or future harness', scope: 'Replaceable contract', detail: 'Swap in any stronger agentic architecture whenever you want, without migrating your data.' },
    ],
  },
  {
    id: 'storage',
    label: 'Database & ecosystem',
    icon: 'memory',
    tone: 'cyan',
    options: [
      { name: 'SQLite + personal plugins', scope: 'Local-first default', detail: 'Start privately on your own machine with any mix of tools, connectors, and complete apps.' },
      { name: 'PostgreSQL / Oracle + team apps', scope: 'Enterprise database', detail: 'Host shared workspaces on your own database with admin controls, permissions, and auditing.' },
      { name: 'MySQL / MS SQL + private registry', scope: 'Corporate network', detail: 'Combine public and private plugin registries to connect internal business systems safely.' },
    ],
  },
];

export const SHOWCASE_CHAPTERS: readonly ShowcaseChapter[] = [
  {
    id: 'showcase-dashboard',
    number: '01',
    eyebrow: 'Composable workspace',
    category: 'composable',
    tone: 'violet',
    title: 'Turn any conversation into an interactive app.',
    summary:
      'Branespace bridges everyday software and the modern agentic stack in one place. Using natural language, you can compose live dashboards and interactive mini-apps from your installed plugins right beside a conversation. The thin bar on the left also provides a dynamic + menu fed directly by plugins, launching real dialogs and CRUD components whenever you need them.',
    layout: 'split',
    frames: [
      {
        id: 'dashboard-composed',
        tabLabel: 'Live dashboard',
        src: '/visuals/showcases/dashboard-composed.webp',
        alt: 'Branespace conversation pairing a rotatable 3D scene card and two interactive CRM query charts on the left with a natural language agent thread on the right.',
        caption: 'One conversation queries business records and previews a local 3D file side by side, composing live interactive cards on the left while keeping explicit approval over external actions.',
        hotspots: [
          {
            id: 'hs-3d-card',
            x: 24,
            y: 26,
            title: 'Live interactive preview',
            body: 'Plugins can render rich interactive cards right next to the chat, such as rotating a local 3D scene before sharing it.',
          },
          {
            id: 'hs-crm-charts',
            x: 25,
            y: 74,
            title: 'Composable plugin cards',
            body: 'Switch between chart and table views or filter live records contributed by an installed business app plugin.',
          },
          {
            id: 'hs-permission-turn',
            x: 68,
            y: 53,
            title: 'Explicit permissions',
            body: 'The agent prepares the file locally for review and explicitly confirms nothing was sent to any external contact.',
            align: 'right',
          },
        ],
      },
      {
        id: 'dashboard-blocks',
        tabLabel: 'Plugin + menu',
        src: '/visuals/showcases/dashboard-blocks-menu.webp',
        alt: 'Branespace Web Shell showing the dynamic plus menu in the left vertical rail populated by installed plugins with record creation actions alongside the live workspace.',
        caption: 'The + button in the left vertical rail opens a dynamic menu fed directly by installed plugins. Each entry launches real components and dialogs implemented inside that plugin, such as creating or managing records.',
        hotspots: [
          {
            id: 'hs-plus-menu',
            x: 16,
            y: 36,
            title: 'Dynamic plugin + menu',
            body: 'Populated directly by active plugins. Menu items invoke real plugin components and dialogs (such as CRUD forms) without leaving the workspace.',
            align: 'left',
          },
          {
            id: 'hs-text-3d',
            x: 39,
            y: 12,
            title: 'Switch card views',
            body: 'Inspect the same file artifact as raw text or through its interactive 3D renderer directly inside the card header.',
          },
        ],
      },
    ],
  },
  {
    id: 'showcase-erp-3d',
    number: '02',
    eyebrow: 'Live demo · ERP + 3D plugins',
    category: 'enterprise',
    tone: 'cyan',
    title: 'Enterprise AI built like LEGO: ERP and 3D in one dashboard.',
    summary:
      'Legacy enterprise agentic suites carry six-figure annual price tags. Branespace is free and open-source, letting you build modular AI right on top of the systems you already have. In this illustrative Airbus A350 warehouse demo, an agent checks stock in a native ERP plugin, generates a rotatable 3D part through Shumbark 3D, and composes both right beside the conversation. From the same workspace, you can open the full ERP record or jump straight into the 3D editor tab.',
    flow: ['Stock question', 'ERP plugin query', 'Shumbark 3D model', 'Full ERP & 3D tabs'],
    layout: 'split-reverse',
    frames: [
      {
        id: 'erp-3d-demo',
        tabLabel: 'ERP + 3D live workflow',
        kind: 'video',
        src: '/media/branespace-erp-3d-showcase.mp4',
        poster: '/media/branespace-erp-3d-showcase-poster.webp',
        width: 1920,
        height: 1080,
        duration: '1:21',
        alt: 'Screen recording of a Branespace workspace composing an interactive 3D Airbus A350 wiper blade model from Shumbark 3D and two live ERP inventory and item query cards beside an agent conversation, then opening the full ERP item record and 3D editor tabs.',
        caption: 'Querying part 121EG01Y02 in the ERP plugin, generating an illustrative 3D model beside live inventory cards, and opening the ERP record and Shumbark 3D tabs.',
      },
    ],
  },
  {
    id: 'showcase-business',
    number: '03',
    eyebrow: 'Business software & custom databases',
    category: 'enterprise',
    tone: 'cyan',
    title: 'Merge legacy business apps and private databases with AI.',
    summary:
      'A plugin can wrap an existing SaaS tool, connect an internal database, or deliver a complete business application. This capture shows a CRM plugin running beside an ERP tab, feeding the exact same live records into conversational dashboards and semantic search. For teams and enterprises, branespace runs privately on your network with your own database backend, admin controls, permissions, and auditing.',
    highlights: [
      'Start privately with SQLite, or run against Oracle, MS SQL Server, PostgreSQL, or MySQL',
      'Control models, tools, and data egress with kernel-level permissions and audit trails',
      'Host public, private, or mixed plugin registries tailored to your organization',
    ],
    layout: 'split',
    frames: [
      {
        id: 'simple-crm',
        tabLabel: 'Structured business app',
        src: '/visuals/showcases/simple-crm-workspace.webp',
        alt: 'CRM business application plugin tab inside Branespace displaying Accounts, Contacts, Relationships, Opportunities, and Activities with search and revision history.',
        caption: 'A complete business application running inside the same operating space, sharing structured records with agent workflows and semantic links.',
      },
    ],
  },
  {
    id: 'showcase-cross-plugin',
    number: '04',
    eyebrow: 'Cross-module collaboration',
    category: 'composable',
    tone: 'violet',
    title: 'Modules and external services working together.',
    summary:
      'Every plugin connects through the same abstract kernel and shared semantic space. That means an external integration, an MCP tool, a skill, and a visual app plugin can cooperate in a single prompt. In this example, one sentence checks the domains in a Cloudflare account and passes that live count straight into a 3D plugin to generate eight interactive spheres.',
    flow: ['External service / MCP', 'Saved router profile', 'Local plugin skill', 'Interactive result card'],
    layout: 'split-reverse',
    frames: [
      {
        id: 'cloudflare-to-3d',
        tabLabel: 'Cloud data to 3D card',
        src: '/visuals/showcases/cross-plugin-cloudflare-3d.webp',
        alt: 'Branespace conversation displaying a rotatable checkerboard 3D cube and a second generated 3D scene with eight spheres corresponding to the domains in a Cloudflare account.',
        caption: 'Six tool calls bridge an external cloud account into a local 3D plugin, turning live domain data into rotatable spheres beside a procedurally built cube.',
      },
    ],
  },
  {
    id: 'showcase-shumbark',
    number: '05',
    eyebrow: 'Example plugin: Shumbark 3D Studio',
    category: 'creative',
    tone: 'violet',
    title: 'Full 3D modeling, animation, and rendering as a plugin.',
    summary:
      'Plugins in branespace are not limited to lightweight connectors or chat widgets. Shumbark 3D Studio is an example of a complete 3D suite running natively inside the workspace, with quad-viewport modeling, editable meshes, materials, lighting, timeline animation, and rendering. Because AI is native to every module, its document-bound agent stages editable scenes right into the viewports and waits for you to click Apply.',
    layout: 'split',
    frames: [
      {
        id: 'shumbark-editor',
        tabLabel: 'Full 3D suite',
        src: '/visuals/showcases/shumbark-studio-editor.webp',
        alt: 'Shumbark 3D Studio plugin running inside a Branespace tab with Top, Front, Left, and Perspective viewports, mesh modifiers, animation timeline, and rendering menus.',
        caption: 'Shumbark 3D Studio running inside a workspace tab with modeling, materials, lighting, keyframe animation, and rendering tools on the exact scene referenced in conversation.',
      },
      {
        id: 'shumbark-ai-stage',
        tabLabel: 'Native AI co-creation',
        src: '/visuals/showcases/shumbark-studio-ai-stage.webp',
        alt: 'Shumbark 3D Studio with its floating document-bound agent window staging an editable walnut table, two chairs, and checkerboard floor for human review and Apply.',
        caption: 'Open the studio’s own agent window to generate or refine editable geometry, lighting, and textures, preview the result live, and click Apply when you are happy with it.',
      },
    ],
  },
  {
    id: 'showcase-cutroom',
    number: '06',
    eyebrow: 'Full media application plugin',
    category: 'creative',
    tone: 'cyan',
    title: 'Non-linear video editing with agent preview and undo.',
    summary:
      'The same modular architecture supports completely different creative tools. Here, a multi-track video editor plugin brings a media bin, Program monitor, rendering, and timeline editing right beside your other tabs. Its floating document chat taps into the exact same replaceable agentic engine to split clips at precise intervals, preview the edits, and revert in a single Undo.',
    layout: 'split-reverse',
    frames: [
      {
        id: 'cutroom-splits',
        tabLabel: 'Timeline + agent preview',
        src: '/visuals/showcases/cutroom-studio-ai-splits.webp',
        alt: 'Multi-track video editor plugin in Branespace showing a media bin, Program preview monitor, video tracks split at two-second intervals, and a floating document agent chat.',
        caption: 'Asking the document agent to split track V1 every two seconds previews nine resulting clips and commits them with one-click Undo.',
      },
    ],
  },
  {
    id: 'showcase-spatial',
    number: '07',
    eyebrow: 'Shared branes & spatial 3D mode',
    category: 'spatial',
    tone: 'violet',
    title: 'Explore your entire operating space in 3D.',
    summary:
      'Conversations, files, business records, and plugin views stay connected through shared objects called branes and an underlying latent space. Spatial 3D mode offers another way to navigate that living workspace, designed with future AR and VR interaction in mind.',
    layout: 'spatial-rail',
    frames: [
      {
        id: 'spatial-constellation',
        tabLabel: '01 · Constellation',
        stepTitle: 'Related threads in orbit',
        stepSummary: 'Your active conversation sits at the center, surrounded by semantically related messages, files, and plugin modules.',
        src: '/visuals/showcases/spatial-constellation.webp',
        alt: 'Branespace Spatial 3D view showing the current conversation sphere at the center orbited by related conversations and module branes.',
        caption: 'Overview in Spatial 3D mode: the active conversation sits at the center while 33 semantically related branes orbit across 9 conversations and connected modules.',
      },
      {
        id: 'spatial-artifact',
        tabLabel: '02 · Artifact brane',
        stepTitle: 'Inspect files with full provenance',
        stepSummary: 'Select any turn to inspect its acquired artifact in live text or 3D preview alongside the run that produced it.',
        src: '/visuals/showcases/spatial-artifact-3d.webp',
        alt: 'Spatial 3D view focused on message four with the conversation outline on the left and a live 3D file preview inspector on the right.',
        caption: 'Focusing a turn opens its attached artifact in an interactive inspector while keeping full provenance back to the conversation and model run.',
      },
      {
        id: 'spatial-crm-chart',
        tabLabel: '03 · Attached mini-app',
        stepTitle: 'Plugin views stay tied to meaning',
        stepSummary: 'Rotate to another turn and its live interactive chart remains attached, with an explicit control to revoke automatic views.',
        src: '/visuals/showcases/spatial-crm-chart.webp',
        alt: 'Spatial 3D view focused on message two displaying an attached interactive donut chart in the inspector panel with a Revoke automatic view control.',
        caption: 'Interactive plugin views stay attached to the exact context that produced them, with explicit local permission controls.',
      },
      {
        id: 'spatial-links',
        tabLabel: '04 · Semantic links',
        stepTitle: 'Ranked matches across plugins',
        stepSummary: 'Glowing threads surface ranked semantic matches from installed business app plugins right beside the live conversation.',
        src: '/visuals/showcases/spatial-semantic-links.webp',
        alt: 'Spatial 3D view focused on message six displaying ranked semantic similarity links connecting the conversation to matching business records alongside a live chart.',
        caption: 'Latent semantic relevance links a conversation directly to matching opportunities, accounts, contacts, and meetings inside installed plugins.',
        hotspots: [
          {
            id: 'hs-ranked-links',
            x: 31,
            y: 74,
            title: 'Ranked cross-plugin matches',
            body: 'Semantic similarity scores link this conversation directly to related business records stored by installed plugins.',
            align: 'left',
          },
          {
            id: 'hs-focused-brane',
            x: 49,
            y: 52,
            title: 'Connected brane',
            body: 'Provenance lines connect the prompt, reply, producing run, and semantically related objects across your space.',
          },
          {
            id: 'hs-spatial-inspector',
            x: 86,
            y: 72,
            title: 'Live plugin inspector',
            body: 'Interact with the attached chart directly inside 3D space or revoke automatic presentation at any time.',
            align: 'right',
          },
        ],
      },
      {
        id: 'spatial-erp-actions',
        tabLabel: '05 · Dynamic + menu',
        stepTitle: 'Launch plugin dialogs from 3D space',
        stepSummary: 'The same plugin-fed + menu works inside Spatial 3D mode, opening real CRUD dialogs and plugin components in context.',
        src: '/visuals/showcases/spatial-erp-actions.webp',
        alt: 'Spatial 3D view with the top-right dynamic plus menu open, showing plugin-contributed record creation actions.',
        caption: 'Installed plugins feed their own actions into the + menu inside Spatial 3D mode too, letting you open real plugin dialogs without leaving your context.',
      },
    ],
  },
];
