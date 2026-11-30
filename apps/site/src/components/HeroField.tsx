import { createEffect, onCleanup, onMount } from 'solid-js';
import { createHeroField, type HeroFieldAnimator } from '../lib/heroFieldAnimator';
import { useMotionPreference } from './MotionPreference';

/** The membrane grid behind the hero. It follows the page's one motion preference, and it only exists where
 *  that preference has a control on screen, so it can always be paused. */
export function HeroField(props: { host: () => HTMLElement }) {
  const preference = useMotionPreference();
  let canvas!: HTMLCanvasElement;
  let field: HeroFieldAnimator | null = null;
  onMount(() => {
    field = createHeroField({
      host: props.host(), canvas,
      motion: { paused: preference.paused(), reduced: preference.reduced() },
      enabled: preference.available(),
    });
  });
  createEffect(() => {
    const motion = { paused: preference.paused(), reduced: preference.reduced() };
    field?.setMotion(motion);
  });
  createEffect(() => {
    const enabled = preference.available();
    field?.setEnabled(enabled);
  });
  onCleanup(() => { field?.destroy(); });
  return <canvas ref={canvas} class="hero-field" width="1" height="1" hidden aria-hidden="true" />;
}
