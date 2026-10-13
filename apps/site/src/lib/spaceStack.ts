/** Geometry for the "persistent space" illustration: a dimetric (2:1) stack. Replaceable capability tiles sit on
 *  top, the kernel's stable contracts in the middle, and your persistent space at the foundation.
 *  World units: x and y on the floor, z up. Labels are HTML, placed at the projected centres computed here. */

export type Point = readonly [number, number];
export interface Box { x0: number; y0: number; x1: number; y1: number; z0: number; z1: number; }
export interface Faces { top: string; left: string; right: string; }
export type SpaceLayer = 'capability' | 'persistent';
export interface Slot { layer: SpaceLayer; box: Box; }

export const STACK = {
  unit: 32,
  base: { x0: 0, y0: 0, x1: 10, y1: 10, z0: -0.6, z1: 0 },
  kernel: { x0: 0.6, y0: 0.6, x1: 9.4, y1: 9.4, z0: 2.3, z1: 2.5 },
  tileZ: 4.6,
  tileHeight: 0.7,
  /** How far a selected capability rises out of its socket. */
  lift: 0.8,
  margin: 1.2,
} as const;

/** World → SVG user units. */
export function project(x: number, y: number, z: number): Point {
  return [(x - y) * STACK.unit, ((x + y) / 2 - z) * STACK.unit];
}

const path = (points: readonly Point[]) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** The three faces of a box that face the viewer: its top, the front-left (y = y1) and front-right (x = x1) sides. */
export function boxFaces(b: Box): Faces {
  return {
    top: path([project(b.x0, b.y0, b.z1), project(b.x1, b.y0, b.z1), project(b.x1, b.y1, b.z1), project(b.x0, b.y1, b.z1)]),
    left: path([project(b.x0, b.y1, b.z1), project(b.x1, b.y1, b.z1), project(b.x1, b.y1, b.z0), project(b.x0, b.y1, b.z0)]),
    right: path([project(b.x1, b.y0, b.z1), project(b.x1, b.y1, b.z1), project(b.x1, b.y1, b.z0), project(b.x1, b.y0, b.z0)]),
  };
}

/** The outline of a box's footprint at height z: the socket a capability plugs into. */
export function footprint(b: Box, z: number): string {
  return path([project(b.x0, b.y0, z), project(b.x1, b.y0, z), project(b.x1, b.y1, z), project(b.x0, b.y1, z)]);
}

const capability = (x: number, y: number): Slot => ({
  layer: 'capability',
  box: { x0: x, y0: y, x1: x + 2.7, y1: y + 4, z0: STACK.tileZ, z1: STACK.tileZ + STACK.tileHeight },
});
const persistent = (x0: number, y0: number, x1: number, y1: number): Slot => ({
  layer: 'persistent',
  box: { x0, y0, x1, y1, z0: 0, z1: 0.16 },
});

/** Where each participant lives. Capabilities form a 3 × 2 grid; the two persistent items rest on the
 *  front of the foundation, where the kernel and tiles do not hide them. */
export const SLOTS: Readonly<Record<string, Slot>> = {
  devices: capability(0.45, 0.7),
  memory: capability(3.65, 0.7),
  compute: capability(6.85, 0.7),
  applications: capability(0.45, 5.3),
  agents: capability(3.65, 5.3),
  models: capability(6.85, 5.3),
  conversations: persistent(1.2, 7.6, 5.2, 9.4),
  artifacts: persistent(7.6, 1.2, 9.4, 5.2),
};

export const centre = (b: Box): [number, number] => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];

/** Capability tiles back to front, so nearer tiles are painted over farther ones. */
export function paintOrder(): string[] {
  return Object.entries(SLOTS)
    .filter(([, slot]) => slot.layer === 'capability')
    .sort(([, a], [, b]) => (a.box.x0 + a.box.y0) - (b.box.x0 + b.box.y0))
    .map(([id]) => id);
}

export interface ViewBox { x: number; y: number; width: number; height: number; }

/** The SVG viewBox: every corner of every box, including a lifted tile, plus a margin. */
export function viewBox(): ViewBox {
  const boxes = [STACK.base, STACK.kernel, ...Object.values(SLOTS).map(slot => slot.box)];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const b of boxes) for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) for (const z of [b.z0, b.z1 + STACK.lift]) {
    const [px, py] = project(x, y, z);
    minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
  }
  const m = STACK.margin * STACK.unit;
  return { x: minX - m, y: minY - m, width: maxX - minX + 2 * m, height: maxY - minY + 2 * m };
}

/** Where a participant's label sits, as percentages of the illustration: the centre of its top face,
 *  raised by `lift` when a capability is selected. */
export function labelPosition(id: string, lifted: boolean, box: ViewBox = viewBox()): { x: number; y: number } {
  const slot = SLOTS[id];
  if (!slot) return { x: 50, y: 50 };
  const [cx, cy] = centre(slot.box);
  const [px, py] = project(cx, cy, slot.box.z1 + (lifted && slot.layer === 'capability' ? STACK.lift : 0));
  return { x: ((px - box.x) / box.width) * 100, y: ((py - box.y) / box.height) * 100 };
}
