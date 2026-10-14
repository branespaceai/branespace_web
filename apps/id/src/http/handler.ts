import {
  oauthProviderAuthServerMetadata,
  oauthProviderOpenIdConfigMetadata,
} from '@better-auth/oauth-provider';
import type { Identity } from '../auth/config.ts';

export function identityHandler(auth: Identity, assets?: (request: Request) => Promise<Response>) {
  const openid = oauthProviderOpenIdConfigMetadata(auth);
  const oauth = oauthProviderAuthServerMetadata(auth);
  return async (request: Request): Promise<Response> => {
    const path = new URL(request.url).pathname;
    let response: Response;
    if (path === '/.well-known/openid-configuration') response = await openid(request);
    else if (path === '/.well-known/oauth-authorization-server') response = await oauth(request);
    else if (path.startsWith('/api/auth/')) response = await auth.handler(request);
    else if (path === '/api/enrollment' && request.method === 'GET')
      response = Response.json({
        enabled: !!auth.options.emailAndPassword?.requireEmailVerification,
      });
    else if (path === '/health') response = Response.json({ service: 'braneID', status: 'alive' });
    else response = assets ? await assets(request) : new Response('Not found', { status: 404 });
    if (
      ['/.well-known/openid-configuration', '/.well-known/oauth-authorization-server'].includes(
        path,
      ) &&
      response.ok &&
      request.method !== 'HEAD'
    ) {
      const metadata = (await response.json()) as Record<string, unknown>;
      const metadataHeaders = new Headers(response.headers);
      metadataHeaders.delete('content-length');
      response = Response.json(
        { ...metadata, claims_parameter_supported: false },
        { status: response.status, headers: metadataHeaders },
      );
    }
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  };
}
