import { backingSize, marginLayout, marginReveal, MARGIN_FIELD, type MarginLayout, type MarginReveal } from './marginGeometry';
import {
  BRANE, PLUCK, braneAnchors, braneView, createTrace, pointerCrosses, stringAngle, stringEnd, traceString,
  type Anchor, type BraneSide, type BraneView, type StringEnd, type StringTrace,
} from './braneScene';
import type { MarginRenderer, RendererEvents } from './braneRenderer';
import { createWebGLRenderer } from './braneWebGL';
import { createCanvasRenderer } from './braneCanvas';

export interface MarginMotion { paused: boolean; reduced: boolean; }
export interface MarginAnimatorOptions {
  page: HTMLElement;
  content: HTMLElement;
  left: HTMLCanvasElement;
  right: HTMLCanvasElement;
  header?: HTMLElement | null;
  /** A full-width section at the top of the page. The scene stays out of it and fades in underneath. */
  revealBelow?: HTMLElement | null;
  motion: MarginMotion;
  onAvailabilityChange: (available: boolean) => void;
}
export interface MarginAnimator { setMotion: (motion: MarginMotion) => void; destroy: () => void; }

interface Pointer { x: number; y: number; previousX: number; previousY: number; active: boolean; moved: boolean; }
/** Everything that belongs to one gutter: its canvas, renderer, brane anchors and its halves of the strings. */
interface Gutter {
  side: BraneSide;
  canvas: HTMLCanvasElement;
  renderer: MarginRenderer;
  anchors: Anchor[];
  ends: StringEnd[];
  traces: StringTrace[];
  pointer: Pointer;
  view: BraneView;
  offset: number;
  width: number;
  move: (event: PointerEvent) => void;
  leave: () => void;
}

/** WebGL first; Canvas 2D when WebGL is missing or would be slow; null when neither context is available. */
function createRenderer(canvas: HTMLCanvasElement, side: BraneSide, events: RendererEvents): MarginRenderer | null {
  return createWebGLRenderer(canvas, side, events) ?? createCanvasRenderer(canvas, side);
}

/** Bounded scene lifetime. No timer, full-page pointer listener, or canvas behind content. */
export function createMarginAnimator(options: MarginAnimatorOptions): MarginAnimator {
  const { page, content, left, right, header, revealBelow, onAvailabilityChange } = options;
  let suspended = false, painted = false;
  const events: RendererEvents = {
    lost() { suspended = true; stop(); measure(); },
    restored() { suspended = false; painted = false; measure(); },
  };
  const leftRenderer = createRenderer(left, -1, events);
  const rightRenderer = leftRenderer && createRenderer(right, 1, events);
  if (!leftRenderer || !rightRenderer) {
    leftRenderer?.destroy();
    left.hidden = right.hidden = true; onAvailabilityChange(false);
    return { setMotion() {}, destroy() {} };
  }

  let motion = { ...options.motion }, disposed = false, drawingFrame = 0, layoutFrame = 0;
  let lastDraw: number | null = null, seconds = 0, reportedAvailability: boolean | undefined;
  let viewportWidth = 0, waistX = 0;
  let layout: MarginLayout = { top: 0, height: 0, left: 0, right: 0, strength: 0, available: false };
  let reveal: MarginReveal = { cut: 0, fade: 0, shown: 0 };
  const plucks = new Float64Array(BRANE.strings);

  function gutter(side: BraneSide, canvas: HTMLCanvasElement, renderer: MarginRenderer): Gutter {
    const pointer: Pointer = { x: 0, y: 0, previousX: 0, previousY: 0, active: false, moved: false };
    canvas.dataset.renderer = renderer.kind;
    return {
      side, canvas, renderer, pointer, offset: 0, width: 0,
      anchors: [],
      ends: Array.from({ length: BRANE.strings }, () => ({ x: 0, y: 0, dx: 1, dy: 0, depth: 0 })),
      traces: Array.from({ length: BRANE.strings }, createTrace),
      view: braneView(1, 1, side),
      move(event: PointerEvent) {
        if (!canAnimate() || event.pointerType !== 'mouse' || event.buttons !== 0) return;
        const rect = canvas.getBoundingClientRect(), x = event.clientX - rect.left, y = event.clientY - rect.top;
        // Store the input only. Crossing tests run at the same capped rate as drawing.
        if (!pointer.active) { pointer.previousX = x; pointer.previousY = y; }
        pointer.x = x; pointer.y = y; pointer.active = true; pointer.moved = true;
      },
      leave() { pointer.active = false; },
    };
  }
  const leftGutter = gutter(-1, left, leftRenderer), rightGutter = gutter(1, right, rightRenderer);
  const gutters = [leftGutter, rightGutter];
  const framesPerSecond = gutters.some(g => g.renderer.kind === 'canvas') ? MARGIN_FIELD.fallbackFramesPerSecond : MARGIN_FIELD.framesPerSecond;

  function visible() {
    return !suspended && layout.available && layout.height >= MARGIN_FIELD.minimumHeight && reveal.shown >= MARGIN_FIELD.minimumReveal && !document.hidden;
  }
  function canAnimate() { return !disposed && visible() && !motion.paused && !motion.reduced; }
  function stop() {
    if (drawingFrame) cancelAnimationFrame(drawingFrame);
    drawingFrame = 0; lastDraw = null;
  }
  /** Strings crossed by the mouse since the last frame ring in a higher mode; nothing else reacts to the pointer. */
  function pluck(delta: number) {
    const decay = Math.exp(-delta / PLUCK.decaySeconds);
    for (let k = 0; k < plucks.length; k++) plucks[k] = (plucks[k] ?? 0) * decay;
    for (const { pointer, traces } of gutters) {
      if (pointer.active && pointer.moved) {
        traces.forEach((trace, k) => {
          if (pointerCrosses(trace, pointer.previousX, pointer.previousY, pointer.x, pointer.y)) {
            plucks[k] = Math.min(PLUCK.maximum, (plucks[k] ?? 0) + PLUCK.impulse);
          }
        });
      }
      pointer.previousX = pointer.x; pointer.previousY = pointer.y; pointer.moved = false;
    }
  }
  function paint(delta = 0) {
    if (disposed || !visible()) return;
    leftGutter.width = layout.left; leftGutter.offset = 0;
    rightGutter.width = layout.right; rightGutter.offset = viewportWidth - layout.right;
    for (const g of gutters) {
      g.view = braneView(g.width, layout.height, g.side);
      braneAnchors(seconds, g.side, g.anchors);
      g.anchors.forEach((anchor, k) => {
        const end = g.ends[k];
        if (end) stringEnd(g.view, anchor, seconds, g.anchors, g.offset, end);
      });
    }
    // Static repaints (resize, pause, reduced motion) never advance or excite the strings.
    if (delta > 0) pluck(delta);
    for (const g of gutters) {
      g.traces.forEach((trace, k) => {
        const leftEnd = leftGutter.ends[k], rightEnd = rightGutter.ends[k];
        if (!leftEnd || !rightEnd) return;
        // The waist has a little thickness, so the bundle reads as a twisted rope behind the content.
        const waistY = layout.height * (0.5 + 0.035 * Math.cos(stringAngle(k, seconds, -1) + BRANE.twistOffset / 2));
        traceString(trace, g.side, k, leftEnd, rightEnd, waistX, waistY, g.offset, g.width, layout.height, seconds, plucks[k] ?? 0);
      });
      g.renderer.draw({ view: g.view, seconds, anchors: g.anchors, traces: g.traces, strength: layout.strength });
    }
    painted = true;
  }
  function frame(now: number) {
    drawingFrame = 0;
    if (!canAnimate()) { lastDraw = null; return; }
    if (lastDraw === null) lastDraw = now;
    const elapsed = now - lastDraw;
    if (elapsed >= 1000 / framesPerSecond) {
      const delta = Math.min(elapsed, 100) / 1000;
      seconds += delta; lastDraw = now; paint(delta);
    }
    drawingFrame = requestAnimationFrame(frame);
  }
  function reconcile() {
    if (!canAnimate()) { stop(); return; }
    if (!drawingFrame) { lastDraw = null; drawingFrame = requestAnimationFrame(frame); }
  }
  function clearPointers() { for (const { pointer } of gutters) { pointer.active = false; pointer.moved = false; } }
  function measure() {
    layoutFrame = 0;
    if (disposed) return;
    const old = layout;
    const bounds = content.getBoundingClientRect(), pageBounds = page.getBoundingClientRect();
    viewportWidth = document.documentElement.clientWidth;
    waistX = (bounds.left + bounds.right) / 2;
    layout = marginLayout({
      viewportWidth, viewportHeight: window.innerHeight,
      contentLeft: bounds.left, contentRight: bounds.right,
      headerBottom: header?.getBoundingClientRect().bottom || 0, pageTop: pageBounds.top, pageBottom: pageBounds.bottom,
    });
    const available = !suspended && layout.available && layout.height >= MARGIN_FIELD.minimumHeight;
    const oldReveal = reveal;
    reveal = revealBelow
      ? marginReveal(layout.top, layout.height, revealBelow.getBoundingClientRect().bottom)
      : { cut: 0, fade: 0, shown: layout.height };
    const revealed = reveal.shown >= MARGIN_FIELD.minimumReveal;
    const sizeChanged = old.left !== layout.left || old.right !== layout.right || old.height !== layout.height;
    if (sizeChanged || old.top !== layout.top || !available || reveal.cut > 0) clearPointers();
    let backingChanged = false;
    for (const { canvas, side } of gutters) {
      canvas.hidden = !available;
      if (!available) {
        if (canvas.width !== 1) canvas.width = 1;
        if (canvas.height !== 1) canvas.height = 1;
        continue;
      }
      const width = side === -1 ? layout.left : layout.right;
      canvas.style.top = `${layout.top}px`; canvas.style.width = `${width}px`; canvas.style.height = `${layout.height}px`;
      const backing = backingSize(width, layout.height, window.devicePixelRatio || 1);
      if (canvas.width !== backing.width) { canvas.width = backing.width; backingChanged = true; }
      if (canvas.height !== backing.height) { canvas.height = backing.height; backingChanged = true; }
      if (oldReveal.cut !== reveal.cut || oldReveal.fade !== reveal.fade || oldReveal.shown !== reveal.shown || sizeChanged) {
        // While the top section is on screen the canvas is only partly shown and never takes the pointer,
        // so nothing in that section is covered or blocked.
        const mask = reveal.cut > 0 ? `linear-gradient(to bottom, transparent ${reveal.cut}px, #000 ${reveal.cut + reveal.fade}px)` : '';
        canvas.style.setProperty('-webkit-mask-image', mask); canvas.style.maskImage = mask;
        canvas.style.pointerEvents = reveal.cut > 0 ? 'none' : '';
        canvas.style.visibility = revealed ? '' : 'hidden';
      }
    }
    if (sizeChanged || backingChanged || !available) painted = false;
    // The pause control follows whether the margins exist on this page, not whether they are showing right now.
    const offered = available || (!suspended && layout.available && Boolean(revealBelow));
    if (reportedAvailability !== offered) { reportedAvailability = offered; onAvailabilityChange(offered); }
    if (!painted) paint();
    reconcile();
  }
  function scheduleMeasure() {
    if (!disposed && !document.hidden && !layoutFrame) layoutFrame = requestAnimationFrame(measure);
  }
  function visibilityChanged() {
    if (document.hidden) {
      clearPointers(); stop();
      if (layoutFrame) cancelAnimationFrame(layoutFrame);
      layoutFrame = 0;
    } else { measure(); reconcile(); }
  }
  for (const { canvas, move, leave } of gutters) {
    canvas.addEventListener('pointermove', move, { passive: true });
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('pointercancel', leave);
  }
  const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(scheduleMeasure);
  resize?.observe(page); resize?.observe(content); if (header) resize?.observe(header); if (revealBelow) resize?.observe(revealBelow);
  window.addEventListener('resize', scheduleMeasure, { passive: true });
  window.addEventListener('scroll', scheduleMeasure, { passive: true });
  window.addEventListener('blur', clearPointers);
  document.addEventListener('visibilitychange', visibilityChanged);
  measure();

  return {
    setMotion(next) {
      if (disposed) return;
      motion = { ...next };
      if (motion.paused || motion.reduced) clearPointers();
      // Freeze exactly what is on screen, including any ringing string. No hover override.
      reconcile();
    },
    destroy() {
      if (disposed) return;
      disposed = true; stop();
      if (layoutFrame) cancelAnimationFrame(layoutFrame);
      layoutFrame = 0; resize?.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('blur', clearPointers);
      document.removeEventListener('visibilitychange', visibilityChanged);
      for (const { canvas, move, leave, renderer } of gutters) {
        canvas.removeEventListener('pointermove', move);
        canvas.removeEventListener('pointerleave', leave);
        canvas.removeEventListener('pointercancel', leave);
        renderer.destroy();
        canvas.hidden = true; canvas.width = canvas.height = 1;
      }
      onAvailabilityChange(false);
    },
  };
}
