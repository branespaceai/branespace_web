import { createSignal, Show, onCleanup, onMount } from 'solid-js';
import { Icon } from './Icon';

export interface ProductFilmProps {
  /** The full film. Opened in a dialog, and fetched only when asked for. */
  videoUrl?: string;
  /** A short silent loop that plays in the frame on arrival. */
  teaserUrl?: string;
  posterUrl: string;
  captionsUrl?: string;
  /** Running time of the full film, shown beside the play control. */
  duration?: string;
}

/** People who ask for less motion or less data get the still poster and start the loop themselves. */
function startsHeld(): boolean {
  if (typeof window === 'undefined') return true;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches || connection?.saveData === true;
}

/** Real HTML controls, not a screenshot of a player. The poster loads on arrival and the teaser plays over it;
 *  the full film and its captions are not fetched until requested. */
export function ProductFilm(props: ProductFilmProps) {
  let dialog!: HTMLDialogElement;
  let video: HTMLVideoElement | undefined;
  let teaser: HTMLVideoElement | undefined;
  let trigger: HTMLElement | null = null;
  let previousOverflow = '';
  let inView = true;
  const [opened, setOpened] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  // The teaser replaces the poster once it has a frame to show, and stays up when paused.
  const [live, setLive] = createSignal(false);
  const [held, setHeld] = createSignal(startsHeld());

  /** The teaser runs only while it is wanted, on screen, and not behind the full film. */
  const syncTeaser = () => {
    if (!teaser) return;
    if (held() || !inView || opened() || document.hidden) { teaser.pause(); return; }
    teaser.muted = true;
    // A browser may refuse to start it (low-power mode, a strict autoplay setting): hand the choice to the visitor.
    // A play interrupted by our own pause, while scrolling past, is not a refusal.
    teaser.play().catch((error: unknown) => { if ((error as DOMException | undefined)?.name === 'NotAllowedError') setHeld(true); });
  };
  const toggleTeaser = () => { setHeld(!held()); syncTeaser(); };

  onMount(() => {
    if (!teaser) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) inView = entry.isIntersecting;
      syncTeaser();
    }, { threshold: 0.2 });
    observer.observe(teaser);
    document.addEventListener('visibilitychange', syncTeaser);
    syncTeaser();
    onCleanup(() => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncTeaser);
    });
  });

  const show = () => {
    trigger = document.activeElement as HTMLElement;
    previousOverflow = document.body.style.overflow;
    setFailed(false);
    setOpened(true);
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    syncTeaser();
    // The visitor pressed play, so the film starts; its own controls take over from there.
    queueMicrotask(() => { video?.play().catch(() => { /* The controls remain available. */ }); });
  };
  const restore = () => {
    video?.pause();
    document.body.style.overflow = previousOverflow;
    setOpened(false);
    trigger?.focus();
    syncTeaser();
  };
  const close = () => dialog.close();
  onCleanup(() => {
    video?.pause();
    teaser?.pause();
    if (opened()) document.body.style.overflow = previousOverflow;
  });

  const label = () => props.teaserUrl && props.videoUrl ? 'Watch the full demo' : props.videoUrl ? 'Watch the vision' : 'Explore the vision';
  const triggerName = () => props.teaserUrl && props.videoUrl
    ? `${label()}${props.duration ? `, ${props.duration}` : ''}`
    : props.videoUrl ? 'Watch the branespace product film' : 'Open the product film preview';

  return <>
    <div class="film-frame" id="product-demo" classList={{ 'has-teaser': Boolean(props.teaserUrl), 'is-live': live() }}>

      <button type="button" class="film-trigger" onClick={show} aria-haspopup="dialog" aria-label={triggerName()}>
        <img class="film-art" src={props.posterUrl} width="1920" height="1080" alt="The branespace workspace: a 3D scene and CRM charts beside an agent conversation" fetchpriority="high" decoding="async" />
        <Show when={props.teaserUrl}>{(src) => <video
          ref={teaser}
          class="film-teaser"
          src={src()}
          muted
          loop
          playsinline
          preload={held() ? 'none' : 'auto'}
          tabindex="-1"
          aria-hidden="true"
          onPlaying={() => setLive(true)}
        />}</Show>
        <span class="film-center"><span class="play-disc"><Icon name="play" /></span><span class="film-play-label">{label()}</span><Show when={props.teaserUrl && props.duration}><span class="film-duration">{props.duration}</span></Show></span>

      </button>
      <Show when={props.teaserUrl}>
        <button type="button" class="film-pause" onClick={toggleTeaser} aria-label={held() ? 'Play the preview' : 'Pause the preview'} title={held() ? 'Play the preview' : 'Pause the preview'}>
          <Icon name={held() ? 'play' : 'pause'} />
        </button>
      </Show>
      <Show when={props.videoUrl && !props.teaserUrl}><div class="film-bottomline"><span>The branespace product film</span></div></Show>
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
