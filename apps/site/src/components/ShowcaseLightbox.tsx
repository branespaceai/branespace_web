import { Show, createEffect, onCleanup } from 'solid-js';
import type { ShowcaseFrame } from '../content/showcases';
import { Icon } from './Icon';

export interface LightboxState {
  title: string;
  frames: readonly ShowcaseFrame[];
  index: number;
  opener?: HTMLElement | null;
}

/** Native <dialog> lightbox for inspecting showcase screenshots and videos at full scale,
 *  with Escape focus restoration and keyboard left/right stepping for multi-frame showcases. */
export function ShowcaseLightbox(props: {
  state: LightboxState | undefined;
  onStep: (nextIndex: number) => void;
  onClose: () => void;
}) {
  let dialog!: HTMLDialogElement;
  let closeButton!: HTMLButtonElement;
  let videoEl: HTMLVideoElement | undefined;
  let lastOpener: HTMLElement | null | undefined;

  const frame = () => {
    const s = props.state;
    return s ? s.frames[s.index] : undefined;
  };

  createEffect(() => {
    const s = props.state;
    const current = frame();
    if (s) {
      lastOpener = s.opener;
      if (dialog && !dialog.open) {
        dialog.showModal();
        closeButton?.focus();
      }
      if (current?.kind === 'video') {
        queueMicrotask(() => {
          videoEl?.play().catch(() => { /* Native controls remain available. */ });
        });
      }
    } else if (dialog?.open) {
      videoEl?.pause();
      dialog.close();
    }
  });

  const handleClose = () => {
    videoEl?.pause();
    const opener = lastOpener;
    lastOpener = undefined;
    props.onClose();
    if (opener && opener.isConnected) opener.focus();
  };

  const step = (delta: number) => {
    const s = props.state;
    if (!s || s.frames.length < 2) return;
    const next = (s.index + delta + s.frames.length) % s.frames.length;
    props.onStep(next);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!props.state || props.state.frames.length < 2) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      step(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      step(-1);
    }
  };

  onCleanup(() => {
    videoEl?.pause();
    if (dialog?.open) dialog.close();
  });

  return (
    <dialog
      ref={dialog}
      class="bs-showcase-lightbox"
      aria-labelledby="showcase-lightbox-title"
      onClose={handleClose}
      onKeyDown={onKeyDown}
      onClick={(event) => {
        if (event.target === dialog) dialog.close();
      }}
    >
      <Show when={props.state && frame()}>
        {(currentFrame) => (
          <div class="bs-showcase-lightbox__inner">
            <div class="bs-showcase-lightbox__head">
              <div>
                <h2 id="showcase-lightbox-title">{props.state!.title}</h2>
                <p class="bs-showcase-lightbox__meta">
                  <span>{currentFrame().tabLabel}</span>
                  <Show when={props.state!.frames.length > 1}>
                    <span class="bs-showcase-lightbox__count">
                      {props.state!.index + 1} / {props.state!.frames.length}
                    </span>
                  </Show>
                </p>
              </div>
              <div class="bs-showcase-lightbox__controls">
                <Show when={props.state!.frames.length > 1}>
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Previous frame"
                    onClick={() => step(-1)}
                  >
                    <Icon name="arrow" class="is-flipped" />
                  </button>
                  <button
                    type="button"
                    class="icon-button"
                    aria-label="Next frame"
                    onClick={() => step(1)}
                  >
                    <Icon name="arrow" />
                  </button>
                </Show>
                <button
                  ref={closeButton}
                  type="button"
                  class="icon-button"
                  aria-label="Close full-size showcase preview"
                  onClick={() => dialog.close()}
                >
                  <Icon name="close" />
                </button>
              </div>
            </div>
            <figure class="bs-showcase-lightbox__figure">
              <Show
                when={currentFrame().kind === 'video'}
                fallback={
                  <img
                    src={currentFrame().src}
                    alt={currentFrame().alt}
                    width={currentFrame().width ?? 1920}
                    height={currentFrame().height ?? 960}
                    decoding="async"
                  />
                }
              >
                <video
                  ref={videoEl}
                  class="bs-showcase-lightbox__video"
                  src={currentFrame().src}
                  poster={currentFrame().poster}
                  width={currentFrame().width ?? 1920}
                  height={currentFrame().height ?? 1080}
                  muted
                  controls
                  playsinline
                  preload="metadata"
                  aria-label={currentFrame().alt}
                />
              </Show>
              <figcaption>{currentFrame().caption}</figcaption>
            </figure>
          </div>
        )}
      </Show>
    </dialog>
  );
}
