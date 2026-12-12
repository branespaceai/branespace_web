import { createSignal, For, Show } from 'solid-js';
import { parseArchive, canonicalJson } from '../intake/archive';
import { request, type PublisherProfile, type SubmissionView } from './api';
export function SubmissionForm(props: { profile: PublisherProfile; onChange: () => void }) {
  const [busy, setBusy] = createSignal(false),
    [error, setError] = createSignal(''),
    [success, setSuccess] = createSignal('');
  let form!: HTMLFormElement;
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const data = new FormData(form),
        file = data.get('package');
      if (!(file instanceof File) || !file.size || file.size > props.profile.maxPackageBytes)
        throw new Error('Choose a package no larger than 8 MiB.');
      const raw = new Uint8Array(await file.arrayBuffer()),
        manifest = canonicalJson(parseArchive(raw).get('plugin.json')!) as {
          id: string;
          name: string;
          version: string;
        };
      const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', raw))]
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      const metadata = {
        pluginId: manifest.id,
        name: manifest.name,
        version: manifest.version,
        summary: data.get('summary'),
        description: data.get('description'),
        license: data.get('license'),
        repository: data.get('repository'),
        commit: data.get('commit'),
        subpath: data.get('subpath'),
        coreVersion: data.get('coreVersion'),
        platforms: data.getAll('platforms'),
        architectures: data.getAll('architectures'),
        packageSha256: digest,
        packageSize: raw.length,
      };
      const row = await request<SubmissionView>('submissions', 'POST', metadata);
      const upload = await fetch(`/api/contributors/submissions/${row.id}/upload`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/vnd.branespace.plugin+zip' },
        body: raw,
      });
      if (!upload.ok) {
        const result = await upload.json();
        throw new Error(
          String(result.error ?? 'upload failed').replaceAll('_', ' ') +
            '. Open the saved submission below before retrying.',
        );
      }
      setSuccess('Package received. Validation continues privately; refresh its status below.');
      form.reset();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Submission failed. Check your saved submissions before retrying.',
      );
    } finally {
      setBusy(false);
      props.onChange();
    }
  };
  return (
    <form class="publisher-form" ref={form} onSubmit={submit}>
      <h2>Submit a release</h2>
      <p>
        Your plugin ID must start with <code>{props.profile.publisher!.id}.</code>. The package
        supplies its ID, name and version.
      </p>
      <label>
        Plugin package <input required name="package" type="file" accept=".bspkg" />
      </label>
      <p class="field-help">
        Build a canonical package with the{' '}
        <a href="/tools/package-plugin.py" download="">
          Python packaging helper
        </a>
        . Up to 8 MiB and 128 files.
      </p>
      <label>
        Short description{' '}
        <input required name="summary" maxLength={512} placeholder="What does your plugin do?" />
      </label>
      <label>
        Description <textarea required name="description" aria-describedby="description-help" maxLength={4096} rows={5} />
      </label>
      <p class="field-help" id="description-help">Use blank lines for paragraphs. Markdown headings and lists appear on your plugin page.</p>
      <div class="publisher-fields">
        <label>
          License{' '}
          <select required name="license">
            <For each={props.profile.licenses}>{(license) => <option>{license}</option>}</For>
          </select>
        </label>
        <label>
          Core version <input required name="coreVersion" value="0.1.0rc1" maxLength={64} />
        </label>
      </div>
      <label>
        Public source repository{' '}
        <input
          required
          name="repository"
          type="url"
          placeholder="https://github.com/you/your-plugin"
        />
      </label>
      <div class="publisher-fields">
        <label>
          Full immutable commit{' '}
          <input required name="commit" pattern="[a-f0-9]{40}|[a-f0-9]{64}" maxLength={64} />
        </label>
        <label>
          Plugin directory in repository{' '}
          <input required name="subpath" placeholder="plugins/my-plugin" maxLength={200} />
        </label>
      </div>
      <p class="field-help">
        The package must match every file in that directory at the selected commit. Add the
        publisher claim shown above to the repository root.
      </p>
      <fieldset>
        <legend>Platforms you have verified</legend>
        <For
          each={[
            ['darwin', 'macOS'],
            ['linux', 'Linux'],
            ['win32', 'Windows'],
          ]}
        >
          {(pair) => (
            <label class="check-label">
              <input type="checkbox" name="platforms" value={pair[0]} />
              {pair[1]}
            </label>
          )}
        </For>
      </fieldset>
      <fieldset>
        <legend>Architectures you have verified</legend>
        <For each={['arm64', 'x86_64']}>
          {(arch) => (
            <label class="check-label">
              <input type="checkbox" name="architectures" value={arch} />
              {arch}
            </label>
          )}
        </For>
      </fieldset>
      <p class="field-help">
        Community packages require a Core build with the V2 acquisition profile. Earlier builds may
        reject them even if their version label matches.
      </p>
      <Show when={error()}>
        <p role="alert" class="notice warning">
          {error()}
        </p>
      </Show>
      <Show when={success()}>
        <p role="status" class="notice">
          {success()}
        </p>
      </Show>
      <button class="primary-button" type="submit" disabled={busy()}>
        {busy() ? 'Uploading…' : 'Submit for validation'}
      </button>
    </form>
  );
}
