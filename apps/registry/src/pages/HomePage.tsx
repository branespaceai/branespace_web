import { For, Show, createResource } from 'solid-js';
import { SITE } from '../config/site';
import { registryVerificationClaimLabel } from '../lib/verification';
import './HomePage.css';
import './HomePage.sections.css';
import './HomePage.responsive.css';

export interface HomePageProps {
  /** Optional future 20-second product-film URL. The screenshot remains the fallback. */
  heroVideoUrl?: string;
  heroPosterUrl?: string;
}

interface PluginSummary {
  id: string;
  slug: string;
  displayName: string;
  summary: string;
  currentVersion: string;
  verification: 'official' | 'verified' | 'community' | 'unverified';
  trustMode: string;
  categories: readonly string[];
}

interface PluginListResponse {
  items: readonly PluginSummary[];
}

const MODULES = [
  {
    index: '01',
    name: 'Models',
    copy: 'Use cloud or local intelligence without making one provider your operating system.',
    tone: 'sky',
  },
  {
    index: '02',
    name: 'Agents',
    copy: 'Replace the engine while keeping the same branes, capabilities and history.',
    tone: 'leaf',
  },
  {
    index: '03',
    name: 'Memory',
    copy: 'Choose the memory theory that fits you. Memory remains a plugin, not a lock-in.',
    tone: 'sun',
  },
  {
    index: '04',
    name: 'Compute',
    copy: 'Bind trusted local machines, isolated resources or future remote compute explicitly.',
    tone: 'peach',
  },
  {
    index: '05',
    name: 'Software',
    copy: 'Whole applications and tiny contextual controls can coexist in the same workspace.',
    tone: 'lilac',
  },
  {
    index: '06',
    name: 'Devices',
    copy: 'Bring sensors, robots and personal devices into one governed semantic substrate.',
    tone: 'stone',
  },
] as const;

const FLOW = [
  {
    step: '01',
    title: 'Express intent',
    copy: 'Ask naturally instead of hunting through disconnected applications.',
  },
  {
    step: '02',
    title: 'Relevant branes appear',
    copy: 'Files, memories, software objects and prior work gather around the active context.',
  },
  {
    step: '03',
    title: 'Act in place',
    copy: 'Inspect, approve and use real plugin interfaces without leaving the semantic world.',
  },
] as const;

async function loadFeaturedPlugins(): Promise<readonly PluginSummary[]> {
  const response = await fetch(
    '/api/registry/v1/plugins?featured=true&page=1&pageSize=3&sort=featured',
    { headers: { Accept: 'application/json' }, cache: 'no-store' },
  );
  if (!response.ok) throw new Error(`Featured plugins unavailable (${response.status})`);
  const payload = (await response.json()) as PluginListResponse;
  return payload.items.slice(0, 3);
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 7.2v9.6L17 12 9 7.2Z" fill="currentColor" />
    </svg>
  );
}

function BraneMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="11.5" fill="none" stroke="currentColor" stroke-width="1.6" />
      <ellipse cx="16" cy="16" rx="14" ry="5.4" fill="none" stroke="currentColor" stroke-width="1.25" transform="rotate(-22 16 16)" />
      <circle cx="24.5" cy="10.1" r="2.15" fill="currentColor" />
    </svg>
  );
}

function ProductStage(props: HomePageProps) {
  const poster = () => props.heroPosterUrl ?? '/landing/spatial-workspace-preview.webp';

  return (
    <div class="bs-home-stage" id="product-demo">
      <Show
        when={props.heroVideoUrl}
        fallback={
          <img
            class="bs-home-stage__media"
            src={poster()}
            alt="branespace spatial workspace showing a readable conversation surrounded by related semantic artifacts"
            // width="1742"
            // height="936"
            loading="eager"
          />
        }
      >
        {(src) => (
          <video
            class="bs-home-stage__media"
            src={src()}
            poster={poster()}
            autoplay
            muted
            loop
            playsinline
            aria-label="Twenty-second branespace product demonstration"
          />
        )}
      </Show>

      <div class="bs-home-stage__tint" aria-hidden="true" />
      <div class="bs-home-stage__grain" aria-hidden="true" />

      <a class="bs-home-stage__watch" href="#how-it-works">
        <span><PlayIcon /></span>
        Watch the 20-second idea
      </a>
    </div>
  );
}

export function HomePage(props: HomePageProps) {
  const [remotePlugins, { refetch }] = createResource(loadFeaturedPlugins);
  const plugins = () => remotePlugins.error ? [] : remotePlugins() ?? [];

  return (
    <main class="bs-home">
      <section class="bs-home-hero" aria-labelledby="bs-home-title">
        <ProductStage {...props} />

        <div class="bs-home-hero__statement">
          <div class="bs-home-hero__title-block">
            <h1 id="bs-home-title">
              <span>Modular Intelligence.</span>
              <span>Unified Experience.</span>
            </h1>
          </div>

          <div class="bs-home-hero__summary">
            <label class="bs-home-eyebrow">Open source · Local-first · Plugin-native</label>
            <p>
              An AI operating space where models, agents, memory, compute,
              software and devices plug into one spatial semantic world.
            </p>
            <div class="bs-home-actions">
              <a class="bs-home-button bs-home-button--primary" href={SITE.getStartedHref}>
                Get started <ArrowIcon />
              </a>
              <a class="bs-home-button bs-home-button--quiet" href="/plugins">
                Browse plugins
              </a>
              <a
                class="bs-home-text-link"
                href="https://github.com/ivansivak/branespace"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub ↗
              </a>
            </div>
          </div>
        </div>
      </section>

      <section class="bs-home-promise" aria-label="Core promise">
        <p>Swap the modules intelligence. Keep your world.</p>
        <div>
          <span>Any model</span>
          <span>Replaceable agents</span>
          <span>Modular memory</span>
          <span>Bound compute</span>
          <span>Plugin software</span>
          <span>Spatial UX</span>
        </div>
      </section>

      <section class="bs-home-section bs-home-intro" id="why-branespace">
        <div class="bs-home-section__heading">
          <p class="bs-home-kicker">A different software primitive</p>
          <h2>Not a chatbot with extensions.<br />A plugin-native operating space.</h2>
        </div>
        <div class="bs-home-intro__copy">
          <p>
            No model, agent, memory engine, application or interface owns your world.
            Each is a replaceable participant operating over persistent semantic objects called "branes".
          </p>
          <p>
            The complexity remains modular below the surface. Above it, you see one coherent place
            to think, inspect, approve and act.
          </p>
        </div>
      </section>

      <section class="bs-home-modules" aria-label="Modular intelligence components">
        <For each={MODULES}>
          {(module) => (
            <article class={`bs-home-module is-${module.tone}`}>
              <header>
                <span>{module.index}</span>
                <i aria-hidden="true" />
              </header>
              <h3>{module.name}</h3>
              <p>{module.copy}</p>
            </article>
          )}
        </For>
      </section>

      <section class="bs-home-section bs-home-flow" id="how-it-works">
        <div class="bs-home-flow__visual" aria-label="One request gathering relevant semantic context">
          <div class="bs-home-flow__prompt">
            <small>Intent</small>
            <strong>Prepare the ACME renewal review.</strong>
          </div>
          <div class="bs-home-flow__line" aria-hidden="true" />
          <div class="bs-home-flow__objects">
            <span class="is-crm">Opportunity</span>
            <span class="is-doc">Contract</span>
            <span class="is-sheet">Forecast</span>
            <span class="is-memory">Memory</span>
            <span class="is-agent">Agent run</span>
          </div>
          <div class="bs-home-flow__action">
            <small>Contextual software</small>
            <strong>Advance stage to <em>Negotiation</em></strong>
            <button type="button" tabindex="-1">Approve</button>
          </div>
        </div>

        <div class="bs-home-flow__content">
          <p class="bs-home-kicker">One request. One visible world.</p>
          <h2>Software appears where it becomes relevant.</h2>
          <p class="bs-home-flow__lead">
            Instead of opening five tools, branespace lets plugins project the right objects,
            controls and evidence into the active context.
          </p>
          <ol>
            <For each={FLOW}>
              {(item) => (
                <li>
                  <span>{item.step}</span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.copy}</p>
                  </div>
                </li>
              )}
            </For>
          </ol>
        </div>
      </section>

      <section class="bs-home-continuity">
        <div class="bs-home-continuity__copy">
          <p class="bs-home-kicker">Continuity without lock-in</p>
          <h2>The intelligence can change.<br />Your world persists.</h2>
          <p>
            Replace a cloud model with a local one. Change the agent engine. Try another memory
            strategy. Move compute to a different resource. Your branes, relations and history stay coherent.
          </p>
            <a class="bs-home-button bs-home-button--light" href={SITE.docsHrefFor('/overview')}>
              Read the architecture overview <ArrowIcon />
            </a>
        </div>

        <div class="bs-home-continuity__panel" aria-label="Replaceable intelligence example">
          <header>
            <span><BraneMark /> branespace</span>
            <small>workspace continuity</small>
          </header>
          <div class="bs-home-swap-row">
            <span>Model</span><strong>OpenAI</strong><i>→</i><strong>Ollama</strong><em>swapped</em>
          </div>
          <div class="bs-home-swap-row">
            <span>Agent</span><strong>Engine A</strong><i>→</i><strong>Engine B</strong><em>swapped</em>
          </div>
          <div class="bs-home-swap-row">
            <span>Memory</span><strong>Standard</strong><i>→</i><strong>Research</strong><em>swapped</em>
          </div>
          <div class="bs-home-swap-row">
            <span>Compute</span><strong>Mac</strong><i>→</i><strong>Sandbox</strong><em>rebound</em>
          </div>
          <footer>
            <span><i /> 2,418 branes intact</span>
            <span><i /> history intact</span>
            <span><i /> relations intact</span>
          </footer>
        </div>
      </section>

      <section class="bs-home-section bs-home-ecosystem" id="plugins">
        <div class="bs-home-section__heading">
          <p class="bs-home-kicker">An ecosystem, not a monolith</p>
          <h2>Explore the ecosystem.<br />Or build for it.</h2>
        </div>
        <div class="bs-home-ecosystem__copy">
          <p>
            The official registry is a public metadata starting point, not a central dependency or package authority.
            Use registry-claimed official, company, LAN, personal or direct local sources under your own policy.
          </p>
          <a class="bs-home-text-link" href={SITE.docsHrefFor('/sdk-quickstart')}>Open the SDK quickstart →</a>
        </div>

        <div class="bs-home-plugin-grid" aria-live="polite" aria-busy={remotePlugins.loading}>
          <Show when={remotePlugins.error}>
            <div role="status">
              <p>The plugin catalog could not be loaded.</p>
              <button type="button" class="secondary-button" onClick={() => refetch()}>Try again</button>
            </div>
          </Show>
          <Show when={!remotePlugins.error && !remotePlugins.loading && plugins().length === 0}>
            <p>No featured releases are currently listed.</p>
          </Show>
          <For each={plugins()}>
            {(plugin, index) => (
              <a class="bs-home-plugin" href={`/plugins/${plugin.slug}`}>
                <header>
                  <span class={`bs-home-plugin__mark is-${index() + 1}`}>
                    {plugin.displayName.slice(0, 1)}
                  </span>
                  <div>
                    <small>{registryVerificationClaimLabel(plugin.verification)}</small>
                    <strong>{plugin.displayName}</strong>
                  </div>
                  <i><ArrowIcon /></i>
                </header>
                <p>{plugin.summary}</p>
                <footer>
                  <span>v{plugin.currentVersion}</span>
                  <span>{plugin.categories[0] ?? plugin.trustMode}</span>
                </footer>
              </a>
            )}
          </For>
        </div>
      </section>

      <section class="bs-home-start">
        <div>
          <p class="bs-home-kicker">Start local</p>
          <h2>Your machine.<br />Your models. Your world.</h2>
        </div>
        <div class="bs-home-start__copy">
          <p>
            Run branespace locally, stay anonymous, and add identity or networking only when it serves you.
            The local kernel remains the final authority.
          </p>
          <div class="bs-home-actions">
            <a class="bs-home-button bs-home-button--primary" href={SITE.getStartedHref}>
              Get started locally <ArrowIcon />
            </a>
            <a class="bs-home-button bs-home-button--quiet-on-dark" href={SITE.docsHrefFor()}>
              Read the docs
            </a>
          </div>
        </div>
        <div class="bs-home-start__orb" aria-hidden="true">
          <BraneMark />
        </div>
      </section>
    </main>
  );
}

export default HomePage;
