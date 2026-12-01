import { createSignal, Show, Switch, Match } from 'solid-js';
import { auth } from './client';

export function EnrollmentForms(props: {
  getStarted: string;
  enabled: boolean;
  signIn: (event: SubmitEvent) => Promise<void>;
  busy: boolean;
}) {
  const path = window.location.pathname;
  const query = new URLSearchParams(window.location.search);
  const resetToken = query.get('token') ?? '';
  if (path === '/reset-password' && resetToken)
    window.history.replaceState(null, '', '/reset-password');
  const [busy, setBusy] = createSignal(false),
    [error, setError] = createSignal(''),
    [notice, setNotice] = createSignal('');
  const signup = () => path === '/sign-up' && props.enabled;
  const checkEmail = () => path === '/check-email' && props.enabled;
  const recovery = () => path === '/forgot-password' && props.enabled;
  const verification = () => path === '/verify-email' && props.enabled;
  const reset = () => path === '/reset-password' && props.enabled;
  const fields = (event: SubmitEvent) => new FormData(event.currentTarget as HTMLFormElement);
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const formElement = event.currentTarget as HTMLFormElement;
    const form = fields(event);
    try {
      let result;
      if (signup())
        result = await auth.signUp.email({
          name: String(form.get('name')),
          email: String(form.get('email')),
          password: String(form.get('password')),
          callbackURL: location.origin + '/sign-in?verified=1',
        });
      else if (recovery())
        result = await auth.requestPasswordReset({
          email: String(form.get('email')),
          redirectTo: location.origin + '/reset-password',
        });
      else if (verification())
        result = await auth.sendVerificationEmail({
          email: String(form.get('email')),
          callbackURL: location.origin + '/sign-in?verified=1',
        });
      else if (reset()) {
        if (form.get('password') !== form.get('confirmation')) {
          setError('The passwords do not match.');
          return;
        }
        result = await auth.resetPassword({
          token: resetToken,
          newPassword: String(form.get('password')),
        });
      }
      if (result?.error)
        setError(
          result.error.status === 429
            ? 'Please wait a minute before trying again. Email requests are limited to protect your account.'
            : reset()
              ? 'This reset link is invalid or expired. Request a new link.'
              : 'We could not process this request. Check the details and try again.',
        );
      else {
        if (signup()) {
          window.location.assign('/check-email');
          return;
        }
        setNotice(
          reset()
            ? 'Your password has been changed. Sign in with your new password.'
            : 'If this address can receive this message, check your inbox and spam folder. Delivery can take a few minutes.',
        );
        formElement.reset();
      }
    } catch {
      setError('The identity service is unavailable. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Switch
        fallback={
          <>
            <h1>Your identity. Your space.</h1>
            <p>Sign in to braneID to use the Registry and other connected services.</p>
            <Show when={query.get('verified') === '1' && !query.has('error')}>
              <p class="notice" role="status">
                Email verification completed. You can now sign in.
              </p>
            </Show>
            <Show when={query.has('error')}>
              <p role="alert">
                This verification link is invalid or expired. Request another verification email.
              </p>
            </Show>
            <form onSubmit={props.signIn}>
              <label>
                Email
                <input name="email" type="email" autocomplete="username" maxlength="254" required />
              </label>
              <label>
                Password
                <input name="password" type="password" autocomplete="current-password" required />
              </label>
              <button type="submit" disabled={props.busy}>
                Sign in
              </button>
            </form>
            <Show when={props.enabled}>
              <nav class="account-links" aria-label="Account help">
                <a href="/sign-up">Create an account</a>
                <a href="/forgot-password">Forgot password?</a>
                <a href="/verify-email">Resend verification email</a>
              </nav>
            </Show>
          </>
        }
      >
        <Match when={checkEmail()}>
          <h1>Thank you for registering.</h1>
          <div class="notice">
            <h2 class="confirmation-title">Check your email</h2>
            <p>
              Look for a verification email from Branespace. Click the link in the email to verify
              your address, then sign in to braneID.
            </p>
          </div>
          <p>
            The email may take a few minutes to arrive. If you don't see it in your inbox, check
            your spam or junk folder too.
          </p>
          <nav class="account-links" aria-label="Next steps">
            <a href="/sign-in">Continue to sign in</a>
            <a href="/verify-email">Resend verification email</a>
          </nav>
          <p class="hint">
            Already have an account? You can sign in with your existing details.
          </p>
        </Match>
        <Match when={signup()}>
          <h1>Create your braneID.</h1>
          <p>
            Your account for this Branespace identity service. Verify your email before signing in.
          </p>
          <form onSubmit={submit}>
            <label>
              Name
              <input name="name" autocomplete="name" maxlength="128" required />
            </label>
            <label>
              Email
              <input name="email" type="email" autocomplete="email" maxlength="254" required />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autocomplete="new-password"
                minlength="14"
                maxlength="128"
                aria-describedby="password-help"
                required
              />
            </label>
            <small id="password-help">
              Use at least 14 characters. A password manager can create and save one for you.
            </small>
            <button type="submit" disabled={busy()}>
              Create account
            </button>
          </form>
          <nav class="account-links" aria-label="Account help">
            <a href="/sign-in">Already have an account? Sign in</a>
            <a href="/verify-email">Resend verification email</a>
          </nav>
        </Match>
        <Match when={recovery() || verification()}>
          <h1>{recovery() ? 'Reset your password.' : 'Verify your email.'}</h1>
          <p>
            {recovery()
              ? 'Enter your account email to request a password reset link.'
              : 'Enter your account email to request a fresh verification link.'}
          </p>
          <form onSubmit={submit}>
            <label>
              Email
              <input name="email" type="email" autocomplete="email" maxlength="254" required />
            </label>
            <button type="submit" disabled={busy()}>
              Send {recovery() ? 'reset' : 'verification'} email
            </button>
          </form>
          <nav class="account-links" aria-label="Account help">
            <a href="/sign-in">Return to sign in</a>
          </nav>
        </Match>
        <Match when={reset()}>
          <h1>Choose a new password.</h1>
          <Show
            when={resetToken && !notice()}
            fallback={
              <p>
                {notice() || 'Open a valid reset link from your email, or request another one.'}
              </p>
            }
          >
            <form onSubmit={submit}>
              <label>
                New password
                <input
                  name="password"
                  type="password"
                  autocomplete="new-password"
                  minlength="14"
                  maxlength="128"
                  required
                />
              </label>
              <label>
                Confirm password
                <input
                  name="confirmation"
                  type="password"
                  autocomplete="new-password"
                  minlength="14"
                  maxlength="128"
                  required
                />
              </label>
              <button type="submit" disabled={busy()}>
                Reset password
              </button>
            </form>
          </Show>
          <nav class="account-links" aria-label="Account help">
            <a href="/sign-in">Return to sign in</a>
            <a href="/forgot-password">Request another reset link</a>
          </nav>
        </Match>
      </Switch>
      <Show when={notice() && !reset()}>
        <p class="notice" role="status">
          {notice()}
        </p>
      </Show>
      <Show when={error()}>
        <p role="alert">{error()}</p>
      </Show>
      <p class="hint">Personal Branespace works locally without a braneID account. <a href={props.getStarted}>Install Branespace</a>.</p>
    </>
  );
}
