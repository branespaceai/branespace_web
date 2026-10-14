import { For } from 'solid-js';

// Path data only: JSX created at module scope would be a single DOM node shared by every instance.
const PATHS = {
  'arrow-left': ['M19 12H5m6-6-6 6 6 6'],
  'arrow-right': ['M5 12h14m-6-6 6 6-6 6'],
  'arrow-up-right': ['M7 17 17 7M8.5 7H17v8.5'],
  check: ['m5 12.5 4.5 4.5L19 7.5'],
  'chevron-down': ['m6 9 6 6 6-6'],
  'chevron-right': ['m9.5 6 6 6-6 6'],
  close: ['M6 6l12 12M18 6 6 18'],
  copy: [
    'M11 8.5h6.5a2.5 2.5 0 0 1 2.5 2.5v6.5a2.5 2.5 0 0 1-2.5 2.5H11a2.5 2.5 0 0 1-2.5-2.5V11A2.5 2.5 0 0 1 11 8.5z',
    'M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5',
  ],
  'corner-down-left': ['M19 5v6.5a2.5 2.5 0 0 1-2.5 2.5H5m4.5-4.5L5 14l4.5 4.5'],
  file: ['M13.5 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z', 'M13.5 3.5V9H19'],
  hash: ['M9.5 4 8 20m8-16-1.5 16M4.5 9h15m-16 6h15'],
  home: ['M4.5 10.5 12 4.5l7.5 6V19a1.5 1.5 0 0 1-1.5 1.5h-3.5V15h-5v5.5H6A1.5 1.5 0 0 1 4.5 19z'],
  info: ['M20.75 12a8.75 8.75 0 1 1-17.5 0 8.75 8.75 0 0 1 17.5 0z', 'M12 11v5.5M12 7.75v.01'],
  list: ['M9.5 6.5H20m-10.5 5.5H20m-10.5 5.5H20M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01'],
  menu: ['M4 7h16M4 12h16M4 17h16'],
  monitor: ['M4.5 4.5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15V6a1.5 1.5 0 0 1 1.5-1.5z', 'M8.5 20h7M12 16.5V20'],
  moon: ['M20 14.2A8.25 8.25 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2z'],
  search: ['M17.75 11a6.75 6.75 0 1 1-13.5 0 6.75 6.75 0 0 1 13.5 0z', 'm16 16 4 4'],
  sun: ['M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0z', 'M12 3v1.75M12 19.25V21M5.64 5.64l1.24 1.24M17.12 17.12l1.24 1.24M3 12h1.75M19.25 12H21M5.64 18.36l1.24-1.24M17.12 6.88l1.24-1.24'],
  text: ['M4.5 6.5h15m-15 5h15m-15 5h9.5'],
  warning: ['M10.3 4.6 3.2 17a2 2 0 0 0 1.7 3h14.2a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0z', 'M12 9.5v4M12 16.75v.01'],
} as const satisfies Record<string, readonly string[]>;

export type IconName = keyof typeof PATHS;

interface IconProps {
  name: IconName;
  class?: string;
}

/** Decorative stroke icon; meaning is always carried by adjacent text or an accessible name. */
export function Icon(props: IconProps) {
  return (
    <svg
      class={props.class ? `icon ${props.class}` : 'icon'}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <For each={PATHS[props.name]}>{(d) => <path d={d} />}</For>
    </svg>
  );
}
