import { A } from '@solidjs/router';
import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import {
  SHOWCASE_CHAPTERS,
  SHOWCASE_FILTERS,
  type ShowcaseCategory,
  type ShowcaseChapter,
  type ShowcaseFrame,
} from '../content/showcases';
import { EcosystemConstellation } from '../components/EcosystemConstellation';
import { Icon } from '../components/Icon';
import { ShowcaseLightbox, type LightboxState } from '../components/ShowcaseLightbox';
import { SwappableStackRibbon } from '../components/SwappableStackRibbon';
import { SITE } from '../config/site';
import { usePageMeta } from '../meta';
import './ShowcasesPage.css';

const HERO_PILLARS = [
  {
    title: 'Personal AI operating space',
    copy: 'Compose dashboards, mini-apps, creative tools, and workflows alongside local or cloud models.',
  },
  {
    title: 'Enterprise-ready architecture',
    copy: 'Connect legacy software and private SQL databases with admin controls, permissions, and auditing.',
  },
] as const;

/** People who prefer reduced motion or save-data see the crisp poster first and start playback themselves. */
function startsHeld(): boolean {
  if (typeof window === 'undefined') return true;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return (
    document.documentElement.dataset.motion === 'paused' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    connection?.saveData === true
  );
}

function ShowcaseVideoFrame(props: {
  frame: ShowcaseFrame;
  active: boolean;
  held: boolean;
  suspended: boolean;
  onAutoplayRefused: () => void;
}) {
  let videoEl: HTMLVideoElement | undefined;
  const [live, setLive] = createSignal(false);
  const [inView, setInView] = createSignal(false);
  const [pageHidden, setPageHidden] = createSignal(typeof document !== 'undefined' && document.hidden);

  createEffect(() => {
    const el = videoEl;
    if (!el) return;
    const shouldPlay = props.active && !props.held && !props.suspended && !pageHidden() && inView();
    if (!shouldPlay) {
      el.pause();
      return;
    }
    el.muted = true;
    el.play().catch((error: unknown) => {
      if ((error as DOMException | undefined)?.name === 'NotAllowedError') props.onAutoplayRefused();
    });
  });

  onMount(() => {
    if (!videoEl) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setInView(entry.isIntersecting);
      },
      { threshold: 0.2 },
    );
    observer.observe(videoEl);

    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    onCleanup(() => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      videoEl?.pause();
    });
  });

  const width = () => props.frame.width ?? 1920;
  const height = () => props.frame.height ?? 1080;

  return (
    <span class="bs-showcase-video-wrap" classList={{ 'is-live': live() }}>
      <Show when={props.frame.poster}>
        {(poster) => (
          <img
            class="bs-showcase-video-poster"
            src={poster()}
            alt={props.frame.alt}
            width={width()}
            height={height()}
            loading="lazy"
            decoding="async"
          />
        )}
      </Show>
      <video
        ref={videoEl}
        class="bs-showcase-video"
        src={props.frame.src}
        poster={props.frame.poster}
        width={width()}
        height={height()}
        muted
        loop
        playsinline
        preload={props.held ? 'none' : 'metadata'}
        tabindex="-1"
        aria-hidden="true"
        onPlaying={() => setLive(true)}
      />
      <Show when={props.held}>
        <span class="bs-showcase-video-badge" aria-hidden="true">
          <Icon name="play" />
          <span>Paused</span>
        </span>
      </Show>
    </span>
  );
}

function ShowcaseBezel(props: {
  chapter: ShowcaseChapter;
  frameIndex: number;
  eager?: boolean;
  suspended?: boolean;
  onInspect: (opener: HTMLElement | null) => void;
}) {
  const [showPins, setShowPins] = createSignal(false);
  const [openPin, setOpenPin] = createSignal<string | undefined>();
  const [videoHeld, setVideoHeld] = createSignal(startsHeld());

  const activeFrame = (): ShowcaseFrame => props.chapter.frames[props.frameIndex] ?? props.chapter.frames[0]!;
  const isVideo = () => activeFrame().kind === 'video';
  const hotspots = () => activeFrame().hotspots ?? [];
  const hasHotspots = () => hotspots().length > 0;

  onMount(() => {
    if (!props.chapter.frames.some((frame) => frame.kind === 'video')) return;
    const motionObserver = new MutationObserver(() => {
      setVideoHeld(document.documentElement.dataset.motion === 'paused' ? true : startsHeld());
    });
    motionObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    onCleanup(() => motionObserver.disconnect());
  });

  return (
    <figure class="bs-showcase-media">
      <div class="bs-showcase-bezel">
        <div class="bs-showcase-stage" classList={{ 'is-video': isVideo() }}>
          <For each={props.chapter.frames}>
            {(frame, index) => {
              const isActive = () => props.frameIndex === index();
              const frameIsVideo = frame.kind === 'video';
              return (
                <div class="bs-showcase-frame" classList={{ 'is-active': isActive() }} aria-hidden={!isActive()}>
                  <button
                    type="button"
                    class="bs-showcase-zoom-hit"
                    tabindex={isActive() ? 0 : -1}
                    aria-label={
                      frameIsVideo
                        ? `Watch ${props.chapter.title}: ${frame.tabLabel} full size with playback controls`
                        : `Inspect ${props.chapter.title}: ${frame.tabLabel} full size`
                    }
                    onClick={(event) => props.onInspect(event.currentTarget)}
                  >
                    <Show
                      when={frameIsVideo}
                      fallback={
                        <img
                          src={frame.src}
                          alt={frame.alt}
                          width={frame.width ?? 1920}
                          height={frame.height ?? 960}
                          loading={props.eager && index() === 0 ? 'eager' : 'lazy'}
                          decoding="async"
                        />
                      }
                    >
                      <ShowcaseVideoFrame
                        frame={frame}
                        active={isActive()}
                        held={videoHeld()}
                        suspended={Boolean(props.suspended)}
                        onAutoplayRefused={() => setVideoHeld(true)}
                      />
                    </Show>
                  </button>

                  <Show when={isActive() && showPins() && frame.hotspots?.length}>
                    <div class="bs-showcase-pins" aria-label="Annotated highlights">
                      <For each={frame.hotspots}>
                        {(pin, pinIdx) => {
                          const isOpen = () => openPin() === pin.id;
                          return (
                            <div
                              class={`bs-showcase-pin is-${pin.align ?? 'center'}`}
                              classList={{ 'is-open': isOpen(), 'is-below': pin.y < 45 }}
                              style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                            >
                              <button
                                type="button"
                                class="bs-showcase-pin__dot"
                                aria-expanded={isOpen()}
                                aria-label={`Highlight ${pinIdx() + 1}: ${pin.title}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setOpenPin(isOpen() ? undefined : pin.id);
                                }}
                              >
                                {pinIdx() + 1}
                              </button>
                              <div class="bs-showcase-pin__card" role="note">
                                <strong>{pin.title}</strong>
                                <p>{pin.body}</p>
                              </div>
                            </div>
                          );
                        }}
                      </For>
                    </div>
                  </Show>
                </div>
              );
            }}
          </For>
        </div>

        <div class="bs-showcase-bar">
          <p class="bs-showcase-bar__caption">{activeFrame().caption}</p>
          <div class="bs-showcase-bar__actions">
            <Show when={isVideo()}>
              <button
                type="button"
                class="bs-showcase-tool"
                aria-pressed={videoHeld()}
                aria-label={videoHeld() ? 'Play the showcase video' : 'Pause the showcase video'}
                onClick={() => setVideoHeld(!videoHeld())}
              >
                <Icon name={videoHeld() ? 'play' : 'pause'} />
                <span>{videoHeld() ? 'Play' : 'Pause'}</span>
              </button>
            </Show>
            <Show when={hasHotspots()}>
              <button
                type="button"
                class="bs-showcase-tool"
                aria-pressed={showPins()}
                onClick={() => {
                  const next = !showPins();
                  setShowPins(next);
                  if (!next) setOpenPin(undefined);
                }}
              >
                <span class="bs-showcase-tool__dot" aria-hidden="true" />
                <span>{showPins() ? 'Hide highlights' : `Highlights (${hotspots().length})`}</span>
              </button>
            </Show>
            <button
              type="button"
              class="bs-showcase-tool"
              onClick={(event) => props.onInspect(event.currentTarget)}
            >
              <Icon name="expand" />
              <span>Full size</span>
            </button>
          </div>
        </div>
      </div>
    </figure>
  );
}

function SplitShowcase(props: {
  chapter: ShowcaseChapter;
  eager?: boolean;
  suspended?: boolean;
  onInspect: (chapter: ShowcaseChapter, index: number, opener: HTMLElement | null) => void;
}) {
  const [frameIndex, setFrameIndex] = createSignal(0);
  const tabs: HTMLButtonElement[] = [];

  const onTabKey = (event: KeyboardEvent) => {
    const count = props.chapter.frames.length;
    if (count < 2) return;
    let next: number | undefined;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (frameIndex() + 1) % count;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (frameIndex() - 1 + count) % count;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = count - 1;
    if (next === undefined) return;
    event.preventDefault();
    setFrameIndex(next);
    tabs[next]?.focus();
  };

  return (
    <article
      id={props.chapter.id}
      class={`bs-showcase-row is-${props.chapter.layout} is-${props.chapter.tone}`}
      aria-labelledby={`${props.chapter.id}-title`}
    >
      <div class="bs-showcase-copy">
        <p class="bs-showcase-kicker">
          <span>{props.chapter.number}</span>
          {props.chapter.eyebrow}
        </p>
        <h3 id={`${props.chapter.id}-title`}>{props.chapter.title}</h3>
        <p class="bs-showcase-summary">{props.chapter.summary}</p>

        <Show when={props.chapter.flow?.length}>
          <ol class="bs-showcase-flow" aria-label="Workflow chain">
            <For each={props.chapter.flow}>
              {(step) => <li>{step}</li>}
            </For>
          </ol>
        </Show>

        <Show when={props.chapter.highlights?.length}>
          <ul class="bs-showcase-points">
            <For each={props.chapter.highlights}>
              {(point) => (
                <li>
                  <Icon name="check" />
                  <span>{point}</span>
                </li>
              )}
            </For>
          </ul>
        </Show>

        <Show when={props.chapter.frames.length > 1}>
          <div
            class="bs-showcase-tabs"
            role="tablist"
            aria-label={`${props.chapter.title} views`}
            onKeyDown={onTabKey}
          >
            <For each={props.chapter.frames}>
              {(frame, index) => (
                <button
                  type="button"
                  role="tab"
                  ref={(el) => { tabs[index()] = el; }}
                  aria-selected={frameIndex() === index()}
                  tabindex={frameIndex() === index() ? 0 : -1}
                  onClick={() => setFrameIndex(index())}
                >
                  <span class="bs-showcase-tabs__num">{index() + 1}</span>
                  <span>{frame.tabLabel}</span>
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>

      <ShowcaseBezel
        chapter={props.chapter}
        frameIndex={frameIndex()}
        eager={props.eager}
        suspended={props.suspended}
        onInspect={(opener) => props.onInspect(props.chapter, frameIndex(), opener)}
      />
    </article>
  );
}

function SpatialRailShowcase(props: {
  chapter: ShowcaseChapter;
  onInspect: (chapter: ShowcaseChapter, index: number, opener: HTMLElement | null) => void;
}) {
  const [step, setStep] = createSignal(0);
  const tabs: HTMLButtonElement[] = [];

  const onTabKey = (event: KeyboardEvent) => {
    const count = props.chapter.frames.length;
    let next: number | undefined;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (step() + 1) % count;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (step() - 1 + count) % count;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = count - 1;
    if (next === undefined) return;
    event.preventDefault();
    setStep(next);
    tabs[next]?.focus();
  };

  return (
    <article
      id={props.chapter.id}
      class="bs-showcase-spatial"
      aria-labelledby={`${props.chapter.id}-title`}
    >
      <div class="bs-showcase-spatial__head">
        <p class="bs-showcase-kicker is-violet">
          <span>{props.chapter.number}</span>
          {props.chapter.eyebrow}
        </p>
        <h3 id={`${props.chapter.id}-title`}>{props.chapter.title}</h3>
        <p class="bs-showcase-summary">{props.chapter.summary}</p>
      </div>

      <div class="bs-showcase-spatial__grid">
        <div
          class="bs-spatial-rail"
          role="tablist"
          aria-orientation="vertical"
          aria-label="Spatial 3D mode steps"
          onKeyDown={onTabKey}
        >
          <For each={props.chapter.frames}>
            {(frame, index) => (
              <button
                type="button"
                role="tab"
                class="bs-spatial-step"
                ref={(el) => { tabs[index()] = el; }}
                aria-selected={step() === index()}
                tabindex={step() === index() ? 0 : -1}
                onClick={() => setStep(index())}
              >
                <span class="bs-spatial-step__label">{frame.tabLabel}</span>
                <strong>{frame.stepTitle}</strong>
                <span class="bs-spatial-step__copy">{frame.stepSummary}</span>
              </button>
            )}
          </For>
        </div>

        <ShowcaseBezel
          chapter={props.chapter}
          frameIndex={step()}
          onInspect={(opener) => props.onInspect(props.chapter, step(), opener)}
        />
      </div>
    </article>
  );
}

export function ShowcasesPage() {
  usePageMeta(() => ({
    title: 'Showcases | branespace.ai',
    path: '/showcases',
    description:
      'See how branespace unifies modular AI agents, composable conversation dashboards, full creative and business app plugins, replaceable databases, and Spatial 3D mode.',
  }));

  const [filter, setFilter] = createSignal<ShowcaseCategory>('all');
  const [lightbox, setLightbox] = createSignal<LightboxState | undefined>();
  const filterTabs: HTMLButtonElement[] = [];

  const upperChapters = createMemo(() =>
    filter() === 'all'
      ? SHOWCASE_CHAPTERS.slice(0, 4)
      : SHOWCASE_CHAPTERS.filter((c) => c.category === filter()),
  );
  const lowerChapters = createMemo(() =>
    filter() === 'all' ? SHOWCASE_CHAPTERS.slice(4) : [],
  );

  const openLightbox = (chapter: ShowcaseChapter, index: number, opener: HTMLElement | null) => {
    setLightbox({
      title: `${chapter.number} · ${chapter.title}`,
      frames: chapter.frames,
      index,
      opener,
    });
  };

  const jumpToChapter = (targetId: string) => {
    const chapter = SHOWCASE_CHAPTERS.find((item) => item.id === targetId);
    if (chapter && filter() !== 'all' && filter() !== chapter.category) {
      setFilter('all');
    }
    window.requestAnimationFrame(() => {
      const target = document.getElementById(targetId);
      if (!target) return;
      const reduced =
        document.documentElement.dataset.motion === 'paused' ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    });
  };

  const onFilterKey = (event: KeyboardEvent) => {
    const currentIndex = SHOWCASE_FILTERS.findIndex((item) => item.id === filter());
    const last = SHOWCASE_FILTERS.length - 1;
    let next: number | undefined;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = currentIndex === last ? 0 : currentIndex + 1;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = currentIndex === 0 ? last : currentIndex - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    if (next === undefined) return;
    const item = SHOWCASE_FILTERS[next];
    if (!item) return;
    event.preventDefault();
    setFilter(item.id);
    filterTabs[next]?.focus();
  };

  return (
    <div class="bs-showcases">
      <section class="bs-showcases-hero page-width" aria-labelledby="showcases-title">
        <div class="bs-showcases-hero__copy">
          <h1 id="showcases-title">
            One semantic space.<span>Unlimited modules.</span>
          </h1>
          <p class="bs-showcases-lead">
            Branespace is an invisible, abstract kernel where everything is a plugin: agents, harnesses, memory, models, tools, mini-apps, and complete applications. Compose software like building blocks alongside natural conversation, and switch any layer of your stack at any time without losing your data.
          </p>
          <div class="bs-showcases-actions">
            <a class="button button-primary" href="#showcase-gallery">
              Explore the showcases <Icon name="arrow" />
            </a>
            <a class="text-link" href="#swappable-stack">
              See the modular stack
            </a>
          </div>
          <div class="bs-showcases-pillars">
            <For each={HERO_PILLARS}>
              {(pillar) => (
                <div>
                  <strong>{pillar.title}</strong>
                  <span>{pillar.copy}</span>
                </div>
              )}
            </For>
          </div>
        </div>

        <EcosystemConstellation onJump={jumpToChapter} />
      </section>

      <section id="showcase-gallery" class="bs-showcases-band page-width" aria-labelledby="gallery-title">
        <div class="bs-showcases-header">
          <div>
            <h2 id="gallery-title">
              Built from plugins. <span>Connected by meaning.</span>
            </h2>
          </div>
          <div
            class="bs-showcases-filters"
            role="tablist"
            aria-label="Filter showcases by category"
            onKeyDown={onFilterKey}
          >
            <For each={SHOWCASE_FILTERS}>
              {(item, index) => (
                <button
                  type="button"
                  role="tab"
                  ref={(el) => { filterTabs[index()] = el; }}
                  aria-selected={filter() === item.id}
                  tabindex={filter() === item.id ? 0 : -1}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                </button>
              )}
            </For>
          </div>
        </div>

        <Show when={upperChapters().length > 0}>
          <div class="bs-showcases-list">
            <For each={upperChapters()}>
              {(chapter, index) =>
                chapter.layout === 'spatial-rail' ? (
                  <SpatialRailShowcase chapter={chapter} onInspect={openLightbox} />
                ) : (
                  <SplitShowcase
                    chapter={chapter}
                    eager={index() === 0}
                    suspended={Boolean(lightbox())}
                    onInspect={openLightbox}
                  />
                )
              }
            </For>
          </div>
        </Show>
      </section>

      <SwappableStackRibbon />

      <Show when={lowerChapters().length > 0}>
        <section class="bs-showcases-band bs-showcases-band--lower page-width" aria-label="Creative studios and Spatial 3D showcases">
          <div class="bs-showcases-list">
            <For each={lowerChapters()}>
              {(chapter) =>
                chapter.layout === 'spatial-rail' ? (
                  <SpatialRailShowcase chapter={chapter} onInspect={openLightbox} />
                ) : (
                  <SplitShowcase chapter={chapter} suspended={Boolean(lightbox())} onInspect={openLightbox} />
                )
              }
            </For>
          </div>
        </section>
      </Show>

      <section class="bs-showcases-closing" aria-labelledby="showcases-closing-title">
        <div class="page-width">
          <h2 id="showcases-closing-title" class="sr-only">Next steps</h2>
          <div class="bs-showcases-closing__grid">
            <article class="bs-showcases-cta is-violet">
              <p class="bs-showcase-kicker is-violet">Personal &amp; local-first</p>
              <h3>Run it on your own machine.</h3>
              <p>
                Start privately with SQLite, run local open models or cloud providers, and install only the plugins and permissions you want.
              </p>
              <div class="bs-showcases-cta__actions">
                <A class="button button-primary" href="/get-started">
                  Get Started <Icon name="arrow" />
                </A>
                <a class="text-link" href={`${SITE.registryOrigin}/plugins`}>
                  Browse plugins <Icon name="arrow" />
                </a>
              </div>
            </article>

            <article class="bs-showcases-cta is-cyan">
              <p class="bs-showcase-kicker is-cyan">Enterprise &amp; custom plugins</p>
              <h3>Connect your own systems.</h3>
              <p>
                Deploy on your private network with PostgreSQL, Oracle, MySQL, or MS SQL Server, and build custom plugins around your internal software and databases.
              </p>
              <div class="bs-showcases-cta__actions">
                <A class="button button-outline" href="/enterprise">
                  Explore Enterprise <Icon name="arrow" />
                </A>
                <a class="text-link" href={`${SITE.docsOrigin}/sdk-today`}>
                  Read the Plugin SDK <Icon name="arrow" />
                </a>
              </div>
            </article>
          </div>
          <p class="bs-showcases-note">
            These showcases illustrate real example plugins running in the local Web Shell. Branespace itself stays plugin-agnostic: what lives in your workspace depends on the modules you install, the profiles you choose, and the permissions you grant.
          </p>
        </div>
      </section>

      <ShowcaseLightbox
        state={lightbox()}
        onStep={(nextIndex) => setLightbox((prev) => (prev ? { ...prev, index: nextIndex } : prev))}
        onClose={() => setLightbox(undefined)}
      />
    </div>
  );
}

export default ShowcasesPage;
