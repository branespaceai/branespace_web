import { createMemo, createSignal, For, onCleanup } from 'solid-js';
import { copyText } from '../lib/clipboard';
import { highlight } from '../lib/highlight';
import { Icon } from './Icon';

interface CodeBlockProps {
  code: string;
  label?: string;
  copyable?: boolean;
  copyLabel?: string;
  disclosure?: string;
}

export function CodeBlock(props: CodeBlockProps) {
  const [copied, setCopied] = createSignal(false);
  const [copyFailed, setCopyFailed] = createSignal(false);
  const tokens = createMemo(() => highlight(props.code, props.label ?? ''));
  let code!: HTMLElement;
  let inspection: HTMLDetailsElement | undefined;
  let resetTimer: number | undefined;
  onCleanup(() => window.clearTimeout(resetTimer));

  const copy = async () => {
    try {
      await copyText(props.code);
    } catch {
      if (inspection) inspection.open = true;
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      setCopied(false);
      setCopyFailed(true);
      return;
    }
    setCopyFailed(false);
    setCopied(true);
    window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => setCopied(false), 1400);
  };

  const source = <pre tabindex="0"><code ref={code}><For each={tokens()}>{(token) => (
    token.kind ? <span class={`tok-${token.kind}`}>{token.text}</span> : token.text
  )}</For></code></pre>;
  const snippet = (
    <div class="code-block">
      <div class="code-block-header">
        <span class="code-block-label">{props.label ?? 'Terminal'}</span>
        {props.copyable !== false && (
          <button type="button" class="copy-button" classList={{ 'is-copied': copied(), 'copy-action': !!props.copyLabel }}
            aria-label={props.copyLabel} onClick={() => void copy()}>
            <Icon name={copied() ? 'check' : 'copy'} />
            <span>{copied() ? 'Copied' : props.copyLabel ?? 'Copy'}</span>
          </button>
        )}
      </div>
      <span role="status" classList={{ 'sr-only': !copyFailed() }}>{copyFailed()
        ? 'Clipboard unavailable. The command is selected. Use your keyboard to copy it.'
        : copied() ? 'Copied to clipboard.' : ''}</span>
      {props.copyLabel && props.disclosure
        ? <details class="doc-command command-inspection" ref={inspection}><summary>{props.disclosure}</summary>{source}</details>
        : source}
    </div>
  );
  return props.disclosure && !props.copyLabel
    ? <details class="doc-command"><summary>{props.disclosure}</summary>{snippet}</details>
    : snippet;
}
