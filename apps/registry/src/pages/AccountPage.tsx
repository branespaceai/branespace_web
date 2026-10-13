import { A } from '@solidjs/router';
import { Show } from 'solid-js';
import { usePageMeta } from '../lib/meta';
import { useAccountSession } from '../components/AccountSession';

export function AccountPage() {
  usePageMeta(() => ({ title: 'braneID — branespace', description: 'Optional braneID sign-in for the registry.' }));
  const session = useAccountSession();
  return (
    <section class="content-page page-width narrow-page">
      <p class="eyebrow">Optional identity</p>
      <h1>Your registry account.</h1>
      <p class="page-lead">Browse plugins without an account. Sign in with braneID to publish plugins and manage your Registry profile. If you are new here, choose “Create an account” on the sign-in page and verify your email first.</p>
      <Show when={session.loading}><p role="status">Checking your session…</p></Show>
      <Show when={session()?.status === 'unavailable'}><p role="alert">Registry sign-in is temporarily unavailable. Please try again.</p></Show>
      <Show when={session()?.status === 'authenticated'} fallback={
        <Show when={session()?.status === 'anonymous'} fallback={<Show when={session()?.status === 'disabled'}><p>Sign-in is not configured for this registry.</p></Show>}>
          <form action="/api/account/login" method="post"><button class="primary-button" type="submit">Sign in with braneID</button></form>
        </Show>
      }>
        <p role="status">You are signed in to this registry.</p>
        <p>This session expires after 15 minutes. Signing out here ends this registry session.</p>
        <form action="/api/account/logout" method="post"><button class="secondary-button" type="submit">Sign out</button></form>
      </Show>
      <div class="notice"><strong>Publish with your braneID.</strong><p><A href="/publish">Open the contributor portal</A> to create a publisher profile and submit a plugin. Publisher ownership and reviewer access are separate Registry permissions.</p></div>
      <p><A href="/plugins">Browse plugins →</A></p>
    </section>
  );
}
