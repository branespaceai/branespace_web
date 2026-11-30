import { For, createSignal, onCleanup, onMount } from 'solid-js';
import { CONSTELLATION_LINKS, CONSTELLATION_NODES, type ConstellationNode } from '../content/showcases';
import { Icon } from './Icon';

const CENTER = 250;
const RADIUS = 186;

function polar(angleDeg: number, radius = RADIUS): readonly [number, number] {
  const rad = (angleDeg * Math.PI) / 180;
  return [CENTER + radius * Math.cos(rad), CENTER + radius * Math.sin(rad)];
}

function quadPath(fromAngle: number, toAngle: number, bend: number): string {
  const [x1, y1] = polar(fromAngle);
  const [x2, y2] = polar(toAngle);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const cx = mx - dy * bend;
  const cy = my + dx * bend;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

const NODE_BY_ID: Readonly<Record<string, ConstellationNode>> = Object.fromEntries(
  CONSTELLATION_NODES.map((node) => [node.id, node]),
);

const DEFAULT_CAPTION = 'Select or hover any module to trace how plugins share live context across one semantic space.';

/** Interactive ecosystem map in the Showcases hero. SVG coordinates share one 500x500 square with
 *  percentage-positioned HTML buttons so spokes and nodes stay aligned at every desktop width;
 *  narrow containers drop the controls cleanly below the hub. */
export function EcosystemConstellation(props: { onJump?: (targetId: string) => void }) {
  let root!: HTMLDivElement;
  const [focused, setFocused] = createSignal<string | undefined>();
  const [running, setRunning] = createSignal(false);

  onMount(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) setRunning(entry.isIntersecting);
    }, { threshold: 0.2 });
    observer.observe(root);
    onCleanup(() => observer.disconnect());
  });

  const activeNode = () => {
    const id = focused();
    return id ? NODE_BY_ID[id] : undefined;
  };

  const isLinkLit = (from: string, to: string) => {
    const id = focused();
    return Boolean(id && (from === id || to === id));
  };

  const onHover = (id?: string) => (event: PointerEvent) => {
    if (event.pointerType !== 'touch') setFocused(id);
  };

  const jump = (node: ConstellationNode, event: MouseEvent) => {
    if (event.detail > 0) {
      (event.currentTarget as HTMLButtonElement | null)?.blur();
      setFocused(undefined);
    } else {
      setFocused(node.id);
    }
    props.onJump?.(node.targetId);
  };

  return (
    <figure class="bs-constellation-wrap" aria-label="Connected plugins sharing one semantic space">
      <div
        ref={root}
        class="bs-constellation"
        classList={{ 'is-running': running() }}
        data-focus={focused()}
        onPointerLeave={onHover(undefined)}
      >
        <div class="bs-constellation__stage">
          <svg class="bs-constellation__svg" viewBox="0 0 500 500" aria-hidden="true">
            <defs>
              <radialGradient id="bs-constellation-glow">
                <stop offset="0%" />
                <stop offset="100%" />
              </radialGradient>
            </defs>
            <circle class="bs-constellation__field" cx={CENTER} cy={CENTER} r="130" fill="url(#bs-constellation-glow)" />
            <circle class="bs-constellation__orbit" cx={CENTER} cy={CENTER} r={RADIUS} />
            <circle class="bs-constellation__orbit-inner" cx={CENTER} cy={CENTER} r="102" />

            <For each={CONSTELLATION_NODES}>
              {(node) => {
                const [x, y] = polar(node.angle);
                return (
                  <line
                    class="bs-constellation__spoke"
                    classList={{ 'is-lit': focused() === node.id }}
                    x1={CENTER}
                    y1={CENTER}
                    x2={x.toFixed(1)}
                    y2={y.toFixed(1)}
                  />
                );
              }}
            </For>

            <For each={CONSTELLATION_LINKS}>
              {(link, index) => {
                const fromNode = NODE_BY_ID[link.from];
                const toNode = NODE_BY_ID[link.to];
                if (!fromNode || !toNode) return null;
                const d = quadPath(fromNode.angle, toNode.angle, link.bend);
                const lit = () => isLinkLit(link.from, link.to);
                return (
                  <>
                    <path class="bs-constellation__cross" classList={{ 'is-lit': lit() }} d={d} />
                    <path
                      class="bs-constellation__flow"
                      classList={{ 'is-lit': lit() }}
                      style={{ '--flow-delay': `${-index() * 0.45}s` }}
                      d={d}
                    />
                  </>
                );
              }}
            </For>
          </svg>

          <div class="bs-constellation__core" aria-hidden="true">
            <img src="/brand/branespace-symbol-gradient.svg" width="512" height="512" alt="" decoding="async" />
            <strong>Semantic Space</strong>
            <span>Kernel &amp; Agents</span>
          </div>

          <div class="bs-constellation__nodes" role="group" aria-label="Jump to a showcase">
            <For each={CONSTELLATION_NODES}>
              {(node) => {
                const [x, y] = polar(node.angle);
                const left = `${(x / 5).toFixed(2)}%`;
                const top = `${(y / 5).toFixed(2)}%`;
                const isFocused = () => focused() === node.id;
                const isNeighbor = () => {
                  const active = activeNode();
                  return Boolean(active && active.neighbors.includes(node.id));
                };
                return (
                  <button
                    type="button"
                    class={`bs-constellation__node is-${node.tone}`}
                    classList={{ 'is-focused': isFocused(), 'is-linked': isNeighbor() }}
                    style={{ '--nx': left, '--ny': top }}
                    aria-describedby="constellation-caption"
                    onPointerEnter={onHover(node.id)}
                    onPointerLeave={onHover(undefined)}
                    onFocus={() => setFocused(node.id)}
                    onBlur={() => setFocused(undefined)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        setFocused(undefined);
                        event.currentTarget.blur();
                      }
                    }}
                    onClick={(event) => jump(node, event)}
                  >
                    <Icon name={node.icon} />
                    <span>{node.label}</span>
                  </button>
                );
              }}
            </For>
          </div>
        </div>
      </div>
      <figcaption id="constellation-caption" class="bs-constellation__caption">
        <span class="bs-constellation__caption-live" aria-live="polite" aria-atomic="true">
          {activeNode() ? (
            <><strong>{activeNode()!.label}.</strong> {activeNode()!.summary}</>
          ) : (
            DEFAULT_CAPTION
          )}
        </span>
        <span class="bs-constellation__caption-sizer" aria-hidden="true">{DEFAULT_CAPTION}</span>
        <For each={CONSTELLATION_NODES}>
          {(node) => (
            <span class="bs-constellation__caption-sizer" aria-hidden="true">
              <strong>{node.label}.</strong> {node.summary}
            </span>
          )}
        </For>
      </figcaption>
    </figure>
  );
}
