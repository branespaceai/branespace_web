import { DOC_GROUPS, DOC_PAGES } from '../content/docs';
import type { DocGroup, DocPage } from '../content/docs';

const groupsBySlug = new Map<string, DocGroup>();
for (const group of DOC_GROUPS) {
  for (const page of group.items) groupsBySlug.set(page.slug, group);
}

export function groupOf(page: DocPage): DocGroup | undefined {
  return groupsBySlug.get(page.slug);
}

export function adjacentPages(page: DocPage): { previous?: DocPage; next?: DocPage } {
  const index = DOC_PAGES.indexOf(page);
  if (index < 0) return {};
  return { previous: DOC_PAGES[index - 1], next: DOC_PAGES[index + 1] };
}
