import { render } from 'solid-js/web';
import { createResource, createSignal, For, Show } from 'solid-js';
import { auth } from './client';
import { EnrollmentForms } from './enrollment';
import { IdHeader } from './Header';
import { initTheme } from './theme';
import { BRAND } from '@branespace/brand';
import './style.css';

const siteOrigin =
  (import.meta.env as Record<string, string | undefined>).VITE_BRANESPACE_SITE_ORIGIN ??
  BRAND.siteOrigin;
const registryOrigin = (import.meta.env as Record<string, string | undefined>)
  .VITE_BRANESPACE_REGISTRY_ORIGIN;
function App() {
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const session = auth.useSession();
  const [enrollment] = createResource(async () => {
    try {
      const response = await fetch('/api/enrollment');
      return response.ok && (await response.json()).enabled === true;
    } catch {
      return false;
    }
  });
  const [sessions, { refetch }] = createResource(
    () => session().data?.user.id,
    async () => {
      try {
        const result = await auth.listSessions();
        if (result.error) {
          setError('Unable to load your sessions. Please try again.');
          return [];
        }
        return result.data ?? [];
      } catch {
        setError('Unable to load your sessions. Please try again.');
        return [];
      }
    },
  );
  const consent = window.location.pathname === '/consent';
  const consentQuery = new URLSearchParams(location.search);
  const requestedScopes = [
    ...new Set((consentQuery.get('scope') ?? '').split(' ').filter(Boolean)),
  ];
  const requestedResources = [...new Set(consentQuery.getAll('resource'))];
  const scopeLabels: Record<string, string> = {
    openid: 'Your stable account identifier',
    profile: 'Your name and profile information',
    email: 'Your email address and verification status',
    'branespace:connect':
      'Connect to the selected Core workspace; its membership and resource permissions still apply',
  };
  const understoodScopes =
    !consentQuery.has('claims') &&
    requestedScopes.length > 0 &&
    requestedScopes.every((scope) => Object.hasOwn(scopeLabels, scope));
  async function signIn(event: SubmitEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget as HTMLFormElement);
    try {
      const result = await auth.signIn.email({
        email: String(form.get('email')),
        password: String(form.get('password')),
      });
      if (result.error)
        setError(
          result.error.code === 'EMAIL_NOT_VERIFIED'
            ? 'Verify your email before signing in. Use the resend verification link below if needed.'
            : 'Sign-in failed. Check your credentials and try again.',
        );
      // Better Auth's redirect plugin already owns OAuth navigation.
      else if (!result.data?.redirect) window.location.assign('/');
    } catch {
      setError('The identity service is unavailable. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  async function revoke(token: string) {
    setBusy(true);
    setError('');
    const current = session().data?.session.token === token;
    try {
      const result = await auth.revokeSession({ token });
      if (result.error) setError('Unable to revoke this session. Please try again.');
      else if (current) window.location.assign('/sign-in');
      else await refetch();
    } catch {
      setError('Unable to revoke this session. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    setBusy(true);
    setError('');
    try {
      const result = await auth.signOut();
      if (result.error) setError('Unable to sign out. Please try again.');
      else window.location.assign('/sign-in');
    } catch {
      setError('Unable to sign out. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  async function decide(accept: boolean) {
    if (accept && !understoodScopes) return;
    setBusy(true);
    setError('');
    try {
      const result = await auth.oauth2.consent({ accept });
      if (result.error)
        setError(
          'This authorization request is invalid or expired. Restart sign-in from the application.',
        );
      // Better Auth's redirect plugin navigates once after successful consent.
    } catch {
      setError('Unable to complete authorization. Restart sign-in from the application.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main>
      <Show when={!session().isPending} fallback={<p>Loading your session…</p>}>
        <Show
          when={session().data?.user && window.location.pathname !== '/reset-password'}
          fallback={
            <>
              <EnrollmentForms enabled={enrollment() ?? false} signIn={signIn} busy={busy()} getStarted={siteOrigin + '/get-started'} />
            </>
          }
        >
          <Show
            when={consent}
            fallback={
              <>
                <h1>Welcome, {session().data?.user.name}</h1>
                <p>{session().data?.user.email}</p>
                <Show when={registryOrigin}>
                  <p>
                    <a href={registryOrigin + '/publish'}>Continue to the Registry →</a>
                  </p>
                </Show>
                <h2>Active sessions</h2>
                <Show when={!sessions.loading} fallback={<p>Loading your sessions…</p>}>
                  <For each={sessions()}>
                    {(item) => (
                      <div class="session">
                        <span>
                          {item.userAgent || 'Browser session'}
                          <small>Expires {new Date(item.expiresAt).toLocaleString()}</small>
                        </span>
                        <button disabled={busy()} onClick={() => void revoke(item.token)}>
                          Revoke
                        </button>
                      </div>
                    )}
                  </For>
                </Show>
                <button class="secondary" disabled={busy()} onClick={() => void signOut()}>
                  Sign out
                </button>
              </>
            }
          >
            <h1>Connect this application?</h1>
            <p>This application requests:</p>
            <ul>
              <For each={requestedScopes}>
                {(scope) => (
                  <li>
                    {Object.hasOwn(scopeLabels, scope)
                      ? scopeLabels[scope]
                      : `Unsupported permission: ${scope}`}
                  </li>
                )}
              </For>
            </ul>
            <Show when={!understoodScopes}>
              <p role="alert">
                This request contains unsupported permissions or individual claims. Return to the
                application.
              </p>
            </Show>
            <p class="hint">Application: {consentQuery.get('client_id')}</p>
            <Show when={requestedResources.length}>
              <p>Requested resources:</p>
              <ul>
                <For each={requestedResources}>{(resource) => <li>{resource}</li>}</For>
              </ul>
            </Show>
            <div class="actions">
              <button disabled={busy() || !understoodScopes} onClick={() => void decide(true)}>
                Allow
              </button>
              <button class="secondary" disabled={busy()} onClick={() => void decide(false)}>
                Cancel
              </button>
            </div>
          </Show>
        </Show>
      </Show>
      <Show when={error()}>
        <p role="alert">{error()}</p>
      </Show>
    </main>
  );
}
initTheme();
render(
  () => (
    <>
      <IdHeader home={siteOrigin} />
      <App />
    </>
  ),
  document.getElementById('root')!,
);
