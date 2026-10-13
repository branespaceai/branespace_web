import { createSignal, Show, onCleanup } from 'solid-js';
import { Icon } from './Icon';

export interface ProductFilmProps {
  videoUrl?: string;
  posterUrl: string;
  captionsUrl?: string;
}

/** Real HTML controls, not a screenshot of a player. Video and captions are not fetched until requested; the poster loads on arrival. */
export function ProductFilm(props: ProductFilmProps) {
  let dialog!: HTMLDialogElement;
  let video: HTMLVideoElement | undefined;
  let trigger: HTMLElement | null = null;
  let previousOverflow = '';
  const [opened, setOpened] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const show = () => {
    trigger = document.activeElement as HTMLElement;
    previousOverflow = document.body.style.overflow;
    setFailed(false);
    setOpened(true);
    dialog.showModal();
    document.body.style.overflow = 'hidden';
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
    if (opened()) document.body.style.overflow = previousOverflow;
  });

  return <>
    <div class="film-frame" id="product-demo">

      <button type="button" class="film-trigger" onClick={show} aria-haspopup="dialog" aria-label={props.videoUrl ? 'Watch the branespace product film' : 'Open the product film preview'}>
        <img class="film-art" src={props.posterUrl} width="440" height="242" alt="Concept illustration of a spatial AI interface with connected knowledge, applications, agents and compute" fetchpriority="high" />
        <span class="film-center"><span class="play-disc"><Icon name="play" /></span><span class="film-play-label">{props.videoUrl ? 'Watch the vision' : 'Explore the vision'}</span></span>

      </button>
      <div class="film-bottomline"><span>{props.videoUrl ? 'The branespace product film' : 'Product film coming soon'}</span></div>
    </div>
    <dialog class="film-dialog" ref={dialog} onClose={restore} aria-labelledby="film-dialog-title" onClick={(event) => { if (event.target === dialog) close(); }}>
      <div class="film-dialog-content">
        <div class="film-dialog-heading"><div><h2 id="film-dialog-title">{props.videoUrl ? 'A more connected way to work.' : 'The product film is on its way.'}</h2></div><button class="icon-button" type="button" autofocus aria-label="Close product film" onClick={close}><Icon name="close" /></button></div>
        <Show when={opened()}>
          <Show when={props.videoUrl} fallback={<div class="film-coming-soon"><img src={props.posterUrl} width="440" height="242" alt="Illustration of a connected spatial AI environment" /><p>This is a visual concept, not recorded product footage. The upcoming film will show the branespace interface and the work that stays connected within it.</p><button type="button" class="button button-primary" onClick={close}>Continue exploring <Icon name="arrow" /></button></div>}>
            {(src) => <><video ref={video} class="film-video" src={src()} poster={props.posterUrl} controls playsinline preload="metadata" onError={() => setFailed(true)} aria-label="branespace product film"><Show when={props.captionsUrl}>{(captions) => <track kind="captions" src={captions()} srclang="en" label="English" default />}</Show></video><Show when={failed()}><p class="media-error" role="alert">The film could not be loaded. <a href={src()} target="_blank" rel="noreferrer">Open the video directly</a>, or try again later.</p></Show></>}
          </Show>
        </Show>
      </div>
    </dialog>
  </>;
}
