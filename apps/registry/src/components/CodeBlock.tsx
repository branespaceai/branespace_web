import { createSignal } from 'solid-js';
import { copyText } from '../lib/clipboard';

interface CodeBlockProps {
  code: string;
  label?: string;
}

export function CodeBlock(props: CodeBlockProps) {
  const [copied, setCopied] = createSignal(false);

  const copy = async () => {
    await copyText(props.code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div class="code-block">
      <div class="code-block-header">
        <span>{props.label ?? 'Terminal'}</span>
        <button type="button" class="text-button" onClick={() => void copy()}>
          {copied() ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre><code>{props.code}</code></pre>
    </div>
  );
}
