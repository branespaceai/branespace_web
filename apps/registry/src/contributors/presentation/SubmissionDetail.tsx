import { createResource, createSignal, For, Show } from 'solid-js';
import { request, type SubmissionView } from './api';
export function SubmissionDetail(props: { id: string; reviewer: boolean; onChange: () => void }) {
  const [row, { refetch }] = createResource(
    () => props.id,
    (id) => request<SubmissionView>('submissions/' + id),
  );
  const [error, setError] = createSignal(''),
    [busy, setBusy] = createSignal(false),
    [reason, setReason] = createSignal('');
  const action = async (name: string, decision?: string) => {
    setBusy(true);
    setError('');
    try {
      await request(
        'submissions/' + props.id + '/' + name,
        'POST',
        decision ? { decision, reason: reason(), revision: row()!.revision } : undefined,
      );
      await refetch();
      props.onChange();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  };
  return (
    <aside class="submission-detail" aria-label="Submission details">
      <Show when={row.error}>
        <p role="alert">Could not load this submission. Your session or access may have changed.</p>
      </Show>
      <Show when={row()}>
        {(value) => (
          <>
            <div class="publisher-heading">
              <h2>{value().metadata.name}</h2>
              <button type="button" class="secondary-button" onClick={() => void refetch()}>
                Refresh status
              </button>
            </div>
            <p>
              <strong data-state={value().state}>{value().state.replaceAll('_', ' ')}</strong> ·{' '}
              {value().metadata.version}
            </p>
            <dl class="submission-facts">
              <dt>Plugin</dt>
              <dd>
                <code>{value().metadata.pluginId}</code>
              </dd>
              <dt>Package SHA-256</dt>
              <dd>
                <code>{value().metadata.packageSha256}</code>
              </dd>
              <dt>Source</dt>
              <dd>
                <a href={value().metadata.repository} target="_blank" rel="noopener noreferrer">
                  {value().metadata.repository}
                </a>
                <br />
                <code>{value().metadata.commit}</code>
              </dd>
              <dt>Policy</dt>
              <dd>{value().policyVersion}</dd>
            </dl>
            <Show when={value().state === 'published'}>
              <p class="notice">
                Published and available from this registry.{' '}
                <a href={'/plugins/' + value().metadata.pluginId}>View plugin →</a>
              </p>
            </Show>
            <Show when={value().report?.error}>
              <p class="notice warning">{value().report!.error!.replaceAll('_', ' ')}</p>
            </Show>
            <Show when={value().report?.checks}>
              <h3>Validation evidence</h3>
              <dl class="submission-facts">
                <For each={Object.entries(value().report!.checks!)}>
                  {([name, result]) => (
                    <>
                      <dt>{name}</dt>
                      <dd data-result={result}>{result.replaceAll('-', ' ')}</dd>
                    </>
                  )}
                </For>
              </dl>
            </Show>
            <Show when={value().report?.blockers?.length}>
              <div class="notice warning">
                <strong>Required before approval</strong>
                <ul>
                  <For each={value().report!.blockers}>
                    {(item) => <li>{item.replaceAll('_', ' ')}</li>}
                  </For>
                </ul>
              </div>
            </Show>
            <Show when={value().report?.reviewReasons?.length}>
              <p>
                Human review:{' '}
                {value()
                  .report!.reviewReasons!.map((v) => v.replaceAll('_', ' '))
                  .join(', ')}
              </p>
            </Show>
            <Show when={value().report?.reviewDecision}>
              <p class="notice">{value().report!.reviewDecision!.reason}</p>
            </Show>
            <Show when={!['draft', 'uploading'].includes(value().state)}>
              <p>
                <a href={'/api/contributors/submissions/' + props.id + '/package'}>
                  Download private package for inspection
                </a>
              </p>
            </Show>
            <Show when={value().state === 'uploading'}>
              <p>
                An upload response was lost. Reconcile checks the saved object without uploading
                again.
              </p>
              <button
                class="secondary-button"
                disabled={busy()}
                onClick={() => void action('reconcile-upload')}
              >
                Reconcile upload
              </button>
            </Show>
            <Show when={['validation_blocked', 'uploaded', 'validating'].includes(value().state)}>
              <button
                class="secondary-button"
                disabled={busy()}
                onClick={() => void action('retry-validation')}
              >
                Retry validation after five minutes
              </button>
            </Show>
            <Show
              when={
                props.reviewer && ['needs_review', 'validation_blocked'].includes(value().state)
              }
            >
              <label>
                Review decision notes{' '}
                <textarea
                  value={reason()}
                  onInput={(event) => setReason(event.currentTarget.value)}
                  maxLength={1024}
                  rows={3}
                />
              </label>
              <div class="publisher-actions">
                <button
                  class="primary-button"
                  disabled={busy() || !reason().trim() || !!value().report?.blockers?.length}
                  onClick={() => void action('decision', 'approve')}
                >
                  Approve exact release
                </button>
                <button
                  class="secondary-button"
                  disabled={busy() || !reason().trim()}
                  onClick={() => void action('decision', 'changes_requested')}
                >
                  Request changes
                </button>
                <button
                  class="secondary-button"
                  disabled={busy() || !reason().trim()}
                  onClick={() => void action('decision', 'reject')}
                >
                  Reject
                </button>
              </div>
              <p class="field-help">
                Approvals need a sign-in within the last five minutes. Missing mandatory evidence
                cannot be waived.
              </p>
            </Show>
            <Show
              when={
                !props.reviewer &&
                !['publishing', 'published', 'outcome_unknown', 'rejected', 'cancelled'].includes(
                  value().state,
                )
              }
            >
              <p>
                <button class="text-button" disabled={busy()} onClick={() => void action('cancel')}>
                  Cancel my submission
                </button>
              </p>
            </Show>
            <Show when={value().state === 'outcome_unknown'}>
              <p class="notice warning">
                Publication needs an operator to reconcile its recorded receipt. Do not resubmit
                this version.
              </p>
            </Show>
            <Show when={value().history}>
              <h3>History</h3>
              <ol class="submission-history">
                <For each={value().history}>
                  {(entry) => (
                    <li>
                      <strong>{entry.state.replaceAll('_', ' ')}</strong>
                      <span>
                        {new Date(entry.recorded_at).toLocaleString()} · {entry.actor_kind}
                      </span>
                    </li>
                  )}
                </For>
              </ol>
            </Show>
          </>
        )}
      </Show>
      <Show when={error()}>
        <p role="alert" class="notice warning">
          {error()}
        </p>
      </Show>
    </aside>
  );
}
