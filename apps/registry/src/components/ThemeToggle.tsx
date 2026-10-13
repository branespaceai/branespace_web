import { For } from 'solid-js';
import { setThemePreference, themePreference } from '../lib/theme';
import type { ThemePreference } from '../lib/theme';
import { RegistryIcon } from './RegistryIcon';
import type { RegistryIconName } from './RegistryIcon';

const OPTIONS: readonly { value: ThemePreference; label: string; icon: RegistryIconName }[] = [
  { value: 'system', label: 'System', icon: 'monitor' },
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
];

/** Light, dark or system color theme as a radio group; arrow keys move the selection. */
export function ThemeToggle(props: { class?: string }) {
  let group!: HTMLDivElement;

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1
        : 0;
    if (!step) return;
    event.preventDefault();
    const current = OPTIONS.findIndex((option) => option.value === themePreference());
    const next = (current + step + OPTIONS.length) % OPTIONS.length;
    setThemePreference(OPTIONS[next]!.value);
    group.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };

  return (
    <div
      ref={group}
      class={props.class ? `theme-toggle ${props.class}` : 'theme-toggle'}
      role="radiogroup"
      aria-label="Color theme"
      onKeyDown={onKeyDown}
    >
      <For each={OPTIONS}>{(option) => (
        <button
          type="button"
          role="radio"
          aria-checked={themePreference() === option.value}
          aria-label={option.label}
          title={option.label}
          tabindex={themePreference() === option.value ? 0 : -1}
          onClick={() => setThemePreference(option.value)}
        >
          <RegistryIcon name={option.icon} />
        </button>
      )}</For>
    </div>
  );
}
