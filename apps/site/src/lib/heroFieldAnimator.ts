import {
  HERO_FIELD, WELL_COUNT, displace, driftingWells, fieldBacking, fieldGrid,
  type FieldGrid, type FieldPoint, type Well,
} from './heroField';

export interface HeroFieldMotion { paused: boolean; reduced: boolean; }
export interface HeroFieldOptions {
  /** The hero section: its box is the canvas, and the pointer is followed only inside it. */
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  motion: HeroFieldMotion;
  /** False where the page offers no pause control; the field then stays off entirely. */
  enabled: boolean;
}
export interface HeroFieldAnimator {
  setMotion: (motion: HeroFieldMotion) => void;
  setEnabled: (enabled: boolean) => void;
  destroy: () => void;
}

/** Lines brighten in five steps as the sheet steepens into a well. */
const ALPHA = [0.085, 0.14, 0.205, 0.28, 0.37] as const;
const VIOLET = '178, 164, 255', CYAN = '135, 217, 245';

/** Draws the membrane grid behind the hero. One canvas, no timer, no page-wide listener; it stops while the hero
 *  is off screen, the tab is hidden, or motion is paused, and then keeps the last frame. */
export function createHeroField(options: HeroFieldOptions): HeroFieldAnimator | null {
  const { host, canvas } = options;
  let found: CanvasRenderingContext2D | null = null;
  try { found = canvas.getContext('2d'); } catch { /* Canvas may be disabled. */ }
  if (!found) return null;
  const ctx = found;

  let motion = { ...options.motion }, enabled = options.enabled, disposed = false, onScreen = true;
  let width = 0, height = 0, scale = 1, seconds = 0, drawingFrame = 0, layoutFrame = 0, lastDraw: number | null = null;
  let grid: FieldGrid = fieldGrid(1, 1);
  let xs = new Float32Array(0), ys = new Float32Array(0), lift = new Float32Array(0);
  let stroke: CanvasGradient | null = null;
  const wells: Well[] = Array.from({ length: WELL_COUNT + 1 }, () => ({ x: 0, y: 0, pull: 0, radius: 1 }));
  const point: FieldPoint = { x: 0, y: 0, lift: 0 };
  // The pointer's well fades in and out, so the sheet never snaps.
  const pointer = { x: 0, y: 0, target: 0, level: 0 };

  const canAnimate = () => !disposed && enabled && width > 0 && onScreen && !document.hidden && !motion.paused && !motion.reduced;
  function stop() {
    if (drawingFrame) cancelAnimationFrame(drawingFrame);
    drawingFrame = 0; lastDraw = null;
  }

  function paint() {
    if (disposed || !enabled || width <= 0 || height <= 0) return;
    driftingWells(seconds, width, height, wells);
    const mouse = wells[WELL_COUNT];
    if (mouse) { mouse.x = pointer.x; mouse.y = pointer.y; mouse.pull = HERO_FIELD.pointer.pull * pointer.level; mouse.radius = HERO_FIELD.pointer.radius; }

    const { columns, rows, step, originX, originY } = grid;
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      displace(originX + column * step, originY + row * step, seconds, wells, wells.length, point);
      const index = row * columns + column;
      xs[index] = point.x; ys[index] = point.y; lift[index] = point.lift;
    }

    // One path per brightness step: every grid line is cut into samples, and each piece joins the step it earns.
    const paths = ALPHA.map(() => new Path2D());
    const piece = (a: number, b: number) => {
      const level = Math.min(ALPHA.length - 1, Math.floor(((lift[a] ?? 0) + (lift[b] ?? 0)) * 0.5 * ALPHA.length));
      const path = paths[level];
      if (!path) return;
      path.moveTo(xs[a] ?? 0, ys[a] ?? 0); path.lineTo(xs[b] ?? 0, ys[b] ?? 0);
    };
    const every = HERO_FIELD.samplesPerCell;
    for (let row = 0; row < rows; row += every) for (let column = 0; column < columns - 1; column++) piece(row * columns + column, row * columns + column + 1);
    for (let column = 0; column < columns; column += every) for (let row = 0; row < rows - 1; row++) piece(row * columns + column, (row + 1) * columns + column);

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1;
    ctx.strokeStyle = stroke ?? `rgb(${VIOLET})`;
    paths.forEach((path, level) => { ctx.globalAlpha = ALPHA[level] ?? 0; ctx.stroke(path); });

    // The string ends themselves: a point of light at the centre of each drifting well.
    for (let index = 0; index < WELL_COUNT; index++) {
      const well = wells[index];
      if (!well) continue;
      displace(well.x, well.y, seconds, wells, wells.length, point);
      const tint = point.x < width / 2 ? VIOLET : CYAN;
      const halo = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, 38);
      halo.addColorStop(0, `rgba(${tint}, 0.2)`); halo.addColorStop(1, `rgba(${tint}, 0)`);
      ctx.globalAlpha = 1; ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(point.x, point.y, 38, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(${tint}, 0.85)`;
      ctx.beginPath(); ctx.arc(point.x, point.y, 1.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    canvas.classList.add('is-ready');
  }

  function frame(now: number) {
    drawingFrame = 0;
    if (!canAnimate()) { lastDraw = null; return; }
    if (lastDraw === null) lastDraw = now;
    const elapsed = now - lastDraw;
    if (elapsed >= 1000 / HERO_FIELD.framesPerSecond) {
      const delta = Math.min(elapsed, 100) / 1000;
      seconds += delta; lastDraw = now;
      pointer.level += (pointer.target - pointer.level) * (1 - Math.exp(-delta / HERO_FIELD.pointer.easeSeconds));
      paint();
    }
    drawingFrame = requestAnimationFrame(frame);
  }
  function reconcile() {
    if (!canAnimate()) { stop(); return; }
    if (!drawingFrame) { lastDraw = null; drawingFrame = requestAnimationFrame(frame); }
  }

  function measure() {
    layoutFrame = 0;
    if (disposed) return;
    canvas.hidden = !enabled;
    if (!enabled) { stop(); if (canvas.width !== 1) canvas.width = 1; if (canvas.height !== 1) canvas.height = 1; width = height = 0; return; }
    width = host.clientWidth; height = host.clientHeight;
    const backing = fieldBacking(width, height, window.devicePixelRatio || 1);
    scale = backing.scale;
    if (canvas.width !== backing.width) canvas.width = backing.width;
    if (canvas.height !== backing.height) canvas.height = backing.height;
    grid = fieldGrid(width, height);
    const count = grid.columns * grid.rows;
    if (xs.length !== count) { xs = new Float32Array(count); ys = new Float32Array(count); lift = new Float32Array(count); }
    // The logo's run, violet to cyan, across the whole sheet.
    stroke = ctx.createLinearGradient(0, 0, width, 0);
    stroke.addColorStop(0, `rgb(${VIOLET})`); stroke.addColorStop(1, `rgb(${CYAN})`);
    paint();
    reconcile();
  }
  function scheduleMeasure() {
    if (!disposed && !layoutFrame) layoutFrame = requestAnimationFrame(measure);
  }

  const move = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || motion.paused || motion.reduced) return;
    const bounds = host.getBoundingClientRect();
    pointer.x = event.clientX - bounds.left; pointer.y = event.clientY - bounds.top; pointer.target = 1;
  };
  const leave = () => { pointer.target = 0; };
  const visibilityChanged = () => { if (document.hidden) stop(); else reconcile(); };

  host.addEventListener('pointermove', move, { passive: true });
  host.addEventListener('pointerleave', leave);
  document.addEventListener('visibilitychange', visibilityChanged);
  const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(scheduleMeasure);
  resize?.observe(host);
  const seen = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver((entries) => {
    for (const entry of entries) onScreen = entry.isIntersecting;
    reconcile();
  });
  seen?.observe(host);
  measure();

  return {
    setMotion(next) {
      if (disposed) return;
      motion = { ...next };
      if (motion.paused || motion.reduced) { pointer.target = 0; pointer.level = 0; paint(); }
      reconcile();
    },
    setEnabled(next) {
      if (disposed || next === enabled) return;
      enabled = next;
      measure();
    },
    destroy() {
      if (disposed) return;
      disposed = true; stop();
      if (layoutFrame) cancelAnimationFrame(layoutFrame);
      layoutFrame = 0;
      resize?.disconnect(); seen?.disconnect();
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerleave', leave);
      document.removeEventListener('visibilitychange', visibilityChanged);
      canvas.hidden = true; canvas.width = canvas.height = 1;
    },
  };
}
