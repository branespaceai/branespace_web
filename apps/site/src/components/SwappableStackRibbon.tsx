import { For, createSignal, onCleanup, onMount } from 'solid-js';
import { SWAPPABLE_SLOTS, type SwappableSlot } from '../content/showcases';
import { Icon } from './Icon';

type SlotId = SwappableSlot['id'];

/** Interactive architectural bridge showing that LLM providers, agentic harnesses, and storage/app
 *  suites can be replaced independently while the persistent semantic space stays untouched. */
export function SwappableStackRibbon() {
  let section!: HTMLElement;
  const [indices, setIndices] = createSignal<Record<SlotId, number>>({ model: 0, harness: 0, storage: 0 });
  const [flips, setFlips] = createSignal<Record<SlotId, number>>({ model: 0, harness: 0, storage: 0 });
  const [running, setRunning] = createSignal(false);

  onMount(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) setRunning(entry.isIntersecting);
    }, { threshold: 0.2 });
    observer.observe(section);
    onCleanup(() => observer.disconnect());
  });

  const cycle = (slot: SwappableSlot) => {
    setIndices((prev) => ({
      ...prev,
      [slot.id]: (prev[slot.id] + 1) % slot.options.length,
    }));
    setFlips((prev) => ({
      ...prev,
      [slot.id]: prev[slot.id] + 1,
    }));
  };

  return (
    <section
      ref={section}
      id="swappable-stack"
      class="bs-stack-bridge"
      classList={{ 'is-running': running() }}
      aria-labelledby="swappable-stack-title"
    >
      <div class="bs-stack-bridge__inner page-width">
        <div class="bs-stack-bridge__head">
          <h2 id="swappable-stack-title">Swap any module. <span>Keep your world.</span></h2>
          <p>
            Every showcase runs on replaceable plugins, from remote or local model providers to the agentic harness and database backend. Click any slot below to see how you can switch your stack with a profile while your data stays untouched.
          </p>
        </div>

        <div class="bs-stack-bridge__slots" role="group" aria-label="Replaceable stack layers">
          <For each={SWAPPABLE_SLOTS}>
            {(slot) => {
              const current = () => slot.options[indices()[slot.id]]!;
              const flipState = () => {
                const count = flips()[slot.id];
                if (count === 0) return '';
                return count % 2 === 1 ? 'is-reseat-a' : 'is-reseat-b';
              };
              return (
                <button
                  type="button"
                  class={`bs-stack-slot is-${slot.tone} ${flipState()}`}
                  onClick={() => cycle(slot)}
                  aria-label={`${slot.label}: ${current().name}. Activate to cycle module options.`}
                >
                  <span class="bs-stack-slot__top">
                    <span class="bs-stack-slot__meta">
                      <Icon name={slot.icon} />
                      <span>{slot.label}</span>
                    </span>
                    <span class="bs-stack-slot__action" aria-hidden="true">
                      <Icon name="swap" />
                      <span>Swap</span>
                    </span>
                  </span>
                  <strong class="bs-stack-slot__name">{current().name}</strong>
                  <span class="bs-stack-slot__scope">{current().scope}</span>
                  <span class="bs-stack-slot__detail">{current().detail}</span>
                  <span class="bs-stack-slot__dots" aria-hidden="true">
                    <For each={slot.options}>
                      {(_, idx) => <i classList={{ 'is-current': indices()[slot.id] === idx() }} />}
                    </For>
                  </span>
                </button>
              );
            }}
          </For>
        </div>

        <div class="bs-stack-bridge__rails" aria-hidden="true">
          <span class="bs-stack-bridge__rail is-cyan"><i /></span>
          <span class="bs-stack-bridge__rail is-violet"><i /></span>
          <span class="bs-stack-bridge__rail is-cyan"><i /></span>
        </div>

        <div class="bs-stack-bridge__base">
          <div class="bs-stack-bridge__base-id">
            <img src="/brand/branespace-symbol-gradient.svg" width="512" height="512" alt="" decoding="async" />
            <div>
              <strong>Your persistent semantic space stays untouched</strong>
              <span>Conversations, artifacts, relations, permissions, and audit history survive every swap.</span>
            </div>
          </div>
          <span class="bs-stack-bridge__tag">Stable kernel contracts</span>
        </div>
      </div>
    </section>
  );
}
