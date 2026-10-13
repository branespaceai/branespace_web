import { BRANE, braneSurface, innerFadeWidth, projectBrane, type BraneSide, type ScreenPoint, type SurfaceSample } from './braneScene';
import { braneColors, type MarginFrame, type MarginRenderer } from './braneRenderer';

/** One sample grid per frame. Its rows and columns land on the shader's grid lines:
 *  32 divisions along the brane (every 2nd row), 12 across it (every 2nd column), majors every 4th. */
const ROWS = 64, COLUMNS = 24, ROW_STEP = 2, COLUMN_STEP = 2;

const smooth = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};
const rgb = (color: readonly number[]) => color.map(value => Math.round(value * 255)).join(',');

/** Canvas 2D fallback for devices without (fast) WebGL: the same brane, spikes and strings, projected on the CPU. */
export function createCanvasRenderer(canvas: HTMLCanvasElement, side: BraneSide): MarginRenderer | null {
  let found: CanvasRenderingContext2D | null = null;
  try { found = canvas.getContext('2d'); } catch { /* Canvas may be disabled. */ }
  if (!found) return null;
  const ctx = found;
  const colors = braneColors(side), base = rgb(colors.base), bright = rgb(colors.bright);
  const count = (ROWS + 1) * (COLUMNS + 1);
  const xs = new Float32Array(count), ys = new Float32Array(count), light = new Float32Array(count);
  const point: ScreenPoint = { x: 0, y: 0, depth: 0 };
  const surface: SurfaceSample = { height: 0, gy: 0, gz: 0 };
  let maskKey = '', innerMask: CanvasGradient | null = null, endMask: CanvasGradient | null = null;
  const at = (row: number, column: number) => row * (COLUMNS + 1) + column;

  /** Positions and a Fresnel-like brightness (bright where the sheet turns edge-on) for every grid sample. */
  function sampleGrid(frame: MarginFrame) {
    const { view, seconds, anchors } = frame;
    for (let row = 0; row <= ROWS; row++) for (let column = 0; column <= COLUMNS; column++) {
      const s = -1 + (2 * row) / ROWS, t = -1 + (2 * column) / COLUMNS;
      const y = s * BRANE.halfHeight, z = t * BRANE.halfWidth;
      braneSurface(y, z, seconds, anchors, surface);
      projectBrane(view, surface.height, y, z, point);
      const length = Math.hypot(1, surface.gy, surface.gz);
      const nx = 1 / length, ny = -surface.gy / length, nz = -surface.gz / length;
      const cx = nx * view.cos - nz * view.sin, cz = nx * view.sin + nz * view.cos;
      const px = surface.height * view.cos - z * view.sin, pz = surface.height * view.sin + z * view.cos;
      const vx = -px, vy = -y, vz = BRANE.distance - pz, v = Math.hypot(vx, vy, vz) || 1;
      const fresnel = (1 - Math.abs((cx * vx + ny * vy + cz * vz) / v)) ** 2;
      const near = 0.45 + 0.55 * smooth(-0.9, 0.7, point.depth);
      const edges = smooth(1, 0.8, Math.abs(s)) * smooth(1, 0.62, Math.abs(t));
      const i = at(row, column);
      xs[i] = point.x; ys[i] = point.y;
      light[i] = (0.2 + 0.7 * fresnel) * near * edges;
    }
  }

  /** Strokes one grid line with a gradient that follows its own brightness along its length. */
  function strokeLine(indices: readonly number[], color: string, alpha: number, lineWidth: number) {
    const first = indices[0] ?? 0, last = indices[indices.length - 1] ?? 0;
    const gradient = ctx.createLinearGradient(xs[first] ?? 0, ys[first] ?? 0, (xs[last] ?? 0) + 0.001, (ys[last] ?? 0) + 0.001);
    for (let stop = 0; stop <= 6; stop++) {
      const index = indices[Math.round((stop / 6) * (indices.length - 1))] ?? first;
      gradient.addColorStop(stop / 6, `rgba(${color},${Math.min(1, (light[index] ?? 0) * alpha)})`);
    }
    ctx.beginPath();
    indices.forEach((index, n) => {
      if (n) ctx.lineTo(xs[index] ?? 0, ys[index] ?? 0); else ctx.moveTo(xs[index] ?? 0, ys[index] ?? 0);
    });
    ctx.strokeStyle = gradient;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  return {
    kind: 'canvas',
    draw(frame: MarginFrame) {
      const { view, strength } = frame, { width, height } = view;
      ctx.setTransform(canvas.width / Math.max(1, width), 0, 0, canvas.height / Math.max(1, height), 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      sampleGrid(frame);

      // A faint body for the sheet: its projected outline, filled once.
      ctx.beginPath();
      for (let row = 0; row <= ROWS; row++) ctx.lineTo(xs[at(row, 0)] ?? 0, ys[at(row, 0)] ?? 0);
      for (let column = 0; column <= COLUMNS; column++) ctx.lineTo(xs[at(ROWS, column)] ?? 0, ys[at(ROWS, column)] ?? 0);
      for (let row = ROWS; row >= 0; row--) ctx.lineTo(xs[at(row, COLUMNS)] ?? 0, ys[at(row, COLUMNS)] ?? 0);
      for (let column = COLUMNS; column >= 0; column--) ctx.lineTo(xs[at(0, column)] ?? 0, ys[at(0, column)] ?? 0);
      ctx.fillStyle = `rgba(${base},${0.07 * strength})`;
      ctx.fill();

      for (let column = 0; column <= COLUMNS; column += COLUMN_STEP) {
        const major = column % (COLUMN_STEP * 4) === 0;
        const indices = Array.from({ length: ROWS + 1 }, (_, row) => at(row, column));
        strokeLine(indices, major ? bright : base, (major ? 0.95 : 0.75) * strength, major ? 0.9 : 0.6);
      }
      for (let row = 0; row <= ROWS; row += ROW_STEP) {
        const major = row % (ROW_STEP * 4) === 0;
        const indices = Array.from({ length: COLUMNS + 1 }, (_, column) => at(row, column));
        strokeLine(indices, major ? bright : base, (major ? 0.95 : 0.75) * strength, major ? 0.85 : 0.55);
      }

      // Strings: a faint wide pass for the glow, then a fine core, then the endpoint.
      for (const trace of frame.traces) {
        if (trace.count < 2) continue;
        const p = trace.points;
        for (const [lineWidth, color, alpha] of [[3.6, bright, 0.12], [1.1, bright, 0.75]] as const) {
          ctx.beginPath();
          for (let i = 0; i < trace.count; i++) {
            if (i) ctx.lineTo(p[i * 3] ?? 0, p[i * 3 + 1] ?? 0); else ctx.moveTo(p[0] ?? 0, p[1] ?? 0);
          }
          ctx.strokeStyle = `rgba(${color},${Math.min(1, alpha * trace.intensity * strength)})`;
          ctx.lineWidth = lineWidth;
          ctx.stroke();
        }
        const x = p[0] ?? 0, y = p[1] ?? 0, alpha = trace.intensity * strength * (p[2] ?? 0);
        ctx.fillStyle = `rgba(${bright},${0.18 * alpha})`;
        ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(245,247,255,${0.9 * alpha})`;
        ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill();
      }

      // The canvas is the hard boundary; these gradients only soften the inner edge and the ends.
      const key = `${width}:${height}:${canvas.width}:${canvas.height}`;
      if (key !== maskKey) {
        maskKey = key;
        const fade = innerFadeWidth(width);
        innerMask = ctx.createLinearGradient(0, 0, width, 0);
        innerMask.addColorStop(side === -1 ? 0 : 1, '#fff');
        innerMask.addColorStop(side === -1 ? Math.max(0, 1 - fade / width) : Math.min(1, fade / width), '#fff');
        innerMask.addColorStop(side === -1 ? 1 : 0, 'transparent');
        endMask = ctx.createLinearGradient(0, 0, 0, height);
        endMask.addColorStop(0, 'transparent'); endMask.addColorStop(0.1, '#fff');
        endMask.addColorStop(0.9, '#fff'); endMask.addColorStop(1, 'transparent');
      }
      ctx.globalCompositeOperation = 'destination-in';
      if (innerMask) { ctx.fillStyle = innerMask; ctx.fillRect(0, 0, width, height); }
      if (endMask) { ctx.fillStyle = endMask; ctx.fillRect(0, 0, width, height); }
      ctx.globalCompositeOperation = 'source-over';
    },
    destroy() { /* Nothing retained beyond the canvas itself. */ },
  };
}
