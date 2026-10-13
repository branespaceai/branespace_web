import type { JSX } from 'solid-js';

interface BadgeProps {
  children?: JSX.Element;
  tone?: 'neutral' | 'official' | 'verified' | 'warning' | 'success' | 'danger';
}

export function Badge(props: BadgeProps) {
  return <span class={`badge badge-${props.tone ?? 'neutral'}`}>{props.children}</span>;
}
