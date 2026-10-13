export type Availability = 'source' | 'qualified-preview' | 'prototype' | 'planned';

export interface DocLink {
  label: string;
  href: string;
  description: string;
  external?: boolean;
}

export type DocBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'heading'; level: 2 | 3; text: string; id?: string }
  | { type: 'code'; language: string; code: string; copyable?: boolean }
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
    description: 'Implemented in the current source tree with the scope and evidence limits stated on each page. This is not an installer, native-platform support or release-qualification claim.',
  },
  'qualified-preview': {
    label: 'Historical evidence',
    description: 'The historical private candidate is superseded. Its audit, compatibility lock and artifacts do not qualify current source.',
  },
  prototype: {
    label: 'Web prototype',
    description: 'A prototype surface or incomplete workflow. Read the page for implemented behavior and remaining limits.',
  },
  planned: {
    label: 'Planned',
    description: 'Reserved direction only. No public API or delivery date is committed.',
  },
} as const satisfies Record<Availability, { label: string; description: string }>;
