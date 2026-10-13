import type { RegistryEnv } from '../worker/env';

export interface IdentityConfig {
  origin: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  callback: string;
  emailScope: boolean;
}

export function identityConfig(env: RegistryEnv): IdentityConfig {
  const origin = new URL(env.REGISTRY_ORIGIN ?? '');
  const issuer = new URL(env.REGISTRY_ID_ISSUER ?? '');
  for (const value of [origin, issuer]) {
    if (
      value.protocol !== 'https:' ||
      value.username ||
      value.password ||
      value.search ||
      value.hash ||
      value.pathname !== '/' ||
      ['localhost', '127.0.0.1', '[::1]'].includes(value.hostname)
    ) {
      throw new Error('Identity requires configured HTTPS origins.');
    }
  }
  if (
    issuer.origin !== env.REGISTRY_ID_ISSUER ||
    origin.origin !== env.REGISTRY_ORIGIN ||
    !env.REGISTRY_ID_CLIENT_ID ||
    !env.REGISTRY_ID_CLIENT_SECRET ||
    !env.REGISTRY_DB
  ) {
    throw new Error('Identity configuration is incomplete.');
  }
  if (env.REGISTRY_ID_EMAIL_SCOPE && env.REGISTRY_ID_EMAIL_SCOPE !== 'enabled')
    throw new Error('Unknown email scope configuration');
  return {
    emailScope: env.REGISTRY_ID_EMAIL_SCOPE === 'enabled',
    origin: origin.origin,
    issuer: issuer.origin,
    clientId: env.REGISTRY_ID_CLIENT_ID,
    clientSecret: env.REGISTRY_ID_CLIENT_SECRET,
    callback: `${origin.origin}/api/account/callback`,
  };
}

export const LOGIN_SECONDS = 300;
export const SESSION_SECONDS = 900;
export const now = () => Math.floor(Date.now() / 1000);
