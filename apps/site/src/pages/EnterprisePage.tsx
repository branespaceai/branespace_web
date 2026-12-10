import { For, Show, createSignal, onCleanup, onMount } from 'solid-js';
import { SITE } from '../config/site';
import { usePageMeta } from '../meta';
import { Icon, type IconName } from '../components/Icon';
import { createEnterpriseEnquiry } from '../lib/enterpriseEnquiry';
import './EnterprisePage.css';

// Published as visible copy: confirm the name and role before release.
const FOUNDER = {
  name: 'Ivan Sivak',
  role: 'Founder & maintainer of branespace',
  linkedin: 'https://www.linkedin.com/in/ivan-sivak/',
};

// Current source capabilities; release support remains separately qualified.
const HERO_FACTS = [
  'Merge AI with your enterprise and teams',
  'On your network or cloud & your operations',
  'Your own private and secure database',
  'AGPLv3 core, tailored commercial licensing',
];

const DEPLOYMENT_MAP: {
  side: 'infra' | 'ai';
  label: string;
  nodes: { icon: IconName; title: string; detail: string }[];
}[] = [
  {
    side: 'infra',
    label: 'Your infrastructure',
    nodes: [
      { icon: 'user', title: 'Identity', detail: 'Private braneID / configured OIDC' },
      { icon: 'memory', title: 'Databases', detail: 'PostgreSQL\u00a0· Oracle\u00a0· MySQL\u00a0· SQL\u00a0Server' },
      { icon: 'chip', title: 'Compute resources', detail: 'Local or remote' },
    ],
  },
  {
    side: 'ai',
    label: 'Your choice of AI',
    nodes: [
      { icon: 'spark', title: 'Models', detail: 'Local or external providers' },
      { icon: 'bolt', title: 'Agents', detail: 'Agentic engines & workflows' },
      { icon: 'cube', title: 'Plugins', detail: 'Public, private or mixed registries' },
    ],
  },
];

type PlatformLayer = 'data' | 'policy' | 'teams';

const PLATFORM_CAPABILITIES: {
  layer: PlatformLayer;
  icon: IconName;
  title: string;
  copy: string;
}[] = [
  {
    layer: 'data',
    icon: 'memory',
    title: 'Your database.',
    copy: 'Branespace supports adapters for SQLite, PostgreSQL, Oracle, MySQL, and MS SQL Server. SQLite stays the personal default. Hosting all your branespace data in a shared, secure database you fully control is an important enterprise feature. You can switch databases later.',
  },
  {
    layer: 'policy',
    icon: 'shield',
    title: 'Permissions before actions.',
    copy: 'Agents and plugins work through kernel-level permissions, policy gates, and required approvals. You decide what reaches external models, and consequential actions leave an audit trail.',
  },
  {
    layer: 'teams',
    icon: 'network',
    title: 'Private teams. Configurable AI.',
    copy: 'Administrator controls the AI stack exposed to teammates through managed profiles. You can change the AI stack at any time, and users access the branespace through a web browser on a corporate network.',
  },
];

// The rules diagram's outer orbit, in the hero map's arrangement: configurable AI on the right, teammates on the left.
// Every link crosses the permission membrane; only the model link carries data outward. Delays stagger the requests.
const RULES_ACTORS: { icon: IconName; side: 'team' | 'ai'; angle: number; delay: number; outbound?: boolean }[] = [
  { icon: 'spark', side: 'ai', angle: -60, delay: 0, outbound: true },
  { icon: 'bolt', side: 'ai', angle: 0, delay: -6 },
  { icon: 'cube', side: 'ai', angle: 60, delay: -2 },
  { icon: 'user', side: 'team', angle: 120, delay: -8 },
  { icon: 'user', side: 'team', angle: 180, delay: -4 },
  { icon: 'user', side: 'team', angle: 240, delay: -10 },
];

const SERVICES: {
  id: string;
  icon: IconName;
  title: string;
  copy: string;
  examples: string[];
}[] = [
  {
    id: 'discovery',
    icon: 'orbit',
    title: 'Discovery & Deployments',
    copy: 'Explore a new AI use case or plan a deployment around your databases, identity and security requirements. Test your assumptions before you commit.',
    examples: ['Deployment architecture', 'Data & security assessment', 'Feasibility experiments', 'Fit & gap assessment'],
  },
  {
    id: 'engineering',
    icon: 'cube',
    title: 'Custom R&D and integration',
    copy: 'Build database adapters, enterprise integrations and complete applications that work inside branespace’s shared context.',
    examples: ['Database & identity adapters', 'Plugins & applications', 'Interactive AI workflows', 'Enterprise integrations'],
  },
  {
    id: 'partnership',
    icon: 'rings',
    title: 'Ongoing technical partnership',
    copy: 'Keep the maintainer’s expertise close for diagnosis, upgrade planning, compatibility reviews and continued development.',
    examples: ['Maintainer access', 'Upgrade & compatibility planning', 'Diagnosis & maintenance', 'Reserved engineering capacity'],
  },
];

/** Two columns joined through the core. Connectors are CSS borders on the grid, so they follow it at any width;
 *  narrow containers stack the columns above and below the core. */
function DeploymentMap() {
  return (
    <div class="bs-enterprise-map" role="group" aria-label="branespace connects your infrastructure with the AI you choose">
      <div class="bs-enterprise-map__grid">
        <For each={DEPLOYMENT_MAP}>
          {(group) => (
            <>
              <p class={`bs-enterprise-map__label is-${group.side}`} id={`enterprise-map-${group.side}`}>{group.label}</p>
              <ul class={`bs-enterprise-map__side is-${group.side}`} aria-labelledby={`enterprise-map-${group.side}`}>
                <For each={group.nodes}>
                  {(node) => (
                    <li class="bs-enterprise-map__node">
                      <Icon name={node.icon} />
                      <strong>{node.title}</strong>
                      <span>{node.detail}</span>
                    </li>
                  )}
                </For>
              </ul>
            </>
          )}
        </For>
        <div class="bs-enterprise-map__hub">
          <div class="bs-enterprise-map__core">
            <svg class="bs-enterprise-map__ring" viewBox="0 0 200 200" aria-hidden="true">
              <defs><path id="enterprise-map-ring-top" d="M12 100a88 88 0 0 1 176 0" /></defs>
              <path class="bs-enterprise-map__ring-arc" d="M17.3 130.1a88 88 0 0 0 165.4 0" />
              <text><textPath href="#enterprise-map-ring-top" startOffset="50%" text-anchor="middle">PERMISSIONS · POLICY · AUDIT</textPath></text>
            </svg>
            <img src="/brand/branespace-symbol-gradient.svg" width="512" height="512" alt="" decoding="async" />
            <strong>branespace</strong>
            <span class="sr-only">Shared context with permissions, policy and audit</span>
          </div>
        </div>
        <div class="bs-enterprise-map__partner">
          <span class="bs-enterprise-map__symbol" aria-hidden="true"><Icon name="blueprint" /></span>
          <strong>Support</strong>
          <span>Architecture, integration, Custom R&D, merging with your existing software</span>
        </div>
      </div>
    </div>
  );
}

/** Your rules around your data: teammates and configurable AI reach the database only through the permission membrane.
 *  Lines share one 480-unit square and the HTML nodes sit on the same circles in percent, so both stay aligned at any width.
 *  Decorative: the principles beside it carry the content, and hovering either one highlights the other. */
function RulesDiagram(props: { onLayer: (layer?: PlatformLayer) => (event: PointerEvent) => void }) {
  let diagram!: HTMLDivElement;
  // Requests only flow while the diagram is on screen.
  onMount(() => {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) diagram.classList.toggle('is-running', entry.isIntersecting);
    });
    observer.observe(diagram);
    onCleanup(() => observer.disconnect());
  });
  const onOrbit = (angle: number) => {
    const radians = (angle * Math.PI) / 180;
    return { left: `${(50 + 40.833 * Math.cos(radians)).toFixed(2)}%`, top: `${(50 + 40.833 * Math.sin(radians)).toFixed(2)}%` };
  };
  const hover = (layer: PlatformLayer) => ({ onPointerEnter: props.onLayer(layer), onPointerLeave: props.onLayer() });

  return (
    <div class="bs-enterprise-rules" ref={diagram} aria-hidden="true">
      <svg viewBox="0 0 480 480">
        <defs>
          <radialGradient id="enterprise-rules-field"><stop offset="0" /><stop offset="1" /></radialGradient>
        </defs>
        <circle class="bs-enterprise-rules__orbit" data-layer="teams" cx="240" cy="240" r="196" />
        <circle class="bs-enterprise-rules__field" data-layer="policy" cx="240" cy="240" r="128" fill="url(#enterprise-rules-field)" />
        <For each={RULES_ACTORS}>
          {(actor) => (
            <g class={`is-${actor.side}`} transform={`rotate(${actor.angle} 240 240)`}>
              <path class="bs-enterprise-rules__spoke" data-layer="teams" d="M368 240H436" />
              <path class="bs-enterprise-rules__feed" data-layer="data" d="M304 240H368" />
            </g>
          )}
        </For>
        <circle class="bs-enterprise-rules__membrane" data-layer="policy" cx="240" cy="240" r="128" />
        <For each={RULES_ACTORS}>
          {(actor) => (
            <g class={`is-${actor.side}${actor.outbound ? ' is-outbound' : ''}`} transform={`rotate(${actor.angle} 240 240)`} style={{ '--rules-delay': `${actor.delay}s` }}>
              <g data-layer="policy">
                <circle class="bs-enterprise-rules__halo" cx="368" cy="240" r="5" />
                <circle class="bs-enterprise-rules__gate" cx="368" cy="240" r="3.5" />
              </g>
              <circle class="bs-enterprise-rules__packet" cx={actor.outbound ? 304 : 436} cy="240" r="3.6" />
            </g>
          )}
        </For>
        <circle class="bs-enterprise-rules__hit" cx="240" cy="240" r="128" {...hover('policy')} />
      </svg>
      <span class="bs-enterprise-rules__core" data-layer="data" {...hover('data')}><Icon name="memory" /></span>
      <span class="bs-enterprise-rules__badge is-top" data-layer="policy" {...hover('policy')}><Icon name="shield" /></span>
      <span class="bs-enterprise-rules__badge is-bottom" data-layer="policy" {...hover('policy')}><Icon name="file" /></span>
      <For each={RULES_ACTORS}>
        {(actor) => (
          <span class={`bs-enterprise-rules__actor is-${actor.side}`} data-layer="teams" style={onOrbit(actor.angle)} {...hover('teams')}>
            <Icon name={actor.icon} />
          </span>
        )}
      </For>
    </div>
  );
}

// Outcome-first adoption: deliver the target result directly as one plugin while bridging required legacy systems with another.
const OUTCOME_PLUGINS: {
  id: 'outcome' | 'bridge';
  icon: IconName;
  role: string;
  title: string;
  copy: string;
  tone: 'outcome' | 'bridge';
}[] = [
  {
    id: 'outcome',
    icon: 'spark',
    role: 'Agentic value',
    title: 'Outcome plugin',
    copy: 'Delivers the new business result directly, backed by the full agentic stack, memory, and profiles.',
    tone: 'outcome',
  },
  {
    id: 'bridge',
    icon: 'plug',
    role: 'Existing systems',
    title: 'Bridge plugin',
    copy: 'Connects the ERPs, CRMs, APIs, and private databases your teams cannot operate without.',
    tone: 'bridge',
  },
];

/** Two coexisting plugins feeding one shared semantic space. Signals animate only while visible and unpaused. */
function OutcomeMap() {
  let map!: HTMLDivElement;
  const [hovered, setHovered] = createSignal<'outcome' | 'bridge'>();

  onMount(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) map.classList.toggle('is-running', entry.isIntersecting);
    }, { threshold: 0.2 });
    observer.observe(map);
    onCleanup(() => observer.disconnect());
  });

  const onHover = (id?: 'outcome' | 'bridge') => (event: PointerEvent) => {
    if (event.pointerType !== 'touch') setHovered(id);
  };

  return (
    <div
      class="bs-enterprise-outcome-map"
      ref={map}
      data-hovered={hovered()}
      role="group"
      aria-label="An outcome plugin and a legacy bridge plugin coexisting in one shared semantic space"
      onPointerLeave={onHover(undefined)}
    >
      <div class="bs-enterprise-outcome-map__plugins">
        <For each={OUTCOME_PLUGINS}>
          {(plugin) => (
            <div
              class={`bs-enterprise-outcome-map__card is-${plugin.tone}`}
              classList={{ 'is-hovered': hovered() === plugin.id }}
              onPointerEnter={onHover(plugin.id)}
              onPointerLeave={onHover(undefined)}
            >
              <div class="bs-enterprise-outcome-map__head">
                <span class="bs-enterprise-outcome-map__symbol" aria-hidden="true">
                  <Icon name={plugin.icon} />
                </span>
                <span class="bs-enterprise-outcome-map__role">{plugin.role}</span>
              </div>
              <h3>{plugin.title}</h3>
              <p>{plugin.copy}</p>
            </div>
          )}
        </For>
      </div>

      <div class="bs-enterprise-outcome-map__conduit" aria-hidden="true">
        <svg viewBox="0 0 400 44" preserveAspectRatio="none">
          <path class="bs-enterprise-outcome-map__rail is-outcome" d="M100 0V16C100 22 105 26 112 26H194C198 26 200 28 200 32V44" />
          <path class="bs-enterprise-outcome-map__rail is-bridge" d="M300 0V16C300 22 295 26 288 26H206C202 26 200 28 200 32V44" />
        </svg>
        <span class="bs-enterprise-outcome-map__dot is-outcome" />
        <span class="bs-enterprise-outcome-map__dot is-bridge" />
        <span class="bs-enterprise-outcome-map__node" />
      </div>

      <div class="bs-enterprise-outcome-map__base">
        <img src="/brand/branespace-symbol-gradient.svg" width="512" height="512" alt="" decoding="async" />
        <div>
          <strong>Shared semantic space</strong>
          <span>Add as many plugins as you need. They share context, respect the same permissions, and evolve independently.</span>
        </div>
      </div>
    </div>
  );
}

// The licensing at a glance: branespace itself is AGPL; work done for an organization is licensed to it commercially.
const LICENSE_TERMS: { icon: IconName; scope: string; license: string; note?: string; tone: 'open' | 'yours' }[] = [
  { icon: 'rings', scope: 'Branespace Core', license: 'AGPL-3.0-only', note: 'Open source', tone: 'open' },
  { icon: 'blueprint', scope: 'Work we do for your organization', license: 'Commercial license', tone: 'yours' },
];

/** Decorative: the paragraphs beside it carry the same facts for assistive technology. */
function LicenseMap() {
  return (
    <div class="bs-enterprise-license-map" aria-hidden="true">
      <For each={LICENSE_TERMS}>
        {(term) => (
          <div class={`bs-enterprise-license-map__item is-${term.tone}`}>
            <span class="bs-enterprise-license-map__symbol"><Icon name={term.icon} /></span>
            <span class="bs-enterprise-license-map__scope">{term.scope}</span>
            <strong>{term.license}</strong>
            <Show when={term.note}>{(note) => <span class="bs-enterprise-license-map__note">{note()}</span>}</Show>
          </div>
        )}
      </For>
    </div>
  );
}

/** Visible copy stays human; the configured address remains only in the link target. */
function DirectContactLink() {
  return <a class="bs-enterprise-text-link" href={SITE.enterpriseContactUrl}>Write directly <Icon name="arrow" /></a>;
}

function EnterpriseInquiryForm() {
  let nameRef!: HTMLInputElement;
  let companyRef!: HTMLInputElement;
  let emailRef!: HTMLInputElement;
  let challengeRef!: HTMLTextAreaElement;
  let environmentRef!: HTMLTextAreaElement;
  const [draftPrepared, setDraftPrepared] = createSignal(false);
  const [draftError, setDraftError] = createSignal(false);

  const submit = (event: Event) => {
    event.preventDefault();
    setDraftError(false);
    try {
      const { href } = createEnterpriseEnquiry(SITE.enterpriseContactEmail, {
        name: nameRef.value,
        company: companyRef.value,
        email: emailRef.value,
        challenge: challengeRef.value,
        environment: environmentRef.value,
      });
      // Existing email-draft flow: this does not submit to a server or send a message.
      if (typeof window !== 'undefined') window.location.href = href;
      setDraftPrepared(true);
    } catch {
      setDraftPrepared(false);
      setDraftError(true);
    }
  };

  return (
    <form class="bs-enterprise-form" onSubmit={submit} onInput={() => { setDraftPrepared(false); setDraftError(false); }} aria-label="Prepare a project enquiry" aria-describedby="enquiry-draft-note">
      <div class="bs-enterprise-form__grid">
        <label>
          <span>Your name</span>
          <input ref={nameRef} name="name" type="text" autocomplete="name" placeholder="Name or preferred name" required maxlength={100} />
        </label>
        <label>
          <span>Email</span>
          <input ref={emailRef} name="email" type="email" autocomplete="email" placeholder="Your reply address" required maxlength={254} />
        </label>
        <label class="is-wide">
          <span>Company <small>(optional)</small></span>
          <input ref={companyRef} name="company" type="text" autocomplete="organization" placeholder="Company or organization" maxlength={140} />
        </label>
        <label class="is-wide">
          <span>What is your aim?</span>
          <textarea ref={challengeRef} name="challenge" rows={4} placeholder="Outline the problem or the opportunity." required maxlength={1500} />
        </label>
        <label class="is-wide">
          <span>Environment &amp; constraints <small>(optional)</small></span>
          <textarea ref={environmentRef} name="environment" rows={3} placeholder="Database version, hosting, identity, security and timeline." maxlength={800} aria-describedby="enterprise-environment-note" />
          <small class="bs-enterprise-form__hint" id="enterprise-environment-note">Please omit your credentials and confidential records.</small>
        </label>
      </div>
      <div class="bs-enterprise-form__actions">
        <button type="submit" class="bs-enterprise-button">Open email draft <Icon name="arrow" /></button>
        <p class="bs-enterprise-form__note" id="enquiry-draft-note">Opens your email app. Check the draft and send it when you’re ready.</p>
      </div>
      <Show when={draftError()}>
        <p class="bs-enterprise-form__status" role="alert">The draft couldn’t be prepared. Please <a href={SITE.enterpriseContactUrl}>write to us directly</a> instead.</p>
      </Show>
      <Show when={draftPrepared()}>
        <p class="bs-enterprise-form__status" role="status">
          Your email app should open with a draft. Nothing has been sent yet. If it doesn’t open, <a href={SITE.enterpriseContactUrl}>write to us directly</a>.
        </p>
      </Show>
    </form>
  );
}

export function EnterprisePage() {
  usePageMeta(() => ({
    title: 'Enterprise Services branespace.ai',
    path: '/enterprise',
    description: 'Deploy branespace on your infrastructure, with founder-led database integration, security engineering, custom plugins and ongoing support for private AI teams.',
  }));

  const licensingUrl = `${SITE.repositoryUrl}/blob/main/LICENSING.md`;
  // A principle and its diagram layer highlight each other under a mouse or pen; touch keeps the plain view.
  const [activeLayer, setActiveLayer] = createSignal<PlatformLayer>();
  const hoverLayer = (layer?: PlatformLayer) => (event: PointerEvent) => {
    if (event.pointerType !== 'touch') setActiveLayer(layer);
  };

  return (
    <div class="bs-enterprise">
      <section class="bs-enterprise-hero" aria-labelledby="bs-enterprise-title">
        <div class="bs-enterprise-hero__copy">
          <h1 id="bs-enterprise-title">Unlock economic value <span>with modular intelligence.</span></h1>
          <p class="bs-enterprise-lead">Integrate branespace into your organization as needed. Use our modular architecture to connect the intelligence stack to your current systems or redesign the way you operate entirely. Our technical guidance, custom engineering, and ongoing support ensure your requirements become a functional system.</p>
          <div class="bs-enterprise-actions">
            <a class="bs-enterprise-button" href="#contact">Discuss your project <Icon name="arrow" /></a>
            <a class="bs-enterprise-text-link" href="#engagements">Explore the services</a>
          </div>
          <ul class="bs-enterprise-facts">
            <For each={HERO_FACTS}>{(fact) => <li><Icon name="check" />{fact}</li>}</For>
          </ul>
        </div>
        <DeploymentMap />
      </section>

      <section class="bs-enterprise-vision" aria-labelledby="enterprise-vision-title">
        <h2 id="enterprise-vision-title">The model matters. <span>The product around it matters too.</span></h2>
        <div class="bs-enterprise-vision__copy">
          <p>Coding agents can write the software. Running it across a team or in production is a different problem. Intelligence only pays off when it reaches the work people actually do, with the right context, data, and permissions. Branespace is built to be that product: independent of any single model provider and running on infrastructure you control, so your organization keeps the value.</p>
          <p>Everything is a plugin, and branespace itself is an invisible, abstract kernel. Even the database backend is replaceable. The benefits are clear: install as many plugins as you want, and switch between them at any time without losing data. A plugin can add a new feature to your branespace or integrate your existing software stack, and once installed it is part of the larger system and connected to the AI stack. If you miss anything, you can add it to your branespace by creating a new plugin.</p>
        </div>
      </section>

      <section class="bs-enterprise-platform" aria-labelledby="enterprise-platform-title" data-active={activeLayer()}>
        <h2 id="enterprise-platform-title">Your infrastructure. Your rules.</h2>
        <RulesDiagram onLayer={hoverLayer} />
        <div class="bs-enterprise-platform__list">
          <For each={PLATFORM_CAPABILITIES}>
            {(capability) => (
              <article
                class="bs-enterprise-platform__item"
                classList={{ 'is-active': activeLayer() === capability.layer }}
                onPointerEnter={hoverLayer(capability.layer)}
                onPointerLeave={hoverLayer()}
              >
                <span class="bs-enterprise-platform__symbol" aria-hidden="true"><Icon name={capability.icon} class="bs-enterprise-platform__icon" /></span>
                <h3>{capability.title}</h3>
                <p>{capability.copy}</p>
              </article>
            )}
          </For>
        </div>
      </section>

      <section class="bs-enterprise-outcome" aria-labelledby="enterprise-outcome-title">
        <div class="bs-enterprise-outcome__copy">
          <h2 id="enterprise-outcome-title">Start with the outcome. <span>Not the old workflow.</span></h2>
          <p>Most existing workflows were shaped around pre-AI constraints: manual handoffs, scattered tools, and human bandwidth limits. Starting an AI project by automating those steps often locks in the very obstacles you want to remove. A better starting point is simpler: describe the business and the outcome that matters most, then design directly for it.</p>
          <p>Branespace makes that practical because capabilities ship as plugins. You can build one plugin that delivers the target outcome in a clean, agentic way, and another plugin that connects to the legacy systems and databases your teams still rely on. Both coexist and collaborate in the same shared space, tapping into the right mix of traditional code, local models, or frontier models as your needs and costs evolve.</p>
        </div>
        <OutcomeMap />
      </section>

      <section class="bs-enterprise-services" id="engagements" aria-labelledby="engagements-title">
        <div class="bs-enterprise-services__intro">
          <div class="bs-enterprise-services__heading">
            <h2 id="engagements-title">Three ways to work together.</h2>
            <p>Bring a new use case, a deployment question or a system that needs support.</p>
          </div>
          <img class="bs-enterprise-photo" src="/visuals/enterprise-office.webp" alt="Illustration of people working together at a table in a sunlit office." width="1672" height="941" loading="lazy" />
        </div>
        <div class="bs-enterprise-service-grid">
          <For each={SERVICES}>
            {(service) => (
              <article class="bs-enterprise-service-card" id={service.id}>
                <span class="bs-enterprise-service-symbol" aria-hidden="true">
                  <Icon name={service.icon} class="bs-enterprise-service-icon" />
                </span>
                <h3>{service.title}</h3>
                <p>{service.copy}</p>
                <ul><For each={service.examples}>{(example) => <li>{example}</li>}</For></ul>
              </article>
            )}
          </For>
        </div>
      </section>

      <section class="bs-enterprise-founder" aria-labelledby="founder-title">
        <div class="bs-enterprise-founder__image">
          <img src="/visuals/founder-portrait.webp" alt={`${FOUNDER.name}, the founder of branespace, sitting at a desk.`} width="1122" height="1402" loading="lazy" />
        </div>
        <div class="bs-enterprise-founder__copy">
          <h2 id="founder-title">Let’s work on the difficult part.</h2>
          <p class="bs-enterprise-founder__byline">
            <span><strong>{FOUNDER.name}</strong>, {FOUNDER.role}</span>
            <a class="bs-enterprise-text-link" href={FOUNDER.linkedin} target="_blank" rel="noreferrer">LinkedIn <Icon name="external" /></a>
          </p>
          <p class="bs-enterprise-founder__lead">Work with branespace on the architecture, research and implementation your organization needs, with the founder taking a direct role in key decisions.</p>
          <div class="bs-enterprise-founder__start">
            <h3>Start with one real use case.</h3>
            <p>You don’t need a finished specification. Bring the problem you have, and we’ll work out together what’s useful, what’s feasible and where to begin.</p>
          </div>
        </div>
      </section>

      <section class="bs-enterprise-licensing" aria-labelledby="licensing-title">
        <div class="bs-enterprise-licensing__copy">
          <h2 id="licensing-title">Open-source direction. <span>Clear release boundaries.</span></h2>
          <p>Branespace Core uses AGPL-3.0-only. Individual packages declare their own license where applicable.</p>
          <p>Work we do for your organization comes under separate commercial software terms that suit your needs. Professional services are optional and quoted individually, and we share the details after an intro call.</p>
          <a class="bs-enterprise-text-link" href={licensingUrl} target="_blank" rel="noreferrer">Read the licensing policy <Icon name="external" /></a>
        </div>
        <LicenseMap />
      </section>

      <section class="bs-enterprise-cta" id="contact" aria-labelledby="enterprise-cta-title">
        <div class="bs-enterprise-cta__copy">
          <h2 id="enterprise-cta-title">What would you like to build?</h2>
          <p>Tell us what you’d like to deploy, improve or build, and the database, identity, hosting or security requirements it needs to fit. A few sentences are enough to start.</p>
          <img class="bs-enterprise-photo" src="/visuals/enterprise-city.webp" alt="View looking upward between modern city skyscrapers at sunset." width="1000" height="666" loading="lazy" />
          <p class="bs-enterprise-cta__fit">We’ll begin with a short call to see whether there’s a good fit.</p>
          <DirectContactLink />
        </div>
        <EnterpriseInquiryForm />
      </section>
    </div>
  );
}

export default EnterprisePage;
