import { createSignal } from 'solid-js';

export type ThemePreference = 'system' | 'light' | 'dark';
type ResolvedTheme = 'light' | 'dark';

// Keep in sync with public/assets/theme-init.js, which applies the theme before the first paint.
const STORAGE_KEY = 'branespace-id-theme';
const BROWSER_THEME_COLORS: Record<ResolvedTheme, string> = { dark: '#060a11', light: '#ffffff' };

const lightQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-color-scheme: light)')
  : undefined;

function storedPreference(): ThemePreference {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

const [preference, setPreference] = createSignal<ThemePreference>(storedPreference());
export const themePreference = preference;

function resolve(value: ThemePreference): ResolvedTheme {
  if (value !== 'system') return value;
  return lightQuery?.matches ? 'light' : 'dark';
}

function apply(value: ThemePreference): void {
  const root = document.documentElement;
  const theme = resolve(value);
  if (root.dataset.theme === theme) return;
  // Swap every color at once instead of letting each element's color transition fade separately.
  root.classList.add('theme-switching');
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BROWSER_THEME_COLORS[theme]);
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => root.classList.remove('theme-switching')));
}

export function setThemePreference(value: ThemePreference): void {
  setPreference(value);
  try {
    if (value === 'system') window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Storage can be unavailable (private windows, blocked site data); the choice still applies to this page.
  }
  apply(value);
}

let initialized = false;

/** Idempotent: safe to call from a component that may mount more than once. */
export function initTheme(): void {
  if (initialized) return;
  initialized = true;
  apply(preference());
  lightQuery?.addEventListener('change', () => {
    if (preference() === 'system') apply('system');
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    const value = storedPreference();
    setPreference(value);
    apply(value);
  });
}
