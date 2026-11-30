/** The hero's background: one membrane seen face-on, drawn as a fine grid. Where an open string ends on it, the
 *  sheet is pulled toward that point, the face-on view of the spike the margin scene shows from the side, and a
 *  passing pointer dips it the same way. Decorative. Pure math with no imports, shared by the renderer and tests. */

export const HERO_FIELD = {
  /** Distance between grid lines at rest, in px. */
  cell: 46,
  /** Lines are sampled twice per cell so they bend smoothly into a well. */
  samplesPerCell: 2,
  framesPerSecond: 30,
  maximumPixelRatio: 1.5,
  /** Backing-store budget for the whole hero. */
  pixels: 1_400_000,
  /** The sheet moves at most this fraction of the way to a well's centre, so it can never fold over itself. */
  maximumPull: 0.85,
  /** Small travelling waves across the whole sheet, in px. */
  ripple: 2.6,
  pointer: { pull: 0.55, radius: 170, easeSeconds: 0.35 },
} as const;

export interface Well { x: number; y: number; pull: number; radius: number; }
export interface FieldPoint { x: number; y: number; /** 0 on flat sheet, 1 at the centre of a full well. */ lift: number; }

/** Where each string end wanders: a slow closed path, as a fraction of the hero's size. Periods are minutes, and
 *  no two share a rhythm, so the picture does not visibly repeat. */
const PATHS: readonly { cx: number; cy: number; ax: number; ay: number; wx: number; wy: number; phase: number; pull: number; radius: number }[] = [
  { cx: 0.20, cy: 0.32, ax: 0.13, ay: 0.16, wx: 0.110, wy: 0.083, phase: 0.0, pull: 0.56, radius: 240 },
  { cx: 0.52, cy: 0.74, ax: 0.20, ay: 0.12, wx: 0.071, wy: 0.127, phase: 1.9, pull: 0.50, radius: 200 },
  { cx: 0.80, cy: 0.26, ax: 0.14, ay: 0.14, wx: 0.094, wy: 0.061, phase: 3.7, pull: 0.54, radius: 250 },
  { cx: 0.42, cy: 0.16, ax: 0.22, ay: 0.08, wx: 0.053, wy: 0.139, phase: 5.2, pull: 0.44, radius: 180 },
];
export const WELL_COUNT = PATHS.length;

/** The string ends at a moment in time. Reuses `out`, which must hold WELL_COUNT entries. */
export function driftingWells(seconds: number, width: number, height: number, out: Well[]): Well[] {
  PATHS.forEach((path, index) => {
    const well = out[index];
    if (!well) return;
    well.x = width * (path.cx + path.ax * Math.sin(path.wx * seconds + path.phase));
    well.y = height * (path.cy + path.ay * Math.sin(path.wy * seconds + path.phase * 1.7));
    // Each well breathes a little, so the sheet is never frozen even where nothing travels.
    well.pull = path.pull * (0.82 + 0.18 * Math.sin(0.21 * seconds + path.phase * 2.3));
    well.radius = path.radius;
  });
  return out;
}

/** Where a point of the resting sheet appears once the wells pull on it. */
export function displace(x: number, y: number, seconds: number, wells: readonly Well[], count: number, out: FieldPoint): FieldPoint {
  let dx = 0, dy = 0, total = 0;
  for (let index = 0; index < count; index++) {
    const well = wells[index];
    if (!well || well.pull <= 0) continue;
    const rx = well.x - x, ry = well.y - y;
    const weight = well.pull * Math.exp(-(rx * rx + ry * ry) / (well.radius * well.radius));
    dx += rx * weight; dy += ry * weight; total += weight;
  }
  // Overlapping wells share the limit instead of adding past it.
  const scale = total > HERO_FIELD.maximumPull ? HERO_FIELD.maximumPull / total : 1;
  out.x = x + dx * scale + HERO_FIELD.ripple * 0.6 * Math.sin(0.013 * y - 0.37 * seconds);
  out.y = y + dy * scale + HERO_FIELD.ripple * Math.sin(0.011 * x + 0.004 * y + 0.5 * seconds);
  out.lift = Math.min(1, total / 0.5);
  return out;
}

export interface FieldGrid { columns: number; rows: number; step: number; originX: number; originY: number; }

/** Sample points covering the hero with one cell to spare on every side, centred so the pattern is symmetric. */
export function fieldGrid(width: number, height: number): FieldGrid {
  const { cell, samplesPerCell } = HERO_FIELD;
  const cellsX = Math.ceil(width / cell) + 2, cellsY = Math.ceil(height / cell) + 2;
  return {
    columns: cellsX * samplesPerCell + 1,
    rows: cellsY * samplesPerCell + 1,
    step: cell / samplesPerCell,
    originX: (width - cellsX * cell) / 2,
    originY: (height - cellsY * cell) / 2,
  };
}

/** A canvas this size keeps thin lines crisp without paying for every device pixel of a large hero. */
export function fieldBacking(width: number, height: number, devicePixelRatio: number): { width: number; height: number; scale: number } {
  const ratio = Number.isFinite(devicePixelRatio) ? Math.min(Math.max(devicePixelRatio, 1), HERO_FIELD.maximumPixelRatio) : 1;
  const scale = Math.min(ratio, Math.sqrt(HERO_FIELD.pixels / Math.max(1, width * height)));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)), scale };
}
