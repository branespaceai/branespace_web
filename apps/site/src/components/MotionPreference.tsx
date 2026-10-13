import { Show, createContext, createEffect, createSignal, onCleanup, onMount, useContext, type Accessor, type JSX } from 'solid-js';
import { Icon } from './Icon';

export interface MotionPreference {
  paused: Accessor<boolean>;
  reduced: Accessor<boolean>;
  toggle: () => void;
  available: Accessor<boolean>;
  setAvailable: (available: boolean) => void;
}
const MotionContext = createContext<MotionPreference>();

export function useMotionPreference() {
  const preference = useContext(MotionContext);
  if (!preference) throw new Error('useMotionPreference must be used inside MotionProvider.');
  return preference;
}

/** One shared preference for the header and footer; no animation library or tracking. */
export function MotionProvider(props: { children?: JSX.Element }) {
  const [available, setAvailable] = createSignal(false);
  const [manualPause, setManualPause] = createSignal(false);
  const [reduced, setReduced] = createSignal(false);
  const paused = () => manualPause() || reduced();

  onMount(() => {
    try { setManualPause(localStorage.getItem('branespace-site-motion') === 'paused'); } catch { /* Storage is optional. */ }
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    const visibility = () => { document.documentElement.dataset.pageHidden = String(document.hidden); };
    update();
    visibility();
    query.addEventListener('change', update);
    document.addEventListener('visibilitychange', visibility);
    onCleanup(() => {
      query.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', visibility);
    });
  });
  createEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.dataset.motion = paused() ? 'paused' : 'auto';
  });
  const toggle = () => {
    if (reduced()) return;
    const next = !manualPause();
    setManualPause(next);
    try { localStorage.setItem('branespace-site-motion', next ? 'paused' : 'auto'); } catch { /* A blocked store must not disable the control. */ }
  };
  return <MotionContext.Provider value={{ paused, reduced, toggle, available, setAvailable }}>{props.children}</MotionContext.Provider>;
}

export function MotionControl(props: { compact?: boolean }) {
  const preference = useMotionPreference();
  const label = () => preference.reduced() ? 'Reduced motion is enabled in your system settings' : preference.paused() ? 'Resume margin animation' : 'Pause margin animation';
  return <Show when={preference.available()}><button
    type="button"
    class={props.compact ? 'icon-button motion-toggle' : 'motion-control'}
    aria-label={label()}
    title={label()}
    aria-pressed={preference.paused()}
    disabled={preference.reduced()}
    onClick={preference.toggle}
  >
    <Icon name={preference.paused() ? 'play' : 'pause'} />
    <span class={props.compact ? 'sr-only' : undefined}>{preference.reduced() ? 'Reduced motion' : preference.paused() ? 'Resume margin animation' : 'Pause margin animation'}</span>
  </button></Show>;
}
