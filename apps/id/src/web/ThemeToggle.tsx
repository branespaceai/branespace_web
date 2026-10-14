import { For } from 'solid-js';
import { setThemePreference, themePreference } from './theme';
import type { ThemePreference } from './theme';

const OPTIONS: readonly { value: ThemePreference; label: string; path: string }[] = [
  {
    value: 'system',
    label: 'System',
    path: 'M4.5 4.5h15A1.5 1.5 0 0 1 21 6v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15V6a1.5 1.5 0 0 1 1.5-1.5zM8.5 20h7M12 16.5V20',
  },
  {
    value: 'light',
    label: 'Light',
    path: 'M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0zM12 3v1.75M12 19.25V21M5.64 5.64l1.24 1.24M17.12 17.12l1.24 1.24M3 12h1.75M19.25 12H21M5.64 18.36l1.24-1.24M17.12 6.88l1.24-1.24',
  },
  { value: 'dark', label: 'Dark', path: 'M20 14.2A8.25 8.25 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2z' },
];

/** Light, dark or system color theme as a radio group; arrow keys move the selection. */
export function ThemeToggle() {
  let group!: HTMLDivElement;

  const onKeyDown = (event: KeyboardEvent) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const current = OPTIONS.findIndex((option) => option.value === themePreference());
    const next = (current + step + OPTIONS.length) % OPTIONS.length;
    setThemePreference(OPTIONS[next]!.value);
    group.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };

  return (
    <div ref={group} class="theme-toggle" role="radiogroup" aria-label="Color theme" onKeyDown={onKeyDown}>
      <For each={OPTIONS}>
        {(option) => (
          <button
            type="button"
            role="radio"
            aria-checked={themePreference() === option.value}
            aria-label={option.label}
            title={option.label}
            tabindex={themePreference() === option.value ? 0 : -1}
            onClick={() => setThemePreference(option.value)}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d={option.path} />
            </svg>
          </button>
        )}
      </For>
    </div>
  );
}
