import type { DocBlock, DocPage } from '../content/docs';

type HeadingBlock = Extract<DocBlock, { type: 'heading' }>;

export interface PageHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export function headingId(text: string): string {
  return text
    .toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function blockHeadingId(block: HeadingBlock): string {
  return block.id ?? headingId(block.text);
}

export function pageHeadings(page: DocPage): PageHeading[] {
  return page.blocks.flatMap((block) => (
    block.type === 'heading' ? [{ id: blockHeadingId(block), text: block.text, level: block.level }] : []
  ));
}
