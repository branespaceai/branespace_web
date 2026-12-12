import MarkdownIt from 'markdown-it';

// Gallery media is handled separately. Descriptions can link to documentation
// without loading publisher-controlled resources when someone opens a listing.
const markdown = new MarkdownIt({ html: false, breaks: true }).disable(['image', 'table']);
markdown.validateLink = href => /^https?:\/\//i.test(href);

function renderLegacyProse(text: string): string {
  const paragraphs: string[] = [];
  let current = '';
  const sentences = new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text);
  for (const { segment } of sentences) {
    if (current && current.length + segment.length > 360) {
      paragraphs.push(current);
      current = '';
    }
    current += segment;
  }
  paragraphs.push(current);
  return paragraphs.map(p => `<p>${markdown.utils.escapeHtml(p.trim())}</p>`).join('\n');
}

export function renderPluginDescription(source: string): string {
  const environment = {};
  const tokens = markdown.parse(source, environment);
  const inline = tokens[1];
  const plainText = inline?.children?.length === 1 && inline.children[0]?.type === 'text'
    ? inline.children[0].content : undefined;
  if (tokens.length === 3 && tokens[0]?.type === 'paragraph_open' && plainText
    && plainText.length > 500 && !source.trim().includes('\n') && typeof Intl.Segmenter === 'function') {
    return renderLegacyProse(plainText);
  }

  const headings = tokens.filter(token => token.type === 'heading_open');
  const topLevel = Math.min(...headings.map(token => Number(token.tag.slice(1))));
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!;
    if (token.type === 'heading_open' || token.type === 'heading_close') {
      // The description sits below the page's "About this plugin" h2.
      token.tag = `h${Math.min(6, 3 + Number(token.tag.slice(1)) - topLevel)}`;
    }
    // Older catalog entries use a literal bullet at the start of each item.
    // Normalize prose paragraphs only, so code examples keep their contents.
    if (token.type === 'paragraph_open') {
      const paragraph = tokens[index + 1];
      if (paragraph && /^•[ \t]/m.test(paragraph.content)
        && !paragraph.children?.some(part => part.type === 'code_inline' && part.content.includes('•'))) {
        const list = markdown.parse(paragraph.content.replace(/^•(?=[ \t])/gm, '-'), environment);
        tokens.splice(index, 3, ...list);
        index += list.length - 1;
      }
    }
  }
  return markdown.renderer.render(tokens, markdown.options, environment);
}
