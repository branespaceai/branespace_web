import type { Identity, IdentityConfiguration } from './config.ts';
import type { ClientInput, CreatedClientCredentials } from './client-registration.ts';

export interface ClientRepairInput extends ClientInput { client_id: string; purpose: 'identity' | 'core' }

// Independently authorized deployment operator, before reopening restore maintenance.
// The caller checks the open, target-bound recovery window and current-client evidence.
export async function repairClient(operator: Identity, headers: Headers, config: IdentityConfiguration,
  input: ClientRepairInput, retain: (value: CreatedClientCredentials) => Promise<void>) {
  if (!input.client_id || !['identity', 'core'].includes(input.purpose)) throw new Error('Explicit client repair required.');
  const context = await operator.$context;
  const adapter = context.adapter;
  const client = await adapter.findOne<Record<string, unknown>>({ model: 'oauthClient', where: [{ field: 'clientId', value: input.client_id }] });
  const session = await operator.api.getSession({ headers });
  const core = input.purpose === 'core';
  if (!client || client.disabled !== true || !session || client.userId !== session.user.id
    || client.tokenEndpointAuthMethod !== (core ? 'none' : 'client_secret_post')
    || client.applicationType !== (core ? 'native' : 'web')
    || (client.subjectType != null && client.subjectType !== 'public')) throw new Error('Client repair is not admitted.');
  if (core) {
    if (!config.coreResource) throw new Error('Current Core resource required.');
    const resource = await operator.api.adminGetOAuthResource({ headers, params: { identifier: config.coreResource } });
    // A client repair cannot silently repair or reopen shared resource policy.
    if (resource.disabled !== false) throw new Error('Current approved Core resource required.');
  }
  const links = await adapter.findMany<{ resourceId: string }>({ model: 'oauthClientResource',
    where: [{ field: 'clientId', value: input.client_id }], limit: 1_001 });
  if (links.length > 1_000) throw new Error('Client resource policy exceeds the repair profile.');
  await operator.api.adminUpdateOAuthClient({ headers, body: { client_id: input.client_id, update: {
    client_name: input.client_name, redirect_uris: input.redirect_uris,
    scope: core ? 'openid branespace:connect' : 'openid', application_type: core ? 'native' : 'web',
    grant_types: ['authorization_code'], response_types: ['code'], client_credentials_scopes: [],
    skip_consent: false, enable_end_session: true, dpop_bound_access_tokens: false,
  } } });
  // These nullable library fields have no clearing operation in its update API.
  // Retain stable IDs/ownership and the existing method; remove historical extras.
  await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: input.client_id }], update: {
    requirePKCE: true, clientDiscoveryId: null, jwks: null, jwksUri: null, referenceId: null,
    uri: null, icon: null, contacts: null, tos: null, policy: null, softwareId: null,
    softwareVersion: null, softwareStatement: null, postLogoutRedirectUris: null,
    backchannelLogoutUri: null, backchannelLogoutSessionRequired: false, metadata: null,
  } });
  for (const link of links) await operator.api.adminUnlinkClientResource({ headers,
    params: { identifier: link.resourceId, client_id: input.client_id } });
  if (core) await operator.api.adminLinkClientResource({ headers,
    params: { identifier: config.coreResource!, client_id: input.client_id } });
  for (const model of ['oauthAccessToken', 'oauthRefreshToken', 'oauthConsent']) {
    await adapter.deleteMany({ model, where: [{ field: 'clientId', value: input.client_id }] });
  }
  // All one-time attempts are retired during this continuing closed restore window.
  await adapter.deleteMany({ model: 'verification', where: [] });
  const credentials: CreatedClientCredentials = { clientId: input.client_id };
  if (!core) {
    const rotated = await operator.api.rotateClientSecret({ headers, body: { client_id: input.client_id } });
    if (typeof rotated.client_secret !== 'string' || !rotated.client_secret) throw new Error('Fresh client secret unavailable.');
    credentials.clientSecret = rotated.client_secret;
  }
  await retain(credentials);
  const enabled = await adapter.update<{ disabled: boolean }>({ model: 'oauthClient', where: [{ field: 'clientId', value: input.client_id }], update: { disabled: false } });
  if (!enabled || enabled.disabled !== false) throw new Error('Client activation unconfirmed.');
  return { client_id: input.client_id, client_secret: credentials.clientSecret };
}
