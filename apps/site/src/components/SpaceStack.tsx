import { For, createSignal } from 'solid-js';
import { SPACE_LABELS } from '../content/landing';
import { Icon, type IconName } from './Icon';
import { STACK, SLOTS, boxFaces, centre, footprint, labelPosition, paintOrder, project, viewBox } from '../lib/spaceStack';

const ICONS: Record<string, IconName> = {
  models: 'spark', agents: 'bolt', memory: 'memory', applications: 'cube',
  compute: 'chip', devices: 'device', conversations: 'chat', artifacts: 'file',
};

const point = ([x, y]: readonly [number, number]) => ({ x: x.toFixed(1), y: y.toFixed(1) });

/** Replaceable capabilities on top, the kernel's stable contracts in the middle, your persistent space at the
 *  foundation. Selecting a capability lifts it out of its socket; the foundation never moves.
 *  The SVG is decorative: the buttons carry the content, and the caption describes the selection. */
export function SpaceStack() {
  const [selected, setSelected] = createSignal('models');
  const active = () => SPACE_LABELS.find((label) => label.id === selected());
  const box = viewBox();
  const base = boxFaces(STACK.base), kernel = boxFaces(STACK.kernel);
  const capabilities = paintOrder();
  const persistents = SPACE_LABELS.filter((label) => label.layer === 'persistent').map((label) => label.id);
  const lifted = (id: string) => selected() === id && SLOTS[id]?.layer === 'capability';
  const grid = Array.from({ length: 9 }, (_, i) => i + 1);
  const wireTop = project(5, 5, STACK.tileZ)[1], wireBottom = project(5, 5, 0)[1];

  return <figure class="space-figure" aria-label="Replaceable capabilities connect through stable kernel contracts to your persistent space">
    <div class="space-stage">
      <div class="space-art-frame" style={{ 'aspect-ratio': `${box.width} / ${box.height}` }}>
        <svg class="space-art" viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} aria-hidden="true">
          <defs>
            <radialGradient id="space-base-top" gradientUnits="userSpaceOnUse" cx="0" cy={project(7, 7, 0)[1]} r={STACK.unit * 9}>
              <stop offset="0" stop-color="#3a2f78" />
              <stop offset="0.55" stop-color="#181a3a" />
              <stop offset="1" stop-color="#0d1023" />
            </radialGradient>
            <linearGradient id="space-tile-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#26324f" />
              <stop offset="1" stop-color="#151e33" />
            </linearGradient>
            <linearGradient id="space-tile-active" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#3b3280" />
              <stop offset="1" stop-color="#1d1d44" />
            </linearGradient>
            <linearGradient id="space-persistent-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#43378a" />
              <stop offset="1" stop-color="#241f52" />
            </linearGradient>
            <linearGradient id="space-wire" gradientUnits="userSpaceOnUse" x1="0" y1={wireTop - STACK.unit * 4} x2="0" y2={wireBottom + STACK.unit * 4}>
              <stop offset="0" stop-color="#8dcde3" stop-opacity="0.85" />
              <stop offset="1" stop-color="#b6a7fb" stop-opacity="0.55" />
            </linearGradient>
            <filter id="space-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7" /></filter>
          </defs>

          <g class="space-base">
            <polygon class="face-left" points={base.left} />
            <polygon class="face-right" points={base.right} />
            <polygon class="face-top" points={base.top} />
            <g class="space-grid">
              <For each={grid}>{(i) => <>
                <line x1={point(project(i, 0, 0)).x} y1={point(project(i, 0, 0)).y} x2={point(project(i, 10, 0)).x} y2={point(project(i, 10, 0)).y} />
                <line x1={point(project(0, i, 0)).x} y1={point(project(0, i, 0)).y} x2={point(project(10, i, 0)).x} y2={point(project(10, i, 0)).y} />
              </>}</For>
            </g>
          </g>

          <For each={persistents}>{(id) => {
            const slot = SLOTS[id];
            if (!slot) return null;
            const faces = boxFaces(slot.box);
            return <g class="space-persistent" classList={{ 'is-selected': selected() === id }} onClick={() => setSelected(id)}>
              <polygon class="space-halo" points={faces.top} />
              <polygon class="face-left" points={faces.left} />
              <polygon class="face-right" points={faces.right} />
              <polygon class="face-top" points={faces.top} />
            </g>;
          }}</For>

          <For each={capabilities}>{(id) => {
            const slot = SLOTS[id];
            if (!slot) return null;
            const [cx, cy] = centre(slot.box);
            const low = point(project(cx, cy, STACK.kernel.z0)), floor = point(project(cx, cy, 0));
            return <g class="space-wire-low">
              <line x1={low.x} y1={low.y} x2={floor.x} y2={floor.y} />
              <circle class="space-port is-floor" cx={floor.x} cy={floor.y} r="3" />
            </g>;
          }}</For>

          <g class="space-kernel">
            <polygon class="face-left" points={kernel.left} />
            <polygon class="face-right" points={kernel.right} />
            <polygon class="face-top" points={kernel.top} />
          </g>

          <For each={capabilities}>{(id) => {
            const slot = SLOTS[id];
            if (!slot) return null;
            const [cx, cy] = centre(slot.box);
            const socket = point(project(cx, cy, STACK.tileZ)), port = point(project(cx, cy, STACK.kernel.z1));
            return <g class="space-wire-high">
              <line x1={socket.x} y1={socket.y} x2={port.x} y2={port.y} />
              <circle class="space-port" cx={port.x} cy={port.y} r="3" />
            </g>;
          }}</For>

          <For each={capabilities}>{(id) => {
            const slot = SLOTS[id];
            if (!slot) return null;
            const faces = boxFaces(slot.box), socket = footprint(slot.box, STACK.tileZ);
            return <>
              <g class="space-socket" classList={{ 'is-open': lifted(id) }}>
                <polygon class="space-socket-glow" points={socket} />
                <polygon class="space-socket-edge" points={socket} />
              </g>
              <g class="space-tile" classList={{ 'is-lifted': lifted(id) }} style={{ transform: lifted(id) ? `translateY(${-STACK.lift * STACK.unit}px)` : 'none' }} onClick={() => setSelected(id)}>
                <polygon class="face-left" points={faces.left} />
                <polygon class="face-right" points={faces.right} />
                <polygon class="face-top" points={faces.top} />
              </g>
            </>;
          }}</For>
        </svg>
      </div>
      <div class="space-controls" role="group" aria-label="Explore your space">
        <For each={SPACE_LABELS}>{(label) => {
          const at = () => labelPosition(label.id, lifted(label.id), box);
          return <button
            type="button"
            class={`space-label is-${label.layer}`}
            classList={{ 'is-selected': selected() === label.id }}
            style={{ '--x': `${at().x}%`, '--y': `${at().y}%` }}
            aria-pressed={selected() === label.id}
            aria-controls="space-description"
            onClick={() => setSelected(label.id)}
          ><Icon name={ICONS[label.id] ?? 'cube'} />{label.name}</button>;
        }}</For>
      </div>
    </div>
    <ul class="space-legend" aria-label="Layers">
      <li><i class="is-capability" aria-hidden="true" />Replaceable capabilities</li>
      <li><i class="is-kernel" aria-hidden="true" />Stable kernel contracts</li>
      <li><i class="is-persistent" aria-hidden="true" />Your persistent space</li>
    </ul>
    <figcaption id="space-description" aria-live="polite" aria-atomic="true">
      <strong>{active()?.name}.</strong> {active()?.description}
    </figcaption>
  </figure>;
}
