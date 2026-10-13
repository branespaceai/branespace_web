import { useLocation } from '@solidjs/router';
import { createContext, createEffect, createResource, onCleanup, onMount, useContext } from 'solid-js';
import type { JSX, Resource } from 'solid-js';
import { readAccountSession, type AccountState } from '../api/account';

const AccountSessionContext = createContext<Resource<AccountState>>();

export function AccountSessionProvider(props: { children: JSX.Element }) {
  const location = useLocation();
  const [session, { refetch }] = createResource(() => location.pathname, () => readAccountSession());
  createEffect(() => {
    const current = session();
    if (current?.status !== 'authenticated') return;
    const timer = window.setTimeout(() => void refetch(), Math.max(0, current.expiresAt * 1000 - Date.now()) + 50);
    onCleanup(() => window.clearTimeout(timer));
  });
  onMount(() => {
    const refresh = () => void refetch();
    window.addEventListener('focus', refresh);
    onCleanup(() => window.removeEventListener('focus', refresh));
  });
  return <AccountSessionContext.Provider value={session}>{props.children}</AccountSessionContext.Provider>;
}

export function useAccountSession() {
  const session = useContext(AccountSessionContext);
  if (!session) throw new Error('Registry account session provider is missing.');
  return session;
}
