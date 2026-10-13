import { A } from '@solidjs/router';
import { createResource, Show } from 'solid-js';
import { usePageMeta } from '../lib/meta';
import { readAccountSession } from '../api/account';
import { Dashboard } from '../contributors/presentation/Dashboard';
export function PublishPage() {
  usePageMeta(() => ({
    title: 'Publish a plugin — branespace',
    description: 'Publish and review immutable Branespace plugins with braneID.',
  }));
  const [session] = createResource(() => readAccountSession());
  return (
    <section class="content-page page-width narrow-page">
      <p class="eyebrow">Contributor portal</p>
      <h1>Share what you’ve built.</h1>
      <p class="page-lead">
        Bring your plugin to the registry. Sign in with braneID, create a publisher profile, and
        follow each release from private validation to publication.
      </p>
      <div class="notice">
        <strong>Every listed version has a package.</strong>
        <p>
          Uploads stay private until validation, approval, signing and package verification finish.
          A published version is immutable and available for installation from this registry.
        </p>
      </div>
      <Show when={session.loading}>
        <p role="status">Checking your session…</p>
      </Show>
      <Show
        when={session()?.status === 'authenticated'}
        fallback={
          <>
            <Show when={session()?.status === 'anonymous'}>
              <form action="/api/account/login" method="post">
                <button class="primary-button">Sign in with braneID</button>
              </form>
            </Show>
            <Show when={session()?.status === 'disabled' || session()?.status === 'unavailable'}>
              <p role="alert">Sign-in is unavailable for this registry.</p>
            </Show>
            <h2>From source to an installable release</h2>
            <ol class="numbered-flow">
              <li>
                <strong>Claim your namespace</strong>
                <span>
                  Your braneID identifies you. Publisher membership authorizes your releases.
                </span>
              </li>
              <li>
                <strong>Submit exact source and package</strong>
                <span>Choose an open-source license and provide an immutable source commit.</span>
              </li>
              <li>
                <strong>Validate and review</strong>
                <span>
                  The supported declarative profile can pass automatically. Executable or sensitive
                  plugins need additional evidence and human review.
                </span>
              </li>
              <li>
                <strong>Publish</strong>
                <span>
                  A separate signer admits the approved bytes. The listing appears only after the
                  package is available.
                </span>
              </li>
            </ol>
            <p class="field-help">
              Staging currently uses operator-provisioned braneID accounts. Public account
              registration is not open yet.
            </p>
          </>
        }
      >
        <Dashboard />
      </Show>
      <p>
        <A href="/plugins">Browse the registry →</A>
      </p>
    </section>
  );
}
