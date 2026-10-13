import { APIError } from 'better-auth/api';
import { address, deliver, message, type EmailBinding } from '@branespace/transactional-email';
import type { EnrollmentStore } from './store.ts';
export interface EnrollmentConfiguration {
  from: string;
  mail: EmailBinding;
  store: EnrollmentStore;
  background(task: Promise<unknown>): void;
  clientAddress(request?: Request): string;
}
async function digest(value: string) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('');
}
export function enrollmentService(config: EnrollmentConfiguration, issuer: string) {
  address(config.from);
  const paths = new Set(['/sign-up/email', '/send-verification-email', '/request-password-reset']);
  return {
    async before(path: string, body: Record<string, unknown> | undefined, request?: Request) {
      if (!paths.has(path)) return;
      const email = typeof body?.email === 'string' ? body.email.toLowerCase() : '';
      if (email.length > 254 || (typeof body?.name === 'string' && body.name.length > 128))
        throw new APIError('BAD_REQUEST', { message: 'Invalid account details' });
      const allowed = await config.store.admit([
        { key: 'ip:' + (await digest(config.clientAddress(request))), seconds: 600, max: 10 },
        { key: 'recipient:' + (await digest(email)), seconds: 60, max: 1 },
        { key: 'daily:' + (await digest(email)), seconds: 86400, max: 10 },
        { key: 'deployment', seconds: 86400, max: 500 },
      ]);
      if (!allowed)
        throw new APIError('TOO_MANY_REQUESTS', {
          message: 'Please wait before requesting another email',
        });
      config.background(config.store.clean().catch(() => undefined));
    },
    async send(
      purpose: 'verification' | 'password-reset',
      data: { user: { id: string; email: string }; url: string },
    ) {
      const action = new URL(data.url);
      if (action.origin !== issuer || !action.pathname.startsWith('/api/auth/'))
        throw new Error('Invalid authentication mail');
      const id = await config.store.begin(purpose, data.user.id);
      const verification = purpose === 'verification';
      const outcome = await deliver(
        config.mail,
        message(
          config.from,
          data.user.email,
          verification ? 'Verify your braneID email' : 'Reset your braneID password',
          verification
            ? [
                'Confirm this email address to finish creating or verifying your braneID.',
                'The verification link expires in one hour. If you did not request it, you can ignore this message.',
              ]
            : [
                'A password reset was requested for your braneID.',
                'The reset link expires in 15 minutes. If you did not request it, you can ignore this message.',
              ],
          { label: verification ? 'Verify email address' : 'Reset password', url: data.url },
        ),
      );
      await config.store.finish(
        id,
        outcome.state,
        outcome.state === 'accepted' ? outcome.messageId : outcome.code,
      );
    },
  };
}
