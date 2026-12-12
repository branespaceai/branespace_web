import { A } from '@solidjs/router';
import { createSignal } from 'solid-js';
import { copyText } from '../lib/clipboard';
import { CodeBlock } from './CodeBlock';
import { RegistryIcon } from './RegistryIcon';

export function PluginInstallGuide(props: { name: string; id: string; version: string }) {
  const [copyStatus, setCopyStatus] = createSignal('');
  async function copyName() {
    try {
      await copyText(props.name);
      setCopyStatus('Plugin name copied');
    } catch {
      setCopyStatus('Select and copy the name in step 2.');
    }
  }

  return (
    <section id="installation" class="release-availability" aria-labelledby="installation-heading" tabIndex={-1}>
      <h2 id="installation-heading"><RegistryIcon name="package" /> Install in Branespace</h2>
      <ol class="install-steps">
        <li>In your web shell, go to <strong>All settings → Plugins</strong> to open Plugins Manager.</li>
        <li>Search for <strong>{props.name}</strong> and open its card.</li>
        <li>Review the release, confirm the signing root if prompted, then choose <strong>Install</strong>.</li>
        <li>Under <strong>Installed</strong>, choose <strong>Enable</strong>, complete any setup, then choose <strong>Activate</strong>.</li>
      </ol>
      <button type="button" class="secondary-button" onClick={copyName}>
        <RegistryIcon name="copy" /> Copy plugin name
      </button>
      <p class="install-copy-status" role="status">{copyStatus()}</p>
      <details class="install-cli">
        <summary>Install with the CLI</summary>
        <CodeBlock label="After trusting the registry" code={`branespace plugin-registries install SOURCE_ID ${props.id} --version ${props.version} --expected-revision SOURCE_REVISION`} />
      </details>
      <A class="text-button" href="/get-started">Full installation guide <RegistryIcon name="arrow" /></A>
    </section>
  );
}
