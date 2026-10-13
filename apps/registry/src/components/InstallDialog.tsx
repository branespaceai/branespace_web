import { Show, onCleanup, onMount } from 'solid-js';
import type { PluginDetail } from '@branespace/registry-contracts';

interface InstallDialogProps {
  plugin: PluginDetail;
  open: boolean;
  onClose: () => void;
}

export function InstallDialog(props: InstallDialogProps) {
  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && props.open) props.onClose();
    };
    window.addEventListener('keydown', onKey);
    onCleanup(() => window.removeEventListener('keydown', onKey));
  });

  return (
    <Show when={props.open}>
      <div class="modal-backdrop" role="presentation" onMouseDown={(event: MouseEvent & { currentTarget: HTMLDivElement }) => {
        if (event.target === event.currentTarget) props.onClose();
      }}>
        <section class="install-dialog" role="dialog" aria-modal="true" aria-labelledby="install-title">
          <button type="button" class="modal-close" aria-label="Close install dialog" onClick={props.onClose}>×</button>
          <div class="install-dialog-title">
            <img src={props.plugin.iconUrl} alt="" width="54" height="54" />
            <div>
              <p class="eyebrow">Registry exploration only</p>
              <h2 id="install-title">{props.plugin.displayName}</h2>
              <code>{props.plugin.id}</code>
            </div>
          </div>

          <div class="install-security-note">
            <strong>Installation is not available yet.</strong>
            <p>Branespace Core does not yet admit remote registry acquisition. This registry supports discovery and release inspection only, so it cannot generate a local install URL or CLI command.</p>
          </div>

          <div class="install-actions">
            <button type="button" class="primary-button" onClick={props.onClose}>Close</button>
          </div>
        </section>
      </div>
    </Show>
  );
}
