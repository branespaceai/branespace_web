import { For, createSignal } from 'solid-js';

interface PluginGalleryProps {
  screenshots: readonly string[];
  name: string;
}

export function PluginGallery(props: PluginGalleryProps) {
  const [selected, setSelected] = createSignal(0);
  const current = () => props.screenshots[selected()] ?? props.screenshots[0];

  return (
    <section class="plugin-gallery" aria-label={`${props.name} screenshots`}>
      <div class="gallery-main">
        {current() ? <img src={current()} alt={`${props.name} screenshot ${selected() + 1}`} /> : <div class="gallery-placeholder" />}
      </div>
      <div class="gallery-thumbs">
        <For each={props.screenshots}>{(screenshot, index) => (
          <button type="button" classList={{ active: selected() === index() }} onClick={() => setSelected(index())}>
            <img src={screenshot} alt={`Show screenshot ${index() + 1}`} />
          </button>
        )}</For>
      </div>
    </section>
  );
}
