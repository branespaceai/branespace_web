import { For, Show, createSignal, onCleanup } from 'solid-js';
import { pluginScreenshots } from '../lib/plugin-screenshots';
import { RegistryIcon } from './RegistryIcon';

interface PluginGalleryProps {
  screenshots: readonly string[];
  name: string;
}

export function PluginGallery(props: PluginGalleryProps) {
  let dialog!: HTMLDialogElement;
  let canvas!: HTMLDivElement;
  let opener: HTMLButtonElement;
  const [selected, setSelected] = createSignal(0);
  const [zoomed, setZoomed] = createSignal(false);
  const multiple = () => props.screenshots.length > 1;
  const current = () => props.screenshots[selected()]!;
  const metadata = (src: string) => pluginScreenshots.find(image => image.src === src);
  const caption = (src: string, index: number) => metadata(src)?.caption ?? `Screenshot ${index + 1}`;

  function step(delta: number) {
    setZoomed(false);
    const count = props.screenshots.length;
    setSelected(index => (index + delta + count) % count);
  }

  function toggleZoom(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
    if (zoomed()) {
      setZoomed(false);
      return;
    }
    // Center on the tapped detail, or the middle for a keyboard activation.
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = event.detail ? (event.clientX - bounds.left) / bounds.width : 0.5;
    const y = event.detail ? (event.clientY - bounds.top) / bounds.height : 0.5;
    setZoomed(true);
    canvas.scrollTo(x * canvas.scrollWidth - canvas.clientWidth / 2, y * canvas.scrollHeight - canvas.clientHeight / 2);
  }

  function handleKey(event: KeyboardEvent) {
    // Keep arrow keys available for panning a full-resolution image.
    if (!multiple() || zoomed() || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  }

  onCleanup(() => dialog.close());

  return (
    <section class="plugin-gallery" aria-label={`${props.name} screenshots`}>
      <div class="gallery-thumbs">
        <For each={props.screenshots}>{(src, index) => (
          <button type="button" aria-haspopup="dialog" onClick={event => {
            opener = event.currentTarget;
            setSelected(index());
            dialog.showModal();
          }}>
            <img src={src} alt="" decoding="async" />
            <span>{caption(src, index())}<RegistryIcon name="expand" /></span>
          </button>
        )}</For>
      </div>
      <dialog ref={dialog} class="gallery-viewer" aria-label={`${props.name} screenshots`}
        onKeyDown={handleKey}
        onClick={event => { if (event.target === dialog) dialog.close(); }}
        onClose={() => {
          setZoomed(false);
          opener.focus({ preventScroll: true });
        }}>
        <div class="gallery-toolbar">
          <span aria-live="polite">
            {caption(current(), selected())}
            <Show when={multiple()}><span class="gallery-count">{selected() + 1} / {props.screenshots.length}</span></Show>
          </span>
          <Show when={multiple()}>
            <button type="button" aria-label="Previous screenshot" class="gallery-prev" onClick={() => step(-1)}><RegistryIcon name="arrow" /></button>
            <button type="button" aria-label="Next screenshot" onClick={() => step(1)}><RegistryIcon name="arrow" /></button>
          </Show>
          <button type="button" aria-label="Close preview" autofocus onClick={() => dialog.close()}><RegistryIcon name="close" /></button>
        </div>
        <div ref={canvas} class="gallery-canvas">
          <button type="button" classList={{ zoomed: zoomed() }} onClick={toggleZoom}
            aria-label={zoomed() ? 'Fit screenshot to window' : 'Zoom in'} aria-describedby="gallery-image">
            <img id="gallery-image" src={current()} alt={metadata(current())?.alt ?? `${props.name} screenshot ${selected() + 1}`} />
          </button>
        </div>
      </dialog>
    </section>
  );
}
