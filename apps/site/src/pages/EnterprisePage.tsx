import { For, Show, createSignal } from 'solid-js';
import { SITE } from '../config/site';
import { usePageMeta } from '../meta';
import { Icon, type IconName } from '../components/Icon';
import { createEnterpriseEnquiry } from '../lib/enterpriseEnquiry';
import './EnterprisePage.css';

// Published as visible copy: confirm the name, role and profile before release.
const FOUNDER = {
  name: 'Ivan Sivak',
  role: 'Founder & maintainer of branespace',
  profileUrl: 'https://github.com/ivansivak',
};

// Current source capabilities; release support remains separately qualified.
const HERO_FACTS = [
  'Founder-led engagements',
  'On your network or in your cloud',
  'Five Core adapters in source',
  'Core source license: AGPL-3.0-only',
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

const PLATFORM_CAPABILITIES: {
  icon: IconName;
  title: string;
  copy: string;
}[] = [
  {
    icon: 'memory',
    title: 'Your database. Your choice.',
    copy: 'Core has SQLite, PostgreSQL, Oracle, MySQL and SQL Server adapters. SQLite stays the personal default. Platform, driver and deployment qualification are separate; SQL Server needs its native ODBC prerequisite.',
  },
  {
    icon: 'shield',
    title: 'Permissions before actions',
    copy: 'Agents and plugins work through kernel-level permissions, policy gates and required approvals. You decide what reaches external models, and consequential actions leave an audit trail.',
  },
  {
    icon: 'network',
    title: 'Private teams. Configurable AI.',
    copy: 'The first managed profile provides private conversations, model runs, exact-version attachments and queues through a trusted Core service. Managed tools, Memory/Relevance, channels, routing and schedules remain deferred. Teammates do not receive privileged database access.',
  },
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
    title: 'Discovery, architecture & R&D',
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
            <img src="/brand/brane-symbol-small.webp" width="624" height="360" alt="" decoding="async" />
            <strong>branespace</strong>
            <span class="sr-only">Shared context with permissions, policy and audit</span>
          </div>
        </div>
        <div class="bs-enterprise-map__partner">
          <span class="bs-enterprise-map__symbol" aria-hidden="true"><Icon name="blueprint" /></span>
          <strong>Founder-led engineering</strong>
          <span>Architecture, integration &amp; support</span>
        </div>
      </div>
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

  const licensingUrl = `${SITE.githubUrl}/blob/main/LICENSING.md`;

  return (
    <div class="bs-enterprise">
      <section class="bs-enterprise-hero" aria-labelledby="bs-enterprise-title">
        <div class="bs-enterprise-hero__copy">
          <h1 id="bs-enterprise-title">Deploy branespace on your terms. <span>With a dedicated support.</span></h1>
          <p class="bs-enterprise-lead">Bring branespace into your organization on infrastructure you control. With the founder’s technical guidance, custom engineering and ongoing support, turn your requirements into a working system.</p>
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
        <h2 id="enterprise-vision-title">The model matters. <span>The product around it matters more.</span></h2>
        <p>Intelligence only pays off when it reaches the work people actually do, with the right context, data and permissions. branespace is built to be that product: independent of any single model and running on infrastructure you control, so the value stays with your organization.</p>
      </section>

      <section class="bs-enterprise-platform" aria-labelledby="enterprise-platform-title">
        <div class="bs-enterprise-section-heading">
          <h2 id="enterprise-platform-title">Your infrastructure. Your rules.</h2>
          <p>Evaluate a private deployment around your organization’s databases, identity and policies. These source implementations have focused R&amp;D evidence; they are not a release-qualified enterprise service. Shared infrastructure does not make conversations collaborative.</p>
        </div>
        <div class="bs-enterprise-platform__grid">
          <For each={PLATFORM_CAPABILITIES}>
            {(capability) => (
              <article class="bs-enterprise-platform__item">
                <Icon name={capability.icon} class="bs-enterprise-platform__icon" />
                <h3>{capability.title}</h3>
                <p>{capability.copy}</p>
              </article>
            )}
          </For>
        </div>
      </section>

      <section class="bs-enterprise-services" id="engagements" aria-labelledby="engagements-title">
        <div class="bs-enterprise-section-heading">
          <h2 id="engagements-title">Three ways to work together.</h2>
          <p>Bring a new use case, a deployment question or a system that needs support.</p>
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
          <p class="bs-enterprise-founder__byline"><strong>{FOUNDER.name}</strong> · {FOUNDER.role}</p>
          <p class="bs-enterprise-founder__lead">Work with branespace on the architecture, research and implementation your organization needs, with the founder taking a direct role in key decisions.</p>
          <div class="bs-enterprise-actions">
            <a class="bs-enterprise-text-link" href="#contact">Start a conversation <Icon name="arrow" /></a>
            <a class="bs-enterprise-text-link is-quiet" href={FOUNDER.profileUrl} target="_blank" rel="noreferrer">GitHub profile <Icon name="external" /></a>
          </div>
        </div>
      </section>

      <section class="bs-enterprise-start" aria-labelledby="start-title">
        <div class="bs-enterprise-start__copy">
          <h2 id="start-title">Start with one real use case.</h2>
          <p>You don’t need a finished specification. Bring the problem you have, and we’ll work out together what’s useful, what’s feasible and where to begin.</p>
          <p class="bs-enterprise-start__note">Sometimes the honest answer is that branespace isn’t the right fit yet. That’s a useful outcome too.</p>
        </div>
        <img class="bs-enterprise-photo" src="/visuals/enterprise-office.webp" alt="Illustration of people working together at a table in a sunlit office." width="1672" height="941" loading="lazy" />
      </section>

      <section class="bs-enterprise-licensing" aria-labelledby="licensing-title">
        <img class="bs-enterprise-photo" src="/visuals/enterprise-city.webp" alt="View looking upward between modern city skyscrapers at sunset." width="1000" height="666" loading="lazy" />
        <div class="bs-enterprise-licensing__copy">
          <h2 id="licensing-title">Open-source direction. <span>Clear release boundaries.</span></h2>
          <p>The main Branespace repository declares AGPL-3.0-only unless explicitly marked otherwise. Public distribution is still being prepared. Separate applications and plugins need their own reviewed license and ownership decisions; ID’s license remains undecided.</p>
          <p>Professional services are optional and quoted individually. Where you need different rights, separate commercial software terms can be discussed.</p>
          <a class="bs-enterprise-text-link" href={licensingUrl} target="_blank" rel="noreferrer">Read the licensing policy <Icon name="external" /></a>
        </div>
      </section>

      <section class="bs-enterprise-cta" id="contact" aria-labelledby="enterprise-cta-title">
        <div class="bs-enterprise-cta__copy">
          <h2 id="enterprise-cta-title">What would you like to build?</h2>
          <p>Tell us what you’d like to deploy, improve or build, and the database, identity, hosting or security requirements it needs to fit. A few sentences are enough to start.</p>
          <p class="bs-enterprise-cta__fit">We’ll begin with a short call to see whether there’s a good fit.</p>
          <DirectContactLink />
        </div>
        <EnterpriseInquiryForm />
      </section>
    </div>
  );
}

export default EnterprisePage;
