import { createMemo, createSignal, For, onCleanup } from 'solid-js';
import { copyText } from '../lib/clipboard';
import { highlight } from '../lib/highlight';
import { Icon } from './Icon';

interface CodeBlockProps {
  code: string;
  label?: string;
  copyable?: boolean;
}

export function CodeBlock(props: CodeBlockProps) {
  const [copied, setCopied] = createSignal(false);
  const tokens = createMemo(() => highlight(props.code, props.label ?? ''));
  let resetTimer: number | undefined;
  onCleanup(() => window.clearTimeout(resetTimer));

  const copy = async () => {
    try {
      await copyText(props.code);
    } catch {
      return;
    }
    setCopied(true);
    window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div class="code-block">
      <div class="code-block-header">
        <span class="code-block-label">{props.label ?? 'Terminal'}</span>
        {props.copyable !== false && (
          <button type="button" class="copy-button" classList={{ 'is-copied': copied() }} onClick={() => void copy()}>
            <Icon name={copied() ? 'check' : 'copy'} />
            <span>{copied() ? 'Copied' : 'Copy'}</span>
          </button>
        )}
      </div>
      <pre tabindex="0"><code><For each={tokens()}>{(token) => (
        token.kind ? <span class={`tok-${token.kind}`}>{token.text}</span> : token.text
      )}</For></code></pre>
    </div>
  );
}
