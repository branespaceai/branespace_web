import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import type { HeroTeaserClip } from '../config/site';
import { Icon } from './Icon';

export interface ProductFilmProps {
  /** The full film. Opened in a dialog, and fetched only when asked for. */
  videoUrl?: string;
  /** A single short silent loop (fallback when teasers is not provided). */
  teaserUrl?: string;
  /** Ordered silent preview clips that cycle seamlessly in the hero frame. */
  teasers?: readonly HeroTeaserClip[];
  posterUrl: string;
  captionsUrl?: string;
  /** Running time of the full film, shown beside the play control. */
  duration?: string;
}

/** People who ask for less motion or less data get the still poster and start the loop themselves. */
function startsHeld(): boolean {
  if (typeof window === 'undefined') return true;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return (
    document.documentElement.dataset.motion === 'paused' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    connection?.saveData === true
  );
}

/** Real HTML controls, not a screenshot of a player. The poster loads on arrival and the silent teasers cycle
 *  over it; the full film and its captions are not fetched until requested. */
export function ProductFilm(props: ProductFilmProps) {
  let frameEl!: HTMLDivElement;
  let dialog!: HTMLDialogElement;
  let video: HTMLVideoElement | undefined;
  const teaserRefs: (HTMLVideoElement | undefined)[] = [];
  let trigger: HTMLElement | null = null;
  let previousOverflow = '';
  const [opened, setOpened] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [activeIndex, setActiveIndex] = createSignal(0);
  const [readyClips, setReadyClips] = createSignal<Record<number, boolean>>({});
  const [warmNext, setWarmNext] = createSignal(false);
  const [inView, setInView] = createSignal(true);
  const [pageHidden, setPageHidden] = createSignal(typeof document !== 'undefined' && document.hidden);
  const [held, setHeld] = createSignal(startsHeld());

  const clips = createMemo<readonly HeroTeaserClip[]>(() => {
    if (props.teasers?.length) return props.teasers;
    if (props.teaserUrl) {
      return [{ id: 'primary', label: 'Workspace overview', src: props.teaserUrl, poster: props.posterUrl }];
    }
    return [];
  });

  const hasTeaser = () => clips().length > 0;
  const activeClip = () => clips()[activeIndex()] ?? clips()[0];
  const activePoster = () => activeClip()?.poster || props.posterUrl;

  const markReady = (index: number) => {
    setReadyClips((prev) => (prev[index] ? prev : { ...prev, [index]: true }));
  };

  const selectClip = (nextIndex: number) => {
    const list = clips();
    if (nextIndex < 0 || nextIndex >= list.length) return;
    if (nextIndex > 0) setWarmNext(true);
    const target = teaserRefs[nextIndex];
    if (target && target.readyState >= 1) {
      try {
        target.currentTime = 0;
      } catch {
        /* Ignore seek before metadata is available. */
      }
    }
    setActiveIndex(nextIndex);
  };

  /** Only the active clip plays, and only while wanted, on screen, and not behind the full film. */
  createEffect(() => {
    const list = clips();
    const active = activeIndex();
    const shouldPlay = list.length > 0 && !held() && inView() && !opened() && !pageHidden();
    for (let i = 0; i < list.length; i++) {
      const el = teaserRefs[i];
      if (!el) continue;
      if (i !== active || !shouldPlay) {
        el.pause();
        continue;
      }
      el.muted = true;
      // A browser may refuse to start it (low-power mode, a strict autoplay setting): hand the choice to the visitor.
      // A play interrupted by our own pause, while scrolling past, is not a refusal.
      el.play().catch((error: unknown) => {
        if ((error as DOMException | undefined)?.name === 'NotAllowedError') setHeld(true);
      });
    }
  });

  const toggleTeaser = () => setHeld(!held());

  onMount(() => {
    if (!hasTeaser()) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) setInView(entry.isIntersecting);
    }, { threshold: 0.2 });
    observer.observe(frameEl);

    const onVisibility = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    const motionObserver = new MutationObserver(() => {
      setHeld(document.documentElement.dataset.motion === 'paused' ? true : startsHeld());
    });
    motionObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });

    onCleanup(() => {
      observer.disconnect();
      motionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    });
  });

  const show = () => {
    trigger = document.activeElement as HTMLElement;
    previousOverflow = document.body.style.overflow;
    setFailed(false);
    setOpened(true);
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    // The visitor pressed play, so the film starts; its own controls take over from there.
    queueMicrotask(() => { video?.play().catch(() => { /* The controls remain available. */ }); });
  };
  const restore = () => {
    video?.pause();
    document.body.style.overflow = previousOverflow;
    setOpened(false);
    trigger?.focus();
  };
  const close = () => dialog.close();
  onCleanup(() => {
    video?.pause();
    for (const el of teaserRefs) el?.pause();
    if (opened()) document.body.style.overflow = previousOverflow;
  });

  const label = () => hasTeaser() && props.videoUrl ? 'Watch the full demo' : props.videoUrl ? 'Watch the vision' : 'Explore the vision';
  const triggerName = () => hasTeaser() && props.videoUrl
    ? `${label()}${props.duration ? `, ${props.duration}` : ''}`
    : props.videoUrl ? 'Watch the branespace product film' : 'Open the product film preview';

  return <>
    <div ref={frameEl} class="film-frame" id="product-demo" classList={{ 'has-teaser': hasTeaser(), 'is-live': Boolean(readyClips()[activeIndex()]) }}>

      <button type="button" class="film-trigger" onClick={show} aria-haspopup="dialog" aria-label={triggerName()}>
        <img class="film-art" src={activePoster()} width="1920" height="1080" alt="The branespace workspace: a 3D scene and business charts beside an agent conversation" fetchpriority="high" decoding="async" />
        <For each={clips()}>
          {(clip, index) => (
            <video
              ref={(el) => { teaserRefs[index()] = el; }}
              class="film-teaser"
              classList={{ 'is-current': activeIndex() === index(), 'is-ready': Boolean(readyClips()[index()]) }}
              src={clip.src}
              poster={clip.poster || props.posterUrl}
              muted
              loop={clips().length === 1}
              playsinline
              preload={held() ? 'none' : index() === 0 || warmNext() ? 'auto' : 'none'}
              tabindex="-1"
              aria-hidden="true"
              onPlaying={() => markReady(index())}
              onTimeUpdate={(event) => {
                if (index() === 0 && clips().length > 1 && !warmNext() && event.currentTarget.currentTime >= 15) {
                  setWarmNext(true);
                }
              }}
              onEnded={() => {
                if (clips().length > 1 && activeIndex() === index()) {
                  selectClip((index() + 1) % clips().length);
                }
              }}
            />
          )}
        </For>
        <span class="film-center"><span class="play-disc"><Icon name="play" /></span><span class="film-play-label">{label()}</span><Show when={hasTeaser() && props.duration}><span class="film-duration">{props.duration}</span></Show></span>

      </button>
      <Show when={hasTeaser()}>
        <div class="film-controls">
          <Show when={clips().length > 1}>
            <div class="film-switcher" role="group" aria-label="Preview clips">
              <For each={clips()}>
                {(clip, index) => (
                  <button
                    type="button"
                    class="film-dot"
                    aria-pressed={activeIndex() === index()}
                    aria-label={`Show preview ${index() + 1} of ${clips().length}: ${clip.label}`}
                    title={clip.label}
                    onClick={() => selectClip(index())}
                  >
                    <span aria-hidden="true" />
                  </button>
                )}
              </For>
            </div>
          </Show>
          <button type="button" class="film-pause" onClick={toggleTeaser} aria-label={held() ? 'Play the preview' : 'Pause the preview'} title={held() ? 'Play the preview' : 'Pause the preview'}>
            <Icon name={held() ? 'play' : 'pause'} />
          </button>
        </div>
      </Show>
      <Show when={props.videoUrl && !hasTeaser()}><div class="film-bottomline"><span>The branespace product film</span></div></Show>
    </div>
    <dialog class="film-dialog" ref={dialog} onClose={restore} aria-labelledby="film-dialog-title" onClick={(event) => { if (event.target === dialog) close(); }}>
      <div class="film-dialog-content">
        <div class="film-dialog-heading"><div><h2 id="film-dialog-title">A more connected way to work.</h2></div><button class="icon-button" type="button" autofocus aria-label="Close product film" onClick={close}><Icon name="close" /></button></div>
        <Show when={opened()}>
          <Show when={props.videoUrl} fallback={<div class="film-coming-soon"><img src={props.posterUrl} width="440" height="242" alt="Illustration of a connected spatial AI environment" /><p>This is a visual concept, not recorded product footage.</p><button type="button" class="button button-primary" onClick={close}>Continue exploring <Icon name="arrow" /></button></div>}>
            {(src) => <><video ref={video} class="film-video" src={src()} poster={props.posterUrl} controls playsinline preload="metadata" onError={() => setFailed(true)} aria-label="branespace product film"><Show when={props.captionsUrl}>{(captions) => <track kind="captions" src={captions()} srclang="en" label="English" default />}</Show></video><Show when={failed()}><p class="media-error" role="alert">The film could not be loaded. <a href={src()} target="_blank" rel="noreferrer">Open the video directly</a>, or try again later.</p></Show></>}
          </Show>
        </Show>
      </div>
    </dialog>
  </>;
}
