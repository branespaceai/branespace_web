export type AccountState =
  | { status: 'unavailable' }
  | { status: 'disabled' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; expiresAt: number };

export async function readAccountSession(transport: typeof fetch = fetch): Promise<AccountState> {
  try {
    const response = await transport('/api/account/session', { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) return { status: 'unavailable' };
    const result = await response.json();
    if (result.enabled === false && result.authenticated === false) return { status: 'disabled' };
    if (result.enabled === true && result.authenticated === false) return { status: 'anonymous' };
    if (result.enabled === true && result.authenticated === true && Number.isSafeInteger(result.expiresAt)) {
      return result.expiresAt > Math.floor(Date.now() / 1000)
        ? { status: 'authenticated', expiresAt: result.expiresAt } : { status: 'anonymous' };
    }
  } catch { /* A failed provider path is a rendered state, never a thrown Solid resource. */ }
  return { status: 'unavailable' };
}
