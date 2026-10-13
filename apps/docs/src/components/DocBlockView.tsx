import { A } from '@solidjs/router';
import { For } from 'solid-js';
import type { DocBlock } from '../content/docs';
import { CodeBlock } from './CodeBlock';

interface DocBlockViewProps {
  block: DocBlock;
}

function headingId(text: string): string {
  return text
    .toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function DocBlockView(props: DocBlockViewProps) {
  const block = props.block;

  switch (block.type) {
    case 'paragraph':
      return <p>{block.text}</p>;
    case 'heading':
      return <DocHeading block={block} />;
    case 'code':
      return <CodeBlock code={block.code} label={block.language} copyable={block.copyable} />;
    case 'list':
      return block.ordered ? (
        <ol><For each={block.items}>{(item) => <li>{item}</li>}</For></ol>
      ) : (
        <ul><For each={block.items}>{(item) => <li>{item}</li>}</For></ul>
      );
    case 'note':
      return (
        <aside class={`notice ${block.tone}`}>
          <strong>{block.title}</strong>
          <p>{block.text}</p>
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
            item.external ? (
              <a class="link-card" href={item.href} rel="noreferrer">
                <strong>{item.label}<span aria-hidden="true"> ↗</span></strong>
                <span>{item.description}</span>
              </a>
            ) : (
              <A class="link-card" href={item.href}>
                <strong>{item.label}<span aria-hidden="true"> →</span></strong>
                <span>{item.description}</span>
              </A>
            )
          )}</For>
        </div>
      );
  }
}

function DocHeading(props: { block: Extract<DocBlock, { type: 'heading' }> }) {
  const id = () => props.block.id ?? headingId(props.block.text);

  return props.block.level === 2 ? (
    <h2 id={id()}><a class="heading-anchor" href={`#${id()}`}>{props.block.text}</a></h2>
  ) : (
    <h3 id={id()}><a class="heading-anchor" href={`#${id()}`}>{props.block.text}</a></h3>
  );
}
