import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { jwt } from 'better-auth/plugins';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { oauthProvider } from '@better-auth/oauth-provider';
import { enrollmentService, type EnrollmentConfiguration } from '../enrollment/service.ts';
import { identitySecrets, type IdentitySecrets } from './secrets.ts';

export interface IdentityConfiguration extends IdentitySecrets {
  issuer: string;
  database: BetterAuthOptions['database'];
  coreResource?: string;
  enrollment?: EnrollmentConfiguration;
}

export function validateIssuer(value: string): string {
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  ) {
    throw new Error('ID issuer must be an HTTPS origin (HTTP is allowed only on loopback).');
  }
  return url.origin;
}

export function identityOptions(
  config: IdentityConfiguration,
  operator = false,
  resetDelivery?: (data: { token: string }) => Promise<void>,
) {
  const issuer = validateIssuer(config.issuer);
  const secrets = identitySecrets(config);
  const enrollment =
    !operator && config.enrollment ? enrollmentService(config.enrollment, issuer) : undefined;
  const background = (task: Promise<unknown>) =>
    config.enrollment!.background(task.catch(() => undefined));
  const scopes = config.coreResource
    ? ['openid', 'profile', 'email', 'branespace:connect']
    : ['openid', 'profile', 'email'];
  return {
    appName: 'braneID',
    baseURL: issuer,
    basePath: '/api/auth',
    ...secrets,
    database: config.database,
    trustedOrigins: [issuer],
    telemetry: { enabled: false },
    // This first consent screen supports named scopes, not arbitrary OIDC claims.
    // Better Auth supplies parsed GET query/POST body and verifies signed query
    // continuations. Reject unsupported claims before any login or grant occurs.
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        await enrollment?.before(ctx.path, ctx.body, ctx.request);
        const oauthQuery = ctx.body?.oauth_query;
        if (
          Object.hasOwn(ctx.query ?? {}, 'claims') ||
          Object.hasOwn(ctx.body ?? {}, 'claims') ||
          (typeof oauthQuery === 'string' && new URLSearchParams(oauthQuery).has('claims'))
        ) {
          throw new APIError('BAD_REQUEST', {
            code: 'UNSUPPORTED_CLAIMS_REQUEST',
            message: 'This identity deployment supports scope-based consent only.',
          });
        }
      }),
    },
    logger: { disabled: true },
    emailAndPassword: {
      enabled: true,
      disableSignUp: !operator && !enrollment,
      minPasswordLength: 14,
      maxPasswordLength: 128,
      autoSignIn: false,
      requireEmailVerification: !!enrollment,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 900,
      sendResetPassword: operator
        ? resetDelivery
        : enrollment
          ? async (data) => {
              background(enrollment.send('password-reset', data));
            }
          : undefined,
    },
    emailVerification: enrollment
      ? {
          sendOnSignUp: true,
          sendOnSignIn: false,
          autoSignInAfterVerification: false,
          expiresIn: 3600,
          sendVerificationEmail: async (data) => {
            background(enrollment.send('verification', data));
          },
        }
      : undefined,
    account: { accountLinking: { enabled: false } },
    session: { expiresIn: 60 * 60 * 8, updateAge: 60 * 60, cookieCache: { enabled: false } },
    advanced: {
      useSecureCookies: issuer.startsWith('https:'),
      crossSubDomainCookies: { enabled: false },
    },
    disabledPaths: [
      '/token',
      ...(!enrollment
        ? [
            '/sign-up/email',
            '/request-password-reset',
            '/reset-password',
            '/send-verification-email',
            '/verify-email',
          ]
        : []),
    ],
    plugins: [
      jwt({
        jwt: { issuer },
        disableSettingJwtHeader: true,
        jwks: {
          keyPairConfig: { alg: 'ES256' },
          disablePrivateKeyEncryption: false,
          // Better Auth owns key creation/rotation; retain verification overlap
          // beyond the longest issued token (ID tokens: 10 hours; access: 5 minutes).
          rotationInterval: 30 * 24 * 60 * 60,
          gracePeriod: 30 * 24 * 60 * 60,
        },
      }),
      oauthProvider({
        loginPage: '/sign-in',
        consentPage: '/consent',
        scopes,
        enforcePerClientResources: true,
        grantTypes: ['authorization_code'],
        storeClientSecret: 'hashed',
        storeTokens: 'hashed',
        allowDynamicClientRegistration: false,
        allowUnauthenticatedClientRegistration: false,
        clientPrivileges: async () => operator,
        resourcePrivileges: async () => operator,
        codeExpiresIn: 60,
        accessTokenExpiresIn: 300,
      }),
    ],
  } satisfies BetterAuthOptions;
}

export function createIdentity(config: IdentityConfiguration) {
  return betterAuth(identityOptions(config));
}
export type Identity = ReturnType<typeof createIdentity>;
