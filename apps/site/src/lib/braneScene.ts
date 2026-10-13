import { clamp } from './marginGeometry';

/** Two membranes (D2-branes) face each other across the page, and open strings stretch between them behind
 *  the content. Decorative, but the shapes follow the physics: every string ends on a brane, each endpoint pulls
 *  its brane into a BIon spike (logarithmic for a two-dimensional worldvolume), and strings vibrate in standing
 *  waves that vanish at both ends. Pure math, shared by both renderers; the WebGL shader repeats braneHeight. */

export type BraneSide = -1 | 1;

export const BRANE = {
  halfHeight: 1.5,
  halfWidth: 0.62,
  /** The edges curve toward the bulk, like the membranes in the logo. */
  bowY: 0.3,
  bowZ: 0.1,
  /** BIon spike: X(r) = q·ln(R/r), softened inside spikeCore and windowed to zero slope at spikeRadius. */
  spikeRadius: 0.38,
  spikeCore: 0.032,
  spikeCharge: 0.068,
  strings: 9,
  anchorY: 0.95,
  anchorZ: 0.36,
  /** The bundle slowly twists: one revolution per period, with the far ends rotated by twistOffset. */
  twistPeriod: 150,
  twistOffset: 1.15,
  yaw: 0.56,
  distance: 6,
} as const;

/** Small worldvolume fluctuations: three travelling waves. */
export const RIPPLES: readonly { ky: number; kz: number; omega: number; amplitude: number; phase: number }[] = [
  { ky: 3.1, kz: 1.2, omega: 0.62, amplitude: 0.014, phase: 0 },
  { ky: -1.7, kz: 4.3, omega: 0.83, amplitude: 0.01, phase: 1.3 },
  { ky: 5.2, kz: -2.6, omega: 1.05, amplitude: 0.006, phase: 2.4 },
];

/** Open-string modes sin(nπσ): zero at both endpoints, frequency growing with n. Amplitudes in px at 1000px height.
 *  Only the ends of each string are visible, so the higher harmonics carry the visible motion. */
export const STRING_MODES: readonly { n: number; omega: number; amplitude: number }[] = [
  { n: 2, omega: 0.55, amplitude: 14 },
  { n: 7, omega: 1.6, amplitude: 4.5 },
  { n: 11, omega: 2.3, amplitude: 2.6 },
  { n: 16, omega: 3.1, amplitude: 1.4 },
];

/** A plucked string rings in a higher mode and decays back to its resting vibration. */
export const PLUCK = { n: 14, omega: 7.2, amplitude: 12, impulse: 1, maximum: 1.6, decaySeconds: 1.6 } as const;

export interface Anchor { y: number; z: number; charge: number; }
export interface BraneView {
  width: number;
  height: number;
  side: BraneSide;
  focal: number;
  centerX: number;
  centerY: number;
  cos: number;
  sin: number;
}
export interface ScreenPoint { x: number; y: number; depth: number; }
/** A string endpoint in the page frame: viewport x, canvas y, and the unit direction into the bulk. */
export interface StringEnd { x: number; y: number; dx: number; dy: number; depth: number; }
export interface CurveSample { x: number; y: number; tx: number; ty: number; }
/** One visible half of a string, in canvas pixels: x, y and alpha per point. The first point is the endpoint. */
export interface StringTrace { points: Float32Array; count: number; intensity: number; }

export const TRACE_POINTS = 72;

/** How far before the inner canvas edge strings and membrane fade out, in CSS pixels. */
export const innerFadeWidth = (canvasWidth: number) => clamp(canvasWidth * 0.5, 12, 120);

/** A stable pseudo-random value in [0, 1) for a string and a salt. No global randomness. */
export function hash(index: number, salt: number): number {
  const s = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function stringAngle(index: number, seconds: number, side: BraneSide): number {
  const base = (index / BRANE.strings) * Math.PI * 2 + 0.35 * Math.sin(index * 2.7);
  return base + seconds * (Math.PI * 2) / BRANE.twistPeriod + (side === 1 ? BRANE.twistOffset : 0);
}

/** Where each string ends on one brane at this moment. Reuses `out` to avoid per-frame allocation. */
export function braneAnchors(seconds: number, side: BraneSide, out: Anchor[] = []): Anchor[] {
  for (let index = 0; index < BRANE.strings; index++) {
    const angle = stringAngle(index, seconds, side);
    const anchor = out[index] ?? (out[index] = { y: 0, z: 0, charge: 0 });
    anchor.y = BRANE.anchorY * Math.cos(angle);
    anchor.z = BRANE.anchorZ * Math.sin(angle);
    anchor.charge = BRANE.spikeCharge * (0.82 + 0.18 * Math.sin(seconds * 0.7 + index * 1.9));
  }
  out.length = BRANE.strings;
  return out;
}

/** The spike profile for a squared distance q on the brane, before multiplying by the endpoint's charge. */
export function bionProfile(q: number): number {
  const radius2 = BRANE.spikeRadius * BRANE.spikeRadius;
  if (!(q < radius2)) return 0;
  const window = 1 - q / radius2;
  return (Math.log(BRANE.spikeRadius) - 0.5 * Math.log(q + BRANE.spikeCore * BRANE.spikeCore)) * window * window;
}

export interface SurfaceSample { height: number; gy: number; gz: number; }

/** Displacement of the brane toward the bulk at brane coordinates (y, z), with its analytic gradient.
 *  The WebGL vertex shader repeats this term for term. */
export function braneSurface(y: number, z: number, seconds: number, anchors: readonly Anchor[], out: SurfaceSample): SurfaceSample {
  const ny = y / BRANE.halfHeight, nz = z / BRANE.halfWidth;
  let height = BRANE.bowY * ny * ny + BRANE.bowZ * nz * nz;
  let gy = (2 * BRANE.bowY * ny) / BRANE.halfHeight, gz = (2 * BRANE.bowZ * nz) / BRANE.halfWidth;
  for (const wave of RIPPLES) {
    const phase = wave.ky * y + wave.kz * z - wave.omega * seconds + wave.phase;
    height += wave.amplitude * Math.sin(phase);
    gy += wave.amplitude * Math.cos(phase) * wave.ky;
    gz += wave.amplitude * Math.cos(phase) * wave.kz;
  }
  const radius2 = BRANE.spikeRadius * BRANE.spikeRadius, core2 = BRANE.spikeCore * BRANE.spikeCore;
  for (const anchor of anchors) {
    const dy = y - anchor.y, dz = z - anchor.z, q = dy * dy + dz * dz;
    if (!(q < radius2)) continue;
    const fall = 1 - q / radius2;
    const profile = Math.log(BRANE.spikeRadius) - 0.5 * Math.log(q + core2);
    height += anchor.charge * profile * fall * fall;
    const slope = anchor.charge * ((-0.5 / (q + core2)) * fall * fall - (2 * profile * fall) / radius2);
    gy += slope * 2 * dy;
    gz += slope * 2 * dz;
  }
  out.height = height; out.gy = gy; out.gz = gz;
  return out;
}

const surfaceScratch: SurfaceSample = { height: 0, gy: 0, gz: 0 };

/** Displacement only. */
export function braneHeight(y: number, z: number, seconds: number, anchors: readonly Anchor[]): number {
  return braneSurface(y, z, seconds, anchors, surfaceScratch).height;
}

/** Frames one brane in its gutter: the spike tips sit a fixed run before the inner edge, so strings always show. */
export function braneView(width: number, height: number, side: BraneSide): BraneView {
  const halfSpan = clamp(height * 0.4, 220, 520);
  const focal = (halfSpan * BRANE.distance) / BRANE.halfHeight;
  const run = clamp(width * 0.45, 18, 140);
  const tipOffset = (focal * 0.26) / BRANE.distance;
  return {
    width, height, side, focal,
    centerX: width - run - tipOffset,
    centerY: height / 2,
    cos: Math.cos(BRANE.yaw),
    sin: Math.sin(BRANE.yaw),
  };
}

/** Brane-local point (x toward the bulk, y along the page, z into depth) → canvas pixels, mirrored on the right. */
export function projectBrane(view: BraneView, x: number, y: number, z: number, out: ScreenPoint = { x: 0, y: 0, depth: 0 }): ScreenPoint {
  const cx = x * view.cos - z * view.sin;
  const cz = x * view.sin + z * view.cos;
  const w = BRANE.distance - cz;
  const sx = view.centerX + (view.focal * cx) / w;
  out.x = view.side === -1 ? sx : view.width - sx;
  out.y = view.centerY - (view.focal * y) / w;
  out.depth = cz;
  return out;
}

const tip: ScreenPoint = { x: 0, y: 0, depth: 0 };
const ahead: ScreenPoint = { x: 0, y: 0, depth: 0 };

/** The spike tip where a string leaves its brane, in the page frame (offsetX places the canvas in the viewport). */
export function stringEnd(view: BraneView, anchor: Anchor, seconds: number, anchors: readonly Anchor[], offsetX: number, out: StringEnd): StringEnd {
  const height = braneHeight(anchor.y, anchor.z, seconds, anchors);
  projectBrane(view, height, anchor.y, anchor.z, tip);
  projectBrane(view, height + 0.12, anchor.y, anchor.z, ahead);
  const dx = ahead.x - tip.x, dy = ahead.y - tip.y, length = Math.hypot(dx, dy) || 1;
  out.x = tip.x + offsetX; out.y = tip.y;
  out.dx = dx / length; out.dy = dy / length;
  out.depth = tip.depth;
  return out;
}

/** A string runs from the left end to a waist behind the content and on to the right end: two joined cubics.
 *  sigma ∈ [0, 1] is the position along the whole string, 0 on the left brane and 1 on the right. */
export function stringCurve(left: StringEnd, right: StringEnd, waistX: number, waistY: number, sigma: number, out: CurveSample): CurveSample {
  const first = sigma <= 0.5;
  const u = first ? sigma * 2 : sigma * 2 - 1;
  const end = first ? left : right;
  const reach = Math.abs(waistX - end.x);
  const lead = 0.12 * reach, level = 0.45 * reach;
  const p0x = first ? left.x : waistX, p0y = first ? left.y : waistY;
  const p1x = first ? left.x + left.dx * lead : waistX + level, p1y = first ? left.y + left.dy * lead : waistY;
  const p2x = first ? waistX - level : right.x + right.dx * lead, p2y = first ? waistY : right.y + right.dy * lead;
  const p3x = first ? waistX : right.x, p3y = first ? waistY : right.y;
  const a = 1 - u;
  out.x = a * a * a * p0x + 3 * a * a * u * p1x + 3 * a * u * u * p2x + u * u * u * p3x;
  out.y = a * a * a * p0y + 3 * a * a * u * p1y + 3 * a * u * u * p2y + u * u * u * p3y;
  out.tx = 3 * a * a * (p1x - p0x) + 6 * a * u * (p2x - p1x) + 3 * u * u * (p3x - p2x);
  out.ty = 3 * a * a * (p1y - p0y) + 6 * a * u * (p2y - p1y) + 3 * u * u * (p3y - p2y);
  return out;
}

/** Transverse displacement of string `index` at sigma, in pixels. Every term vanishes at both endpoints. */
/** Each string's fixed phase per mode, computed once rather than per sample. */
const MODE_PHASES = Array.from({ length: BRANE.strings }, (_, index) => STRING_MODES.map((_, m) => hash(index, m) * Math.PI * 2));

export function stringOffset(index: number, sigma: number, seconds: number, pluck: number, scale: number): number {
  const phases = MODE_PHASES[index];
  let offset = 0;
  STRING_MODES.forEach((mode, m) => {
    offset += mode.amplitude * Math.sin(mode.n * Math.PI * sigma) * Math.cos(mode.omega * seconds + (phases?.[m] ?? hash(index, m) * Math.PI * 2));
  });
  offset += pluck * PLUCK.amplitude * Math.sin(PLUCK.n * Math.PI * sigma) * Math.cos(PLUCK.omega * seconds + index);
  return offset * scale;
}

export function createTrace(): StringTrace {
  return { points: new Float32Array(TRACE_POINTS * 3), count: 0, intensity: 0 };
}

const sample: CurveSample = { x: 0, y: 0, tx: 0, ty: 0 };

/** Samples the half of string `index` that belongs to one canvas, from its endpoint until it leaves the canvas.
 *  Alpha fades toward the inner edge so the string seems to continue behind the content. */
export function traceString(
  trace: StringTrace, side: BraneSide, index: number, left: StringEnd, right: StringEnd,
  waistX: number, waistY: number, canvasLeft: number, canvasWidth: number, height: number,
  seconds: number, pluck: number,
): StringTrace {
  const end = side === -1 ? left : right;
  const reach = Math.max(1, Math.abs(waistX - end.x));
  const step = Math.min(0.02, 2.5 / reach);
  const fade = innerFadeWidth(canvasWidth);
  const scale = height / 1000;
  let count = 0;
  for (let i = 0; i < TRACE_POINTS; i++) {
    const sigma = side === -1 ? i * step : 1 - i * step;
    if (sigma < 0 || sigma > 1) break;
    stringCurve(left, right, waistX, waistY, sigma, sample);
    const length = Math.hypot(sample.tx, sample.ty) || 1;
    const offset = stringOffset(index, sigma, seconds, pluck, scale);
    const x = sample.x - (sample.ty / length) * offset - canvasLeft;
    const y = sample.y + (sample.tx / length) * offset;
    const inner = side === -1 ? canvasWidth - x : x;
    const at = count * 3;
    trace.points[at] = x; trace.points[at + 1] = y;
    // Brightest at the brane, thinning toward the content, then fading out before the inner edge.
    trace.points[at + 2] = clamp(inner / fade, 0, 1) * (0.55 + 0.45 * Math.exp(-i / 14));
    count++;
    if (inner < -2) break;
  }
  trace.count = count;
  trace.intensity = (0.32 + 0.48 * clamp((end.depth + 0.6) / 1.2, 0, 1)) * (1 + 0.6 * clamp(pluck, 0, 1));
  return trace;
}

/** True when the pointer's path since the last frame crossed (or touched) a visible string. */
export function pointerCrosses(trace: StringTrace, x0: number, y0: number, x1: number, y1: number, reach = 3): boolean {
  const p = trace.points;
  for (let i = 1; i < trace.count; i++) {
    const ax = p[(i - 1) * 3] ?? 0, ay = p[(i - 1) * 3 + 1] ?? 0, bx = p[i * 3] ?? 0, by = p[i * 3 + 1] ?? 0;
    if (segmentsCross(x0, y0, x1, y1, ax, ay, bx, by) || segmentDistance(x1, y1, ax, ay, bx, by) <= reach) return true;
  }
  return false;
}

function segmentsCross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax, vy = by - ay, length2 = vx * vx + vy * vy;
  const t = length2 ? clamp(((px - ax) * vx + (py - ay) * vy) / length2, 0, 1) : 0;
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
}
