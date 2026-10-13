import type { Anchor, BraneSide, BraneView, StringTrace } from './braneScene';

/** Everything one gutter needs for a frame. Both renderers draw the same scene from the same numbers. */
export interface MarginFrame {
  view: BraneView;
  seconds: number;
  anchors: readonly Anchor[];
  traces: readonly StringTrace[];
  strength: number;
}

export interface MarginRenderer {
  readonly kind: 'webgl' | 'canvas';
  draw(frame: MarginFrame): void;
  destroy(): void;
}

export interface RendererEvents { lost: () => void; restored: () => void; }

/** Brand colors as 0–1 RGB: violet on the left brane, cyan on the right. */
export const BRANE_COLORS = {
  left: { base: [0.43, 0.35, 0.83], bright: [0.81, 0.76, 1] },
  right: { base: [0.23, 0.53, 0.63], bright: [0.67, 0.91, 0.95] },
} as const;

export const braneColors = (side: BraneSide) => side === -1 ? BRANE_COLORS.left : BRANE_COLORS.right;

/** The same soft fade the shaders apply at the top and bottom of each canvas, for CPU-side alphas. */
export function verticalFade(y: number, height: number, band = 0.08): number {
  const t = Math.min(y, height - y) / Math.max(1, height * band);
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}
