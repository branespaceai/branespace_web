/** Layout limits for the two margin canvases. The scene itself lives in braneScene.ts. */
export const MARGIN_FIELD = {
  contentGap: 18,
  minimumViewport: 1080,
  minimumGutter: 24,
  maximumGutter: 260,
  minimumHeight: 160,
  framesPerSecond: 24,
  /** The Canvas 2D fallback serves older devices; the motion is slow enough for fewer frames. */
  fallbackFramesPerSecond: 15,
  maximumPixelRatio: 1.5,
  pixelsPerCanvas: 500_000,
  /** How softly the scene fades in under a section it must stay out of. */
  revealFade: 150,
  /** Below this much visible canvas there is nothing worth drawing. */
  minimumReveal: 24,
} as const;

export interface MarginMeasurements {
  viewportWidth: number;
  viewportHeight: number;
  contentLeft: number;
  contentRight: number;
  headerBottom: number;
  pageTop: number;
  pageBottom: number;
}
export interface MarginLayout {
  top: number;
  height: number;
  left: number;
  right: number;
  strength: number;
  available: boolean;
}
export const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value));

/** The canvases end BEFORE the content column; a fade is not the containment boundary. */
export function marginLayout(m: MarginMeasurements): MarginLayout {
  const empty: MarginLayout = { top: 0, height: 0, left: 0, right: 0, strength: 0, available: false };
  if (!Object.values(m).every(Number.isFinite) || m.contentRight <= m.contentLeft) return empty;
  const top = Math.ceil(clamp(Math.max(m.headerBottom, m.pageTop), 0, m.viewportHeight));
  const bottom = Math.floor(Math.min(m.viewportHeight, m.pageBottom));
  const height = Math.max(0, bottom - top);
  const left = Math.floor(clamp(m.contentLeft - MARGIN_FIELD.contentGap, 0, MARGIN_FIELD.maximumGutter));
  const right = Math.floor(clamp(m.viewportWidth - m.contentRight - MARGIN_FIELD.contentGap, 0, MARGIN_FIELD.maximumGutter));
  const narrowest = Math.min(left, right);
  const available = m.viewportWidth >= MARGIN_FIELD.minimumViewport && narrowest >= MARGIN_FIELD.minimumGutter;
  const t = clamp((narrowest - MARGIN_FIELD.minimumGutter) / 96, 0, 1);
  const strength = available ? 0.42 + 0.58 * t * t * (3 - 2 * t) : 0;
  return { top, height, left, right, strength, available };
}

export function backingSize(width: number, height: number, devicePixelRatio: number) {
  const pixelRatio = Math.min(
    clamp(Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1, 1, MARGIN_FIELD.maximumPixelRatio),
    Math.sqrt(MARGIN_FIELD.pixelsPerCanvas / Math.max(1, width * height)),
  );
  return { width: Math.max(1, Math.floor(width * pixelRatio)), height: Math.max(1, Math.floor(height * pixelRatio)) };
}

export interface MarginReveal {
  /** Pixels of the canvas, from its top, still covered by the section above. */
  cut: number;
  /** Length of the fade below the cut. */
  fade: number;
  /** Pixels of the canvas that show. */
  shown: number;
}

/** The page may open with a full-width section the scene must stay out of. The canvases keep their size, so the
 *  scene never rescales while scrolling; this says how much of them that section still covers. */
export function marginReveal(canvasTop: number, canvasHeight: number, coverBottom: number): MarginReveal {
  if (![canvasTop, canvasHeight, coverBottom].every(Number.isFinite) || canvasHeight <= 0) return { cut: 0, fade: 0, shown: 0 };
  const cut = Math.round(clamp(coverBottom - canvasTop, 0, canvasHeight));
  const shown = canvasHeight - cut;
  return { cut, fade: Math.min(cut, shown, MARGIN_FIELD.revealFade), shown };
}
