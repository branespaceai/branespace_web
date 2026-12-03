import { A } from '@solidjs/router';
import { For } from 'solid-js';
import type { DocBlock } from '../content/docs';
import { blockHeadingId } from '../lib/headings';
import { CodeBlock } from './CodeBlock';
import { Icon } from './Icon';

interface DocBlockViewProps {
  block: DocBlock;
}

const NOTE_ICONS = { info: 'info', warning: 'warning', success: 'check' } as const;

export function DocBlockView(props: DocBlockViewProps) {
  const block = props.block;

  switch (block.type) {
    case 'paragraph':
      return <p>{block.text}</p>;
    case 'heading':
      return <DocHeading block={block} />;
    case 'code': {
      const snippet = <CodeBlock code={block.code} label={block.language} copyable={block.copyable} />;
      return block.disclosure ? (
        <details class="doc-command">
          <summary>{block.disclosure}</summary>
          {snippet}
        </details>
      ) : snippet;
    }
    case 'list':
      return block.ordered ? (
        <ol class="doc-steps"><For each={block.items}>{(item) => <li>{item}</li>}</For></ol>
      ) : (
        <ul class="doc-bullets"><For each={block.items}>{(item) => <li>{item}</li>}</For></ul>
      );
    case 'note':
      return (
        <aside class={`notice ${block.tone}`}>
          <span class="notice-icon"><Icon name={NOTE_ICONS[block.tone]} /></span>
          <div class="notice-content">
            <strong>{block.title}</strong>
            <p>{block.text}</p>
          </div>
        </aside>
      );
    case 'table':
      return (
        <div class="table-scroll" tabindex="0">
          <table>
            <thead><tr><For each={block.columns}>{(column) => <th scope="col">{column}</th>}</For></tr></thead>
            <tbody>
              <For each={block.rows}>{(row) => (
                <tr><For each={row}>{(cell, index) => index() === 0 ? <th scope="row">{cell}</th> : <td>{cell}</td>}</For></tr>
              )}</For>
            </tbody>
          </table>
        </div>
      );
    case 'links':
      return (
        <div class="link-card-grid">
          <For each={block.items}>{(item) => (
            item.external || item.download ? (
              <a class="link-card" href={item.href} download={item.download} rel="noreferrer">
                <strong><span>{item.label}</span><Icon name={item.download ? 'file' : 'arrow-up-right'} /></strong>
                <span class="link-card-description">{item.description}</span>
              </a>
            ) : (
              <A class="link-card" href={item.href}>
                <strong><span>{item.label}</span><Icon name="arrow-right" /></strong>
                <span class="link-card-description">{item.description}</span>
              </A>
            )
          )}</For>
        </div>
      );
  }
}

function DocHeading(props: { block: Extract<DocBlock, { type: 'heading' }> }) {
  const id = () => blockHeadingId(props.block);

  return props.block.level === 2 ? (
    <h2 id={id()}><a class="heading-anchor" href={`#${id()}`}>{props.block.text}</a></h2>
  ) : (
    <h3 id={id()}><a class="heading-anchor" href={`#${id()}`}>{props.block.text}</a></h3>
  );
}
