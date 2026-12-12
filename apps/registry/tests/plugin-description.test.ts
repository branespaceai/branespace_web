import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderPluginDescription } from '../src/lib/plugin-description.ts';

test('long, single-paragraph catalog descriptions wrap between complete sentences', () => {
  const sentences = [
    'An instructions-only skill that teaches a Branespace Agent to run the system curl against Zotero\'s API.',
    'It lists your group libraries, searches items by title, creator and year or in every field, reads one item, lists collections, subcollections and a collection\'s items, and formats citations or a bibliography in a citation style you name, or exports items as BibTeX, BibLaTeX, RIS or CSL JSON.',
    'The local route asks the Zotero desktop app on your computer at http://127.0.0.1:23119, after you turn on its local API in Zotero\'s settings.',
  ];
  const source = sentences.join(' ');
  const html = renderPluginDescription(source);
  const paragraphs = Array.from(html.matchAll(/<p>(.*?)<\/p>/g), match => match[1]);
  assert.ok(paragraphs.length > 1);
  assert.equal(paragraphs.join(' '), source);
  assert.ok(paragraphs.every(paragraph => paragraph.endsWith('.')));
});

test('renders author formatting with headings nested under the overview', () => {
  const html = renderPluginDescription('## Usage\r\n\r\nSearch **collections** with `Zotero`.\r\n\r\n### Steps\r\n\r\n1. Choose a library\r\n2. Export a citation');
  assert.match(html, /<h3>Usage<\/h3>/);
  assert.match(html, /<h4>Steps<\/h4>/);
  assert.match(html, /<p>Search <strong>collections<\/strong> with <code>Zotero<\/code>\.<\/p>/);
  assert.match(html, /<ol>\s*<li>Choose a library<\/li>\s*<li>Export a citation<\/li>\s*<\/ol>/);
  assert.equal(renderPluginDescription('Short description.').trim(), '<p>Short description.</p>');
});

test('renders catalog bullet glyphs as list items and preserves them in code', () => {
  const html = renderPluginDescription('Tools\n• **Modelling**\n• Animation\n\n- More tools\n\n```\n• literal\n```');
  assert.match(html, /<p>Tools<\/p>\s*<ul>\s*<li><strong>Modelling<\/strong><\/li>\s*<li>Animation<\/li>/);
  assert.match(html, /<li>More tools<\/li>/);
  assert.match(html, /<code>• literal\n<\/code>/);
  assert.match(renderPluginDescription('Code `value\n• literal`.'), /<code>value • literal<\/code>/);
  assert.match(renderPluginDescription('• [Docs][ref]\n• Two\n\n[ref]: https://example.com/'), /<li><a href="https:\/\/example\.com\/">Docs<\/a><\/li>/);
});

test('keeps publisher HTML inert and limits links to HTTP(S)', () => {
  const html = renderPluginDescription('<b onclick="run()">example</b>\n\n[Docs](https://example.com/) [other](data:text/plain,example) ![preview](https://example.com/img.png)');
  assert.match(html, /&lt;b onclick=&quot;run\(\)&quot;&gt;example&lt;\/b&gt;/);
  assert.match(html, /<a href="https:\/\/example\.com\/">Docs<\/a>/);
  assert.doesNotMatch(html, /href="data:|<img/);
});
