import { createEffect, onCleanup, onMount } from 'solid-js';
import { createMarginAnimator, type MarginAnimator } from '../lib/marginAnimator';
import { useMotionPreference } from './MotionPreference';
import './AmbientMargins.css';

/** The page's existing content column is the exclusion zone, not a new layout. */
export function AmbientMargins(props: { page: () => HTMLElement; content: () => HTMLElement; revealBelow?: () => HTMLElement }) {
  const preference = useMotionPreference();
  let left!: HTMLCanvasElement;
  let right!: HTMLCanvasElement;
  let animator: MarginAnimator | undefined;
  onMount(() => {
    animator = createMarginAnimator({
      page: props.page(), content: props.content(), left, right,
      header: document.querySelector<HTMLElement>('.site-header'),
      revealBelow: props.revealBelow?.(),
      motion: { paused: preference.paused(), reduced: preference.reduced() },
      onAvailabilityChange: preference.setAvailable,
    });
  });
  createEffect(() => {
    const motion = { paused: preference.paused(), reduced: preference.reduced() };
    animator?.setMotion(motion);
  });
  onCleanup(() => { animator?.destroy(); });
  return <>
    <canvas ref={left} class="ambient-margin ambient-margin-left" width="1" height="1" hidden aria-hidden="true" />
    <canvas ref={right} class="ambient-margin ambient-margin-right" width="1" height="1" hidden aria-hidden="true" />
  </>;
}
