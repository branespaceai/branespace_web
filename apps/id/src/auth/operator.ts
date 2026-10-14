import { betterAuth } from 'better-auth';
import { identityOptions, type IdentityConfiguration } from './config.ts';
import { registerClient, type CreatedClientCredentials } from './client-registration.ts';

import { repairClient, type ClientRepairInput } from './client-recovery.ts';

export type OperatorCommand =
  | 'create-account'
  | 'create-client'
  | 'recover-account'
  | 'repair-client';
export interface AccountInput {
  name?: string;
  email: string;
  password?: string;
  newPassword?: string;
}

// Deployment operators hold independently provisioned database authority. This
// function is never exported through an HTTP route or an ordinary user session.
export async function operateIdentity(
  config: IdentityConfiguration,
  command: OperatorCommand,
  account: AccountInput,
  client?: Parameters<typeof registerClient>[3],
  retainCreated?: (value: CreatedClientCredentials) => Promise<void>,
) {
  let resetToken: string | undefined;
  const auth = betterAuth(
    identityOptions(config, true, async ({ token }) => {
      resetToken = token;
    }),
  );
  try {
    if (command === 'create-account') {
      const result = await auth.api.signUpEmail({
        body: {
          name: account.name!,
          email: account.email,
          password: account.password!,
        },
      });
      return { accountId: result.user.id };
    }
    if (command === 'recover-account') {
      await auth.api.requestPasswordReset({ body: { email: account.email } });
      if (!resetToken) throw new Error('Recovery unavailable.');
      await auth.api.resetPassword({
        body: { token: resetToken, newPassword: account.newPassword! },
      });
      return { recovered: true };
    }
    if (!client) throw new Error('Client input required.');
    const session = await auth.api.signInEmail({
      body: { email: account.email, password: account.password! },
      returnHeaders: true,
    });
    const headers = new Headers({
      cookie: session.headers
        .getSetCookie()
        .map((value) => value.split(';')[0])
        .join('; '),
    });
    try {
      if (command === 'repair-client' && !retainCreated)
        throw new Error('Client credential custody required.');
      const result =
        command === 'repair-client'
          ? await repairClient(auth, headers, config, client as ClientRepairInput, retainCreated!)
          : await registerClient(auth, headers, config, client, retainCreated);
      return { clientId: result.client_id, clientSecret: result.client_secret };
    } finally {
      await auth.api.signOut({ headers });
    }
  } finally {
    resetToken = undefined;
  }
}

// Change only contact scope on an existing operator-owned confidential identity client.
export async function enableClientEmail(
  config: IdentityConfiguration,
  account: AccountInput,
  input: { client_id: string; redirect_uri: string },
) {
  const auth = betterAuth(identityOptions(config, true));
  const session = await auth.api.signInEmail({
    body: { email: account.email, password: account.password! },
    returnHeaders: true,
  });
  const headers = new Headers({
    cookie: session.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; '),
  });
  try {
    const context = await auth.$context;
    const where = [{ field: 'clientId', value: input.client_id }];
    const client = await context.adapter.findOne<Record<string, unknown>>({
      model: 'oauthClient',
      where,
    });
    if (
      !client ||
      client.userId !== session.response.user.id ||
      client.disabled === true ||
      client.applicationType !== 'web' ||
      client.tokenEndpointAuthMethod !== 'client_secret_post' ||
      client.skipConsent === true ||
      client.requirePKCE !== true ||
      JSON.stringify(client.redirectUris) !== JSON.stringify([input.redirect_uri]) ||
      !Array.isArray(client.scopes) ||
      !['openid', 'email openid'].includes([...client.scopes].sort().join(' '))
    )
      throw new Error('Client email change not admitted');
    await auth.api.adminUpdateOAuthClient({
      headers,
      body: { client_id: input.client_id, update: { scope: 'openid email' } },
    });
    const updated = await context.adapter.findOne<Record<string, unknown>>({
      model: 'oauthClient',
      where,
    });
    if (!Array.isArray(updated?.scopes) || [...updated.scopes].sort().join(' ') !== 'email openid')
      throw new Error('Client email scope unconfirmed');
    return { clientEmailEnabled: true };
  } finally {
    await auth.api.signOut({ headers });
  }
}
