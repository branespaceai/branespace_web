import { address } from '@branespace/transactional-email';
import * as oauth from 'oauth4webapi';
import type { IdentityConfig } from './config';
import { now } from './config';

export { generateRandomState as randomSecret } from 'oauth4webapi';

export async function digest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// The protocol library owns PKCE, JWT parsing, claim validation and signatures.
// This transport additionally pins network authority and bounds every response.
function transport(
  config: IdentityConfig,
): oauth.HttpRequestOptions<'GET' | 'POST', URLSearchParams | undefined> {
  return {
    signal: () => AbortSignal.timeout(10_000),
    [oauth.customFetch]: async (url, options) => {
      const target = new URL(url);
      if (target.origin !== config.issuer || target.username || target.password || target.hash)
        throw new Error('Untrusted identity endpoint.');
      const response = await fetch(url, { ...options, redirect: 'manual' });
      if (response.status >= 300 && response.status < 400)
        throw new Error('Identity redirects are unavailable.');
      const reader = response.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (reader)
        while (true) {
          const item = await reader.read();
          if (item.done) break;
          size += item.value.byteLength;
          if (size > 131_072) {
            await reader.cancel();
            throw new Error('Identity response exceeds the bound.');
          }
          chunks.push(item.value);
        }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return new Response(bytes, { status: response.status, headers: response.headers });
    },
  };
}

async function server(config: IdentityConfig) {
  const options = transport(config);
  const issuer = new URL(config.issuer);
  const metadata = await oauth.processDiscoveryResponse(
    issuer,
    await oauth.discoveryRequest(issuer, options),
  );
  for (const value of [
    metadata.authorization_endpoint,
    metadata.token_endpoint,
    metadata.jwks_uri,
    ...(config.emailScope ? [metadata.userinfo_endpoint] : []),
  ]) {
    if (!value || new URL(value).origin !== config.issuer)
      throw new Error('Untrusted identity metadata.');
  }
  if (
    !metadata.code_challenge_methods_supported?.includes('S256') ||
    !metadata.id_token_signing_alg_values_supported?.includes('ES256') ||
    !metadata.token_endpoint_auth_methods_supported?.includes('client_secret_post')
  )
    throw new Error('Identity profile unavailable.');
  const client: oauth.Client = {
    client_id: config.clientId,
    id_token_signed_response_alg: 'ES256',
    [oauth.clockTolerance]: 0,
  };
  return { metadata, client, options };
}

export async function beginLogin(config: IdentityConfig) {
  const { metadata } = await server(config);
  const verifier = oauth.generateRandomCodeVerifier();
  const state = oauth.generateRandomState();
  const nonce = oauth.generateRandomNonce();
  const authorization = new URL(metadata.authorization_endpoint!);
  authorization.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.callback,
    response_type: 'code',
    scope: config.emailScope ? 'openid email' : 'openid',
    code_challenge_method: 'S256',
    code_challenge: await oauth.calculatePKCECodeChallenge(verifier),
    state,
    nonce,
  }).toString();
  return { authorization: authorization.href, verifier, state, nonce };
}

export async function completeLogin(
  config: IdentityConfig,
  callback: URL,
  pending: { state: string; verifier: string; nonce: string },
) {
  const { metadata, client, options } = await server(config);
  const parameters = oauth.validateAuthResponse(metadata, client, callback, pending.state);
  const response = await oauth.authorizationCodeGrantRequest(
    metadata,
    client,
    oauth.ClientSecretPost(config.clientSecret),
    parameters,
    config.callback,
    pending.verifier,
    options,
  );
  const tokens = await oauth.processAuthorizationCodeResponse(metadata, client, response, {
    expectedNonce: pending.nonce,
    requireIdToken: true,
  });
  await oauth.validateApplicationLevelSignature(metadata, response, options);
  const claims = oauth.getValidatedIdTokenClaims(tokens)!;
  const current = now();
  if (
    !claims.sub ||
    claims.sub.length > 255 ||
    claims.iss !== config.issuer ||
    claims.aud !== config.clientId ||
    !Number.isSafeInteger(claims.iat) ||
    !Number.isSafeInteger(claims.exp) ||
    claims.iat > current ||
    current - claims.iat > 300 ||
    claims.exp <= current ||
    tokens.refresh_token ||
    (tokens.scope &&
      tokens.scope.split(' ').sort().join(' ') !== (config.emailScope ? 'email openid' : 'openid'))
  )
    throw new Error('Identity proof unavailable.');
  // OIDC code-flow scope claims are delivered by UserInfo. Bind them to the
  // already verified ID-token subject and pinned issuer transport.
  let email: string | null = null;
  if (config.emailScope) {
    const information = await oauth.processUserInfoResponse(
      metadata,
      client,
      claims.sub,
      await oauth.userInfoRequest(metadata, client, tokens.access_token, options),
    );
    if (information.email_verified === true) email = address(information.email);
  }
  // Tokens are discarded after this callback, never retained as Registry credentials.
  return { issuer: claims.iss, subject: claims.sub, email };
}
