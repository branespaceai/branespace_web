import type { JSX } from 'solid-js';

export type IconName = 'arrow' | 'external' | 'play' | 'close' | 'menu' | 'github' | 'cube' | 'memory' | 'bolt' | 'network' | 'orbit' | 'rings' | 'download' | 'check' | 'apple' | 'windows' | 'linux' | 'pause' | 'shield' | 'calendar' | 'blueprint' | 'user' | 'chevron' | 'chip' | 'spark' | 'chat' | 'file' | 'device' | 'sun' | 'moon' | 'monitor' | 'copy' | 'terminal' | 'cloud' | 'grid' | 'table' | 'mail' | 'plug' | 'tool' | 'expand' | 'swap';

const paths: Record<IconName, () => JSX.Element> = {
  arrow: () => <><path d="M4 12h15M13 6l6 6-6 6" /></>,
  copy: () => <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" /></>,
  terminal: () => <><path d="m5 7 5 5-5 5M12 17h7" /></>,
  external: () => <><path d="M14 4h6v6M20 4 10 14M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5" /></>,
  play: () => <path d="m9 5 11 7-11 7Z" fill="currentColor" stroke="none" />,
  close: () => <path d="m6 6 12 12M6 18 18 6" />,
  menu: () => <path d="M4 7h16M4 12h16M4 17h16" />,
  github: () => <path fill="currentColor" stroke="none" d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.56.1.76-.24.76-.53v-2.06c-3.1.68-3.75-1.31-3.75-1.31-.5-1.28-1.24-1.62-1.24-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15.99 1.7 2.6 1.21 3.23.93.1-.72.39-1.21.71-1.49-2.47-.28-5.07-1.24-5.07-5.49 0-1.21.43-2.2 1.15-2.98-.12-.28-.5-1.41.11-2.94 0 0 .94-.3 3.06 1.14A10.64 10.64 0 0 1 12 6.27c.94 0 1.88.13 2.76.38 2.12-1.44 3.05-1.14 3.05-1.14.61 1.53.23 2.66.11 2.94.72.78 1.15 1.77 1.15 2.98 0 4.26-2.6 5.2-5.08 5.48.4.35.75 1.02.75 2.06V22c0 .3.2.64.76.53A11.1 11.1 0 0 0 12 .9Z" />,
  cube: () => <><path d="m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5M12 12v10M12 2v10" /></>,
  memory: () => <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0" /></>,
  bolt: () => <path d="m14 2-11 12h8l-1 8 11-12h-8Z" />,
  network: () => <><circle cx="12" cy="5" r="3.5" /><circle cx="5" cy="18" r="3.5" /><circle cx="19" cy="18" r="3.5" /><path d="m10 8-3 7m7-7 3 7M8.5 18h7" /></>,
  orbit: () => <><circle cx="12" cy="12" r="7.5" /><ellipse cx="12" cy="12" rx="12" ry="4.4" transform="rotate(-28 12 12)" /></>,
  rings: () => <><ellipse cx="8" cy="12" rx="6" ry="8" /><ellipse cx="16" cy="12" rx="6" ry="8" /></>,
  download: () => <path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4" />,
  check: () => <path d="m5 12 4 4L19 6" />,
  apple: () => <path fill="currentColor" stroke="none" d="M16.5 2.5c-.6.7-1.6 1.3-2.5 1.2-.1-1 .3-2 1-2.7.7-.7 1.8-1.2 2.6-1.3.1 1-.3 2-1.1 2.8ZM20 16.4c-.5 1.2-.7 1.7-1.4 2.8-.9 1.4-2.2 3-3.8 3-1.4 0-1.8-.9-3.7-.9s-2.4.9-3.7.9c-1.6.1-2.8-1.4-3.7-2.8-2.6-3.9-2.9-8.4-1.3-10.8C3.5 7 5.2 6.1 6.8 6.1c1.7 0 2.8.9 4.2.9 1.3 0 2.2-.9 4.2-.9 1.5 0 3 .8 4 2-3.5 1.9-2.9 6.9.8 8.3Z" />,
  windows: () => <path fill="currentColor" stroke="none" d="M2 4 11 2.8V11H2Zm10-1.4L23 1v10H12ZM2 12h9v8.2L2 19Zm10 0h11v10l-11-1.6Z" />,
  linux: () => <><path d="M8 10V6a4 4 0 0 1 8 0v4c1 2 4 4 4 7s-3 4-8 4-8-1-8-4 3-5 4-7Z" /><path d="m10 9 2 2 2-2M8 20l-4 2m12-2 4 2" /><circle cx="10" cy="6" r=".4" /><circle cx="14" cy="6" r=".4" /></>,
  pause: () => <path d="M8 5v14M16 5v14" />,
  calendar: () => <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-14 5 3 3 6-6" /></>,
  blueprint: () => <><path d="M4 3h16v18H4ZM8 7h8v4H8Zm0 8h3m-3 3h6m2-3h1" /><path d="M2 7h4M2 12h4M2 17h4" /></>,
  shield: () => <><path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6Z" /><path d="m8 12 3 3 5-6" /></>,
  user: () => <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7" /></>,
  chevron: () => <path d="m6 9 6 6 6-6" />,
  chip: () => <><rect x="6.5" y="6.5" width="11" height="11" rx="2" /><rect x="9.5" y="9.5" width="5" height="5" rx=".8" /><path d="M9.5 3v3.5M14.5 3v3.5M9.5 17.5V21M14.5 17.5V21M3 9.5h3.5M3 14.5h3.5M17.5 9.5H21M17.5 14.5H21" /></>,
  spark: () => <><path d="M11 4c.7 4.4 2.6 6.3 7 7-4.4.7-6.3 2.6-7 7-.7-4.4-2.6-6.3-7-7 4.4-.7 6.3-2.6 7-7Z" /><path d="M19 2.5v4M17 4.5h4" /></>,
  chat: () => <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />,
  file: () => <><path d="M7 3h7l4 4v14H7Z" /><path d="M14 3v4h4M9.5 12h6m-6 3.5h6" /></>,
  device: () => <><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M11 18.5h2" /></>,
  sun: () => <><circle cx="12" cy="12" r="3.75" /><path d="M12 3v1.75M12 19.25V21M5.64 5.64l1.24 1.24M17.12 17.12l1.24 1.24M3 12h1.75M19.25 12H21M5.64 18.36l1.24-1.24M17.12 6.88l1.24-1.24" /></>,
  moon: () => <path d="M20 14.2A8.25 8.25 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2Z" />,
  cloud: () => <path d="M7 18.5a4.5 4.5 0 0 1-.5-8.97 6 6 0 0 1 11.6 1.5 3.75 3.75 0 0 1-.6 7.47Z" />,
  grid: () => <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  table: () => <><rect x="3" y="4.5" width="18" height="15" rx="1.5" /><path d="M3 9.5h18M3 14.5h18M9.5 9.5v10" /></>,
  mail: () => <><rect x="3" y="5" width="18" height="14" rx="1.5" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" /></>,
  plug: () => <path d="M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0ZM12 17v4" />,
  tool: () => <path d="M14.5 4.2a4.6 4.6 0 0 0-4.3 6.2L4 16.6 7.4 20l6.2-6.2a4.6 4.6 0 0 0 6.2-4.3l-2.9 2.3-2.7-.7-.7-2.7Z" />,
  monitor: () => <><rect x="3" y="4.5" width="18" height="12" rx="1.5" /><path d="M8.5 20h7M12 16.5V20" /></>,
  expand: () => <><path d="M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6" /></>,
  swap: () => <><path d="M7 7h11l-3-3M17 17H6l3 3" /></>,
};

export function Icon(props: { name: IconName; class?: string }) {
  return <svg class={`icon ${props.class || ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{paths[props.name]()}</svg>;
}
