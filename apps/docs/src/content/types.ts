export type Availability = 'source' | 'qualified-preview' | 'prototype' | 'planned';

export interface DocLink {
  label: string;
  href: string;
  description: string;
  external?: boolean;
  download?: string;
}

export type DocBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'heading'; level: 2 | 3; text: string; id?: string }
  | { type: 'code'; language: string; code: string; copyable?: boolean; copyLabel?: string; disclosure?: string }
  | { type: 'list'; items: readonly string[]; ordered?: boolean }
  | {
      type: 'note';
      tone: 'info' | 'warning' | 'success';
      title: string;
      text: string;
    }
  | { type: 'table'; columns: readonly string[]; rows: readonly (readonly string[])[] }
  | { type: 'links'; items: readonly DocLink[] };

export interface DocPage {
  slug: string;
  title: string;
  summary: string;
  availability: Availability;
  blocks: readonly DocBlock[];
}

export interface DocGroup {
  title: string;
  description: string;
  items: readonly DocPage[];
}

export const AVAILABILITY = {
  source: {
    label: 'Available in source',
    description: 'Implemented in the source version described on this page.',
  },
  'qualified-preview': {
    label: 'Historical',
    description: 'Kept for reference only.',
  },
  prototype: {
    label: 'Web prototype',
    description: 'An early web prototype. The page explains what works today and what’s still missing.',
  },
  planned: {
    label: 'Planned',
    description: 'A direction we’re working toward. There’s no public API or release date yet.',
  },
} as const satisfies Record<Availability, { label: string; description: string }>;
