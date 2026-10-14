import type { Identity, IdentityConfiguration } from './config.ts';

export interface ClientInput {
  client_name: string;
  redirect_uris: string[];
  purpose?: 'identity' | 'core';
  contact_email?: boolean;
}

export interface CreatedClientCredentials {
  clientId: string;
  clientSecret?: string | null;
}

export async function registerClient(
  operator: Identity,
  headers: Headers,
  config: IdentityConfiguration,
  input: ClientInput,
  retainCreated?: (value: CreatedClientCredentials) => Promise<void>,
) {
  const purpose = input.purpose ?? 'identity';
  if (
    input.contact_email !== undefined &&
    (typeof input.contact_email !== 'boolean' || purpose !== 'identity')
  )
    throw new Error('Contact email requires an explicit identity client');
  if (purpose !== 'identity' && purpose !== 'core') throw new Error('Unknown client purpose.');
  if (purpose === 'core' && !config.coreResource)
    throw new Error('Core resource is not configured.');
  const result = await operator.api.adminCreateOAuthClient({
    headers,
    body: {
      client_name: input.client_name,
      redirect_uris: input.redirect_uris,
      application_type: purpose === 'core' ? 'native' : 'web',
      token_endpoint_auth_method: purpose === 'core' ? 'none' : 'client_secret_post',
      scope:
        purpose === 'core'
          ? 'openid branespace:connect'
          : input.contact_email
            ? 'openid email'
            : 'openid',
      grant_types: ['authorization_code'],
      response_types: ['code'],
      require_pkce: true,
      skip_consent: false,
      enable_end_session: true,
    },
  });
  // The operator must retain the only issued secret before later resource calls
  // or sign-out can fail. Ordinary library callers may supply their own custody.
  await retainCreated?.({ clientId: result.client_id, clientSecret: result.client_secret });
  if (purpose === 'core') {
    const identifier = config.coreResource!;
    const resources = await operator.api.adminListOAuthResources({ headers });
    if (!resources.some((resource) => resource.identifier === identifier)) {
      await operator.api.adminCreateOAuthResource({
        headers,
        body: {
          identifier,
          name: 'Core workspace API',
          accessTokenTtl: 300,
          signingAlgorithm: 'ES256',
          allowedScopes: ['openid', 'profile', 'email', 'branespace:connect'],
        },
      });
    }
    await operator.api.adminLinkClientResource({
      headers,
      params: { identifier, client_id: result.client_id },
    });
  }
  return result;
}
