import { A } from '@solidjs/router';
import { For, Show, createResource, createSignal } from 'solid-js';
import { SITE } from '../config/site';
import { detectPlatform, publishedMacImage } from '../lib/installerAvailability';
import { usePageMeta } from '../meta';
import { HERO_COPY, PLUGIN_CATEGORIES } from '../content/landing';
import { Icon, type IconName } from '../components/Icon';
import { ProductFilm } from '../components/ProductFilm';
import { SpaceStack } from '../components/SpaceStack';
import { AmbientMargins } from '../components/AmbientMargins';
import { HeroField } from '../components/HeroField';
import { ModularStory } from '../components/ModularStory';
import './HomePage.css';

export interface HomePageProps { heroVideoUrl?: string; heroPosterUrl?: string; }
const BENEFITS: { icon: IconName; title: string; copy: string }[] = [
  { icon: 'cube', title: 'Everything is a plugin', copy: 'Keep your conversations, context, databases, artifacts, and data. Replace anything else anytime. Custom profiles.' },
  { icon: 'memory', title: 'New way to experience software', copy: 'Across models, agents, memory, compute, MCPs, devices, apps. Shared semantic inner-world & mini-apps.' },
  { icon: 'bolt', title: 'Local or remote & custom DBs', copy: 'Local or remote agentic work and models. Switchable anytime. Run against custom databases, connections, registries, etc.' },
  { icon: 'network', title: 'Open-source & enterprise-ready', copy: 'Enterprise-grade privacy, safety, permissions, and auditing features. A robust kernel. Everything else is a plugin.' },
];
const SERVICES: { icon: IconName; title: string; copy: string; hash: string }[] = [
  { icon: 'orbit', title: 'Discovery & R&D', copy: 'Understand the problem. Test the possibilities. Find a credible path.', hash: 'discovery' },
  { icon: 'cube', title: 'Custom engineering', copy: 'Build the applications, plugins and AI integrations your work needs.', hash: 'engineering' },
  { icon: 'rings', title: 'Ongoing partnership', copy: 'Keep direct expertise and reserved engineering capacity close.', hash: 'partnership' },
];

export function HomePage(props: HomePageProps) {
  usePageMeta(() => ({ title: 'branespace: modular intelligence, unified experience.', description: HERO_COPY, path: '/' }));
  let home!: HTMLDivElement;
  let hero!: HTMLElement;
  let contentColumn!: HTMLDivElement;
  const [category, setCategory] = createSignal<string>('');
  const [macImage] = createResource(() => detectPlatform() === 'macos', publishedMacImage);
  const selectedCategory = () => PLUGIN_CATEGORIES.find((item) => item.id === category());
  const closeCategory = () => {
    const trigger = document.getElementById(`category-${category()}`);
    setCategory('');
    trigger?.focus();
  };

  return <div class="bs-home" ref={home}>
    <AmbientMargins page={() => home} content={() => contentColumn} revealBelow={() => hero} />
    <section class="hero-section chapter" aria-labelledby="home-title" ref={hero}>
      <HeroField host={() => hero} />
      <div class="hero-body hero-wide">
        <div class="home-hero">
          <div class="hero-copy">
            <h1 id="home-title"><span>Modular Intelligence.</span><span>Unified Experience.</span></h1>
            <p class="hero-description">{HERO_COPY}</p>
            <div class="hero-actions">
              <Show when={macImage()} keyed fallback={<A class="button button-primary" href="/get-started">Get Branespace <Icon name="arrow" /></A>}>{image =>
                <a class="button button-primary" href={image} download="Branespace.dmg"><Icon name="download" />Download for Apple Silicon</a>
              }</Show>
              <a class="button button-outline" href={`${SITE.registryOrigin}/plugins`}>Browse plugins</a>
            </div>
            <p class="hero-note"><A href="/get-started">Installation options</A> · <a href={`${SITE.docsOrigin}/`}>Documentation <span aria-hidden="true">↗</span></a></p>
          </div>
          <div class="hero-media"><ProductFilm videoUrl={props.heroVideoUrl || SITE.heroVideoUrl} teaserUrl={SITE.heroTeaserUrl} posterUrl={props.heroPosterUrl || SITE.heroPosterUrl} captionsUrl={SITE.heroCaptionsUrl} duration={props.heroVideoUrl ? undefined : SITE.heroVideoDuration} /></div>
        </div>
        <div class="benefits" aria-label="The branespace promise">
          <For each={BENEFITS}>{(item) => <div class="benefit"><Icon name={item.icon} /><p><strong>{item.title}</strong><span>{item.copy}</span></p></div>}</For>
        </div>
      </div>
    </section>

    {/* The hero uses the full width. Everything below returns to the page column, which this measures for the margins. */}
    <div class="page-width margin-column" ref={contentColumn} aria-hidden="true" />

    <ModularStory />

    <section class="principle-section chapter" id="principle" aria-labelledby="principle-title">
      <div class="ambient-field principle-ambient" aria-hidden="true" />
      <div class="principle-grid page-width">
        <div class="section-copy">
          <h2 id="principle-title">One persistent space.<br /><span>Replaceable capabilities.</span></h2>
          <p>Conversations, artifacts and agentic work belong to your space, not to a single model or application. The intelligence can change. Your context remains.</p>
          <a class="text-link" href={`${SITE.docsOrigin}/`}>Explore the architecture <Icon name="arrow" /></a>
        </div>
        <SpaceStack />
      </div>
    </section>

    <section class="applications-section chapter" id="applications" aria-labelledby="applications-title">
      <div class="page-width">
        <div class="section-heading">
          <h2 id="applications-title">More than integrations.<br /><span>Complete applications.</span></h2>
          <p>A plugin can provide a new AI capability or a complete application. From productivity to creative software, the architecture leaves room for what comes next.</p>
          <div class="section-links">
            <A class="text-link" href="/showcases">See live showcases <Icon name="arrow" /></A>
            <a class="text-link" href={`${SITE.registryOrigin}/plugins`}>Browse plugins <Icon name="arrow" /></a>
          </div>
        </div>
        <div class="category-grid">
          <For each={PLUGIN_CATEGORIES}>{(item) =>
            <button type="button" id={`category-${item.id}`} class="category-card"
              classList={{ 'is-selected': category() === item.id }} aria-expanded={category() === item.id} aria-controls="category-detail"
              onClick={() => setCategory(category() === item.id ? '' : item.id)}>
              <img src={`/visuals/${item.image}.webp`} alt="" width="90" height="80" loading="lazy" />
              <span class="category-text"><span class="category-title">{item.title}</span><span class="category-summary">{item.summary}</span></span>
              <span class="category-toggle" aria-hidden="true">{category() === item.id ? '−' : '+'}</span>
            </button>
          }</For>
        </div>
        <div class="category-response">
          <div id="category-detail" class="category-detail" hidden={!selectedCategory()} aria-live="polite">
            <Show when={selectedCategory()}>{(item) => <>
              <p><strong>{item().title}.</strong> {item().detail}</p>
              <button class="icon-button" type="button" aria-label="Close category details" onClick={closeCategory}><Icon name="close" /></button>
            </>}</Show>
          </div>
          <p class="category-note">These are architectural possibilities. Availability depends on the release and selected plugins.</p>
        </div>
      </div>
    </section>

    <section class="local-section chapter" aria-labelledby="local-title">
      <div class="local-content page-width">
        <h2 id="local-title">Local-first.<br /><span>Not local-only.</span></h2>
        <p class="local-lead">Your space stays yours.<br />Where intelligence runs is a separate choice.</p>
        <div class="local-choices">
          <article><h3>Own your workspace.</h3><p>Every part of your intelligence stack, from agentic designs and models to memory to compute, is modular, swappable, and inspectable. You can change how your AI works, what it remembers, and what it can do, without ever losing your context or artifacts. Plugins don’t just add features. They contribute new capabilities, new ways to work, or even complete applications that cooperate inside your space.</p></article>
          <article><h3>Connect on your terms.</h3><p>Branespace's operating space is a living, extensible world where apps, agents, databases, and even the system's rules are plugins. You can run everything privately, supercharge your work with open-source models, or scale out to enterprise clouds, all without surrendering ownership or continuity. Each plugin's semantic component lets you compose full interactive apps and dashboards inside a conversation.</p></article>
        </div>
        <a class="text-link" href={`${SITE.docsOrigin}/`}>Understand the boundaries <Icon name="arrow" /></a>
      </div>
    </section>

    <section class="enterprise-section chapter" aria-labelledby="services-title">
      <div class="enterprise-teaser page-width">
        <div class="section-heading">
          <h2 id="services-title">Enterprise services<br /><span>for what’s next.</span></h2>
          <p>Work directly with us. Bring one real challenge, explore the right approach, and build a clear path forward.</p>
          <A class="text-link" href="/enterprise">Explore enterprise services <Icon name="arrow" /></A>
        </div>
        <div class="service-teaser-grid">
          <For each={SERVICES}>{(item) => <A class="service-teaser-card" href={`/enterprise#${item.hash}`}>
            <Icon name={item.icon} class="service-symbol" /><h3>{item.title}</h3><p>{item.copy}</p><Icon name="arrow" class="service-arrow" />
          </A>}</For>
        </div>
      </div>
    </section>

    <section class="closing-section chapter" aria-labelledby="closing-title">
      <div class="ambient-field closing-ambient" aria-hidden="true" />
      <div class="closing-horizon" aria-hidden="true" />
      <div class="closing-content page-width">
        <h2 id="closing-title">Build your<br /><span>next chapter.</span></h2>
        <p class="closing-lead">Intelligence will evolve.<br />Your world should evolve with it.</p>
        <p class="closing-body">We cannot predict every model, application or way of working that comes next. We can build a foundation that leaves room for them, while preserving the identity, relationships and history of the work that matters to you.</p>
        <div class="closing-actions">
          <A class="button button-primary" href="/get-started">View installation options <Icon name="arrow" /></A>
          <a class="text-link" href={SITE.githubUrl} target="_blank" rel="noreferrer">Follow the project <Icon name="arrow" /></a>
        </div>
      </div>
    </section>
  </div>;
}
