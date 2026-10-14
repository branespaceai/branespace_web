import { DOC_GROUPS } from '../content/docs';
import type { DocBlock, DocPage } from '../content/docs';
import { blockHeadingId } from './headings';

export type SearchKind = 'page' | 'section' | 'text';

export interface SearchEntry {
  kind: SearchKind;
  href: string;
  title: string;
  context: string;
  text: string;
}

export interface SearchResult {
  entry: SearchEntry;
  score: number;
  snippet?: string;
}

interface IndexedEntry extends SearchEntry {
  titleLower: string;
  textLower: string;
  contextLower: string;
}

let index: IndexedEntry[] | undefined;

function blockText(block: DocBlock): string[] {
  switch (block.type) {
    case 'paragraph': return [block.text];
    case 'list': return [...block.items];
    case 'note': return [`${block.title}. ${block.text}`];
    case 'table': return block.rows.map((row) => row.join(' — '));
    case 'links': return block.items.map((item) => `${item.label}. ${item.description}`);
    default: return [];
  }
}

function indexed(entry: SearchEntry): IndexedEntry {
  return {
    ...entry,
    titleLower: entry.title.toLocaleLowerCase('en-US'),
    textLower: entry.text.toLocaleLowerCase('en-US'),
    contextLower: entry.context.toLocaleLowerCase('en-US'),
  };
}

function pageEntries(page: DocPage, groupTitle: string): IndexedEntry[] {
  const pageHref = `/${page.slug}`;
  const entries: IndexedEntry[] = [indexed({ kind: 'page', href: pageHref, title: page.title, context: groupTitle, text: page.summary })];
  let sectionHref = pageHref;
  let sectionTitle = page.title;
  let sectionContext = groupTitle;

  for (const block of page.blocks) {
    if (block.type === 'heading') {
      sectionHref = `${pageHref}#${blockHeadingId(block)}`;
      sectionTitle = block.text;
      sectionContext = page.title;
      entries.push(indexed({ kind: 'section', href: sectionHref, title: block.text, context: page.title, text: '' }));
      continue;
    }
    for (const text of blockText(block)) {
      entries.push(indexed({ kind: 'text', href: sectionHref, title: sectionTitle, context: sectionContext, text }));
    }
  }
  return entries;
}

function searchIndex(): IndexedEntry[] {
  index ??= DOC_GROUPS.flatMap((group) => group.items.flatMap((page) => pageEntries(page, group.title)));
  return index;
}

export function searchTerms(query: string): string[] {
  return query.toLocaleLowerCase('en-US').split(/\s+/).filter(Boolean);
}

const KIND_WEIGHT: Record<SearchKind, number> = { page: 1.6, section: 1.3, text: 1 };

function score(entry: IndexedEntry, terms: readonly string[], phrase: string): number {
  for (const term of terms) {
    if (!entry.titleLower.includes(term) && !entry.textLower.includes(term) && !entry.contextLower.includes(term)) return 0;
  }
  let value = 0;
  if (entry.titleLower === phrase) value += 120;
  else if (entry.titleLower.startsWith(phrase)) value += 80;
  else if (entry.titleLower.includes(phrase)) value += 50;
  if (entry.textLower.includes(phrase)) value += 10;
  for (const term of terms) {
    if (entry.titleLower.includes(term)) value += 12;
    else if (entry.textLower.includes(term)) value += 3;
    else value += 1;
  }
  return value * KIND_WEIGHT[entry.kind];
}

function snippet(text: string, terms: readonly string[]): string {
  const lower = text.toLocaleLowerCase('en-US');
  const at = terms.reduce((first, term) => {
    const position = lower.indexOf(term);
    return position >= 0 && (first < 0 || position < first) ? position : first;
  }, -1);
  if (at < 0 || text.length <= 140) return text;
  const start = Math.max(0, text.lastIndexOf(' ', Math.max(0, at - 48)) + 1);
  const end = Math.min(text.length, start + 150);
  const cut = end < text.length ? text.lastIndexOf(' ', end) : end;
  return `${start > 0 ? '…' : ''}${text.slice(start, cut > start ? cut : end)}${end < text.length ? '…' : ''}`;
}

export function searchDocs(query: string, limit = 40): SearchResult[] {
  const terms = searchTerms(query);
  if (!terms.length) return [];
  const phrase = terms.join(' ');
  const best = new Map<string, SearchResult>();

  for (const entry of searchIndex()) {
    const value = score(entry, terms, phrase);
    if (!value) continue;
    const current = best.get(entry.href);
    if (!current || value > current.score) {
      best.set(entry.href, { entry, score: value, snippet: entry.kind === 'text' ? snippet(entry.text, terms) : undefined });
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

export interface MarkedPart {
  text: string;
  marked: boolean;
}

/** Splits text into plain and matched parts without changing any characters. */
export function markMatches(text: string, terms: readonly string[]): MarkedPart[] {
  const usable = terms.filter((term) => term.length > 0);
  if (!usable.length) return [{ text, marked: false }];
  const escaped = usable.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
  // A single capture group makes split() place every match at an odd index.
  const pattern = new RegExp(`(${escaped.join('|')})`, 'i');
  return text
    .split(pattern)
    .map((part, position) => ({ text: part, marked: position % 2 === 1 }))
    .filter((part) => part.text.length > 0);
}
