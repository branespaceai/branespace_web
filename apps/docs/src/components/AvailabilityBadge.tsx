import { For } from 'solid-js';
import { AVAILABILITY } from '../content/docs';
import type { Availability } from '../content/docs';

interface GlyphShape {
  d: string;
  class: 'glyph-fill' | 'glyph-ring' | 'glyph-ring glyph-dashed' | 'glyph-stroke' | 'glyph-knockout';
}

const RING = 'M14.25 8a6.25 6.25 0 1 1-12.5 0 6.25 6.25 0 0 1 12.5 0z';

/**
 * Shape carries the meaning and color only reinforces it: a solid check for implemented source,
 * a half-filled core for a partial prototype, a dashed ring for planned work and clock hands for superseded history.
 */
const GLYPHS: Record<Availability, readonly GlyphShape[]> = {
  source: [
    { d: 'M15 8a7 7 0 1 1-14 0 7 7 0 0 1 14 0z', class: 'glyph-fill' },
    { d: 'M5.1 8.2 7.1 10.2 10.9 6', class: 'glyph-knockout' },
  ],
  prototype: [
    { d: RING, class: 'glyph-ring' },
    { d: 'M8 3.75a4.25 4.25 0 0 1 0 8.5z', class: 'glyph-fill' },
  ],
  planned: [{ d: RING, class: 'glyph-ring glyph-dashed' }],
  'qualified-preview': [
    { d: RING, class: 'glyph-ring' },
    { d: 'M8 5.1v3.1l2 1.3', class: 'glyph-stroke' },
  ],
};

export function AvailabilityGlyph(props: { availability: Availability }) {
  return (
    <svg class={`availability-glyph availability-glyph-${props.availability}`} viewBox="0 0 16 16" aria-hidden="true">
      <For each={GLYPHS[props.availability]}>{(shape) => <path d={shape.d} class={shape.class} />}</For>
    </svg>
  );
}

interface AvailabilityBadgeProps {
  availability: Availability;
  compact?: boolean;
  /** Shows only the glyph; the label stays available to assistive technology and as a tooltip. */
  glyphOnly?: boolean;
}

export function AvailabilityBadge(props: AvailabilityBadgeProps) {
  const entry = () => AVAILABILITY[props.availability];
  const label = () => (props.compact ? entry().label.replace('Available in ', '') : entry().label);

  return (
    <span class="availability" classList={{ 'is-glyph-only': props.glyphOnly }} title={entry().description}>
      <AvailabilityGlyph availability={props.availability} />
      <span class="sr-only">Availability: </span>
      <span class={props.glyphOnly ? 'sr-only' : 'availability-label'}>{label()}</span>
    </span>
  );
}
