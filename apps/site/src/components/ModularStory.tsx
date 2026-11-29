import { For, Show, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import { STORY_HEADING, STORY_LABELS, STORY_STEPS, STORY_TILES } from '../content/landing';
import {
  AI_TILES, STORY_PROFILES, runsOn, spaceLinks, stageLayout, tanglePaths, tileWorld,
  type Box, type StoryChapter, type StoryProfile, type TileId,
} from '../lib/storyStage';
import { Icon, type IconName } from './Icon';
import './ModularStory.css';

const ICONS: Record<TileId, IconName> = {
  saas: 'cloud', crm: 'user', apps: 'grid', databases: 'table', erp: 'blueprint', email: 'mail',
  models: 'spark', agents: 'bolt', memory: 'memory', compute: 'chip', tools: 'tool', mcps: 'plug',
};

/** What each contributing application draws once it becomes a component of the composed interface. */
const WIDGETS: Partial<Record<TileId, { kind: 'bars' | 'table' | 'list' | 'run'; parts: readonly number[] }>> = {
  crm: { kind: 'bars', parts: [38, 56, 44, 72, 60, 86, 68, 96] },
  databases: { kind: 'table', parts: [1, 2, 3, 4] },
  email: { kind: 'list', parts: [78, 58, 68] },
  agents: { kind: 'run', parts: [64, 82, 46] },
};

/** Below this stage width the tiles use the stacked, three-column arrangement. */
const COMPACT_BELOW = 520;

const place = (box: Box) => ({ '--x': String(box.x), '--y': String(box.y), '--w': String(box.w), '--h': String(box.h) });

/** Why branespace exists, told in four arrangements of the same twelve tiles. The tabs carry the content; the
 *  stage is an illustration of it, apart from the profile switch, which is a real control. */
export function ModularStory() {
  let stage!: HTMLDivElement;
  const tabs: HTMLButtonElement[] = [];
  const [chapter, setChapter] = createSignal<StoryChapter>('worlds');
  const [profile, setProfile] = createSignal<StoryProfile>('local');
  const [compact, setCompact] = createSignal(false);
  // Transitions start only after the first measurement, so a phone never animates out of the wide arrangement.
  const [ready, setReady] = createSignal(false);
  const [seen, setSeen] = createSignal(false);
  const [running, setRunning] = createSignal(false);

  const layout = createMemo(() => stageLayout(chapter(), compact()));
  const tangle = createMemo(() => tanglePaths(compact()));
  const links = createMemo(() => spaceLinks(compact()));

  onMount(() => {
    const measure = () => setCompact(stage.clientWidth < COMPACT_BELOW);
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(stage);
    const frame = window.requestAnimationFrame(() => setReady(true));
    // Ambient motion only runs while the stage is on screen; the tiles arrive the first time it is.
    const visible = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        setRunning(entry.isIntersecting);
        if (entry.isIntersecting) setSeen(true);
      }
    }, { threshold: 0.25 });
    visible.observe(stage);
    onCleanup(() => {
      resize.disconnect();
      visible.disconnect();
      window.cancelAnimationFrame(frame);
    });
  });

  const onTabKey = (event: KeyboardEvent) => {
    const index = STORY_STEPS.findIndex((step) => step.id === chapter());
    const last = STORY_STEPS.length - 1;
    let next: number | undefined;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = index === last ? 0 : index + 1;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = index === 0 ? last : index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    const target = next === undefined ? undefined : STORY_STEPS[next];
    if (next === undefined || !target) return;
    event.preventDefault();
    setChapter(target.id);
    tabs[next]?.focus();
  };

  const onProfileKey = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (STORY_PROFILES.indexOf(profile()) + step + STORY_PROFILES.length) % STORY_PROFILES.length;
    setProfile(STORY_PROFILES[next]!);
    (event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };

  return <section class="story-section chapter" id="modular-intelligence" aria-labelledby="story-title">
    <div class="ambient-field story-ambient" aria-hidden="true" />
    <div class="story-grid page-width">
      <h2 id="story-title">{STORY_HEADING.lead}<br /><span>{STORY_HEADING.accent}</span></h2>

      <div
        class="story-stage"
        ref={stage}
        classList={{ 'is-compact': compact(), 'is-ready': ready(), 'is-seen': seen(), 'is-running': running() }}
        data-chapter={chapter()}
        data-profile={profile()}
        style={{ '--stage-h': String(layout().height) }}
      >
        <div class="story-art" aria-hidden="true">
          <svg class="story-tangle" viewBox={`0 0 100 ${layout().height}`} preserveAspectRatio="none">
            <For each={tangle()}>{(d, index) => <path d={d} style={{ '--i': String(index()) }} />}</For>
          </svg>
          <div class="story-space story-box" style={place(layout().space)} />
          <svg class="story-links" viewBox={`0 0 100 ${layout().height}`} preserveAspectRatio="none">
            <For each={links()}>{(link) => <line x1={link.x1} y1={link.y1} x2={link.x2} y2={link.y2} />}</For>
          </svg>
          <For each={links()}>{(link, index) => <i class="story-pulse" style={{
            // Alternate the direction of travel from one line to the next.
            '--x1': String(index() % 2 ? link.x2 : link.x1), '--y1': String(index() % 2 ? link.y2 : link.y1),
            '--x2': String(index() % 2 ? link.x1 : link.x2), '--y2': String(index() % 2 ? link.y1 : link.y2),
            '--i': String(index()),
          }} />}</For>
          <div class="story-kernel story-box" style={place(layout().kernel)}><span>{STORY_LABELS.kernel}</span></div>
          <p class="story-caption story-box is-software" style={place(layout().captions.software)}>{STORY_LABELS.software}</p>
          <p class="story-caption story-box is-ai" style={place(layout().captions.ai)}>{STORY_LABELS.ai}</p>
          <p class="story-caption story-box is-space" style={place(layout().captions.space)}>{STORY_LABELS.space}</p>
          <div class="story-prompt story-box" style={place(layout().prompt)}><Icon name="spark" /><i /><Icon name="arrow" /></div>
          <For each={STORY_TILES}>{(tile, index) => {
            const box = () => layout().tiles[tile.id];
            const world = tileWorld(tile.id);
            const widget = WIDGETS[tile.id];
            const runs = () => world === 'ai' ? runsOn(profile(), tile.id as typeof AI_TILES[number]) : undefined;
            return <div
              class={`story-tile story-box is-${world}`}
              data-mode={box().mode}
              data-runs={runs()}
              style={{ ...place(box()), '--r': String(box().r), '--i': String(index()) }}
            >
              <div class="story-tile__body">
                <span class="story-tile__head">
                  <Icon name={ICONS[tile.id]} />
                  <span class="story-tile__text">
                    <span class="story-tile__label">{tile.label}</span>
                    <Show when={world === 'ai'}>
                      <span class="story-tile__runs">
                        <span class="is-local"><i />{STORY_LABELS.runsOn.local}</span>
                        <span class="is-remote"><i />{STORY_LABELS.runsOn.remote}</span>
                      </span>
                    </Show>
                  </span>
                </span>
                <Show when={widget}>{(item) => <span class={`story-widget is-${item().kind}`}>
                  <For each={item().parts}>{(part, n) => <i style={{ '--v': String(part), '--n': String(n()) }} />}</For>
                </span>}</Show>
              </div>
            </div>;
          }}</For>
        </div>

        <div
          class="story-profiles story-box"
          style={place(layout().profiles)}
          inert={chapter() !== 'modular'}
        >
          <span class="story-profiles__label" id="story-profile-label">{STORY_LABELS.profile}</span>
          <div class="story-profiles__options" role="radiogroup" aria-labelledby="story-profile-label" onKeyDown={onProfileKey}>
            <For each={STORY_PROFILES}>{(id) => <button
              type="button"
              role="radio"
              aria-checked={profile() === id}
              tabindex={profile() === id ? 0 : -1}
              onClick={() => setProfile(id)}
            >{STORY_LABELS.profiles[id]}</button>}</For>
          </div>
        </div>
      </div>

      <div class="story-tabs" role="tablist" aria-orientation="vertical" aria-labelledby="story-title" onKeyDown={onTabKey}>
        <For each={STORY_STEPS}>{(step, index) => <button
          type="button"
          role="tab"
          id={`story-tab-${step.id}`}
          ref={(element) => { tabs[index()] = element; }}
          aria-selected={chapter() === step.id}
          aria-controls={`story-panel-${step.id}`}
          tabindex={chapter() === step.id ? 0 : -1}
          onClick={() => setChapter(step.id)}
        >{step.title}</button>}</For>
      </div>

      <div class="story-panels">
        <For each={STORY_STEPS}>{(step) => <div
          class="story-panel"
          classList={{ 'is-active': chapter() === step.id }}
          role="tabpanel"
          id={`story-panel-${step.id}`}
          aria-labelledby={`story-tab-${step.id}`}
        ><p>{step.copy}</p></div>}</For>
      </div>
    </div>
  </section>;
}
