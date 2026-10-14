import { createResource, createSignal, For, Show } from 'solid-js';
import { CodeBlock } from '../../components/CodeBlock';
import { request, type PublisherProfile, type SubmissionView } from './api';
import { SubmissionForm } from './SubmissionForm';
import { SubmissionDetail } from './SubmissionDetail';
import './Publisher.css';
export function Dashboard() {
  const [profile, { refetch: refreshProfile }] = createResource(() =>
    request<PublisherProfile>('profile'),
  );
  const [review, setReview] = createSignal(false),
    [selected, setSelected] = createSignal(''),
    [error, setError] = createSignal(''),
    [busy, setBusy] = createSignal(false);
  const [items, { refetch: refreshItems }] = createResource(
    () => (profile() ? (review() ? 'review' : 'submissions') : false),
    (path) => request<{ items: SubmissionView[] }>(path),
  );
  const enroll = async (event: SubmitEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await request('profile', 'POST', {
        displayName: new FormData(event.currentTarget as HTMLFormElement).get('displayName'),
      });
      await refreshProfile();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Enrollment failed');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div class="publisher-console">
      <Show when={profile.loading}>
        <p role="status">Loading publisher access…</p>
      </Show>
      <Show when={profile.error}>
        <p role="alert" class="notice warning">
          Publisher access is unavailable. Sign in again or retry later.
        </p>
      </Show>
      <Show when={profile()}>
        {(value) => (
          <>
            <Show when={value().notifications}>
              <div class="notice">
                <p>
                  Release and review updates go to {value().notifications!.email}. Your address is
                  private.
                </p>
                <button
                  class="secondary-button"
                  disabled={busy()}
                  onClick={async () => {
                    setBusy(true);
                    setError('');
                    try {
                      await request('notifications', 'POST', {
                        enabled: !value().notifications!.enabled,
                      });
                      await refreshProfile();
                    } catch (error) {
                      setError(
                        error instanceof Error ? error.message : 'Notification update failed',
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {value().notifications!.enabled
                    ? 'Turn off email updates'
                    : 'Turn on email updates'}
                </button>
              </div>
            </Show>
            <Show
              when={value().publisher}
              fallback={
                <form class="publisher-form" onSubmit={enroll}>
                  <h2>Create your publisher profile</h2>
                  <p>
                    This creates a personal namespace. Official and organization namespaces are
                    assigned by an operator.
                  </p>
                  <label>
                    Publisher display name <input required name="displayName" maxLength={128} />
                  </label>
                  <button class="primary-button" disabled={busy()}>
                    Create publisher profile
                  </button>
                </form>
              }
            >
              <h2>{value().publisher!.displayName}</h2>
              <p>
                Your namespace: <code>{value().publisher!.id}</code>
              </p>
              <details class="publisher-guide">
                <summary>Prepare your source and package</summary>
                <p>
                  Add <code>branespace-publisher.json</code> at the repository root, outside the
                  plugin directory, and commit it with your plugin:
                </p>
                <CodeBlock
                  label="Publisher claim"
                  code={JSON.stringify(
                    { registryId: value().registryId, publisherId: value().publisher!.id },
                    null,
                    2,
                  )}
                />
                <p>
                  Keep plugin files in a dedicated directory. Each package must include its
                  canonical <code>plugin.json</code> and a complete <code>LICENSE</code>. The
                  packaging helper requires canonical JSON so packaged bytes match the selected
                  source commit.
                </p>
                <CodeBlock
                  label="Package your source directory"
                  code="python3 package-plugin.py path/to/plugin plugin.bspkg"
                />
                <p>
                  Automatic approval currently admits only the documented title-record contract with
                  exact MIT license text.{' '}
                  <a href="/tools/record-profile.json" download="">
                    Download the record contract template
                  </a>
                  , replace its plugin ID and name, and use your publisher namespace throughout its
                  declarations. Executable packages remain private while their required review
                  evidence is incomplete.
                </p>
              </details>
              <details class="publisher-guide">
                <summary>New plugin version</summary>
                <SubmissionForm profile={value()} onChange={() => void refreshItems()} />
              </details>
            </Show>
            <div class="publisher-heading">
              <h2>{review() ? 'Review queue' : 'Your submissions'}</h2>
              <div class="publisher-actions">
                <Show when={value().reviewer}>
                  <button
                    class="secondary-button"
                    onClick={() => {
                      setSelected('');
                      setReview(!review());
                    }}
                  >
                    {review() ? 'My submissions' : 'Open review queue'}
                  </button>
                </Show>
                <button class="secondary-button" onClick={() => void refreshItems()}>
                  Refresh list
                </button>
              </div>
            </div>
            <Show when={items.error}>
              <p role="alert">The submission list is unavailable.</p>
            </Show>
            <Show when={items()?.items.length} fallback={<p>No submissions yet.</p>}>
              <ul class="submission-list">
                <For each={items()?.items}>
                  {(row) => (
                    <li>
                      <button
                        aria-pressed={selected() === row.id}
                        onClick={() => setSelected(row.id)}
                      >
                        <span>
                          <strong>{row.metadata.name}</strong>
                          <small>
                            {row.metadata.version} · {row.metadata.pluginId}
                          </small>
                        </span>
                        <span data-state={row.state}>{row.state.replaceAll('_', ' ')}</span>
                      </button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
            <Show when={selected()}>
              {(id) => (
                <SubmissionDetail
                  id={id()}
                  reviewer={review() && value().reviewer}
                  onChange={() => void refreshItems()}
                />
              )}
            </Show>
          </>
        )}
      </Show>
      <Show when={error()}>
        <p role="alert" class="notice warning">
          {error()}
        </p>
      </Show>
    </div>
  );
}
