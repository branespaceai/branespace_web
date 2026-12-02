import comingSoon from './coming-soon.html';
import { CORE_FILES, CORE_RELEASE_PATH } from '../lib/coreRelease';
import { applicationDownload, isDownloadPath } from './downloads';
import { chocolateyAvailability, homebrewAvailability, publicInstaller, type InstallerEnvironment } from './installers';

export interface SiteEnvironment extends InstallerEnvironment {
  ASSETS: { fetch(request: Request): Promise<Response> };
  SITE_MODE?: string;
}

const OPERATIONAL_PREFIXES = ['/api', '/oauth', '/.well-known'];

function isDocumentRequest(request: Request, pathname: string): boolean {
  return pathname === '/' || pathname === '/index.html' ||
    request.headers.get('Sec-Fetch-Mode') === 'navigate' ||
    (request.headers.get('Accept') ?? '').split(',').some(value =>
      value.trim().split(';')[0] === 'text/html');
}

function textResponse(request: Request, text: string, status: number): Response {
  return new Response(request.method === 'HEAD' ? null : text, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(status === 405 ? { Allow: 'GET, HEAD' } : {}),
    },
  });
}

function withoutDocumentCache(response: Response): Response {
  if (!response.headers.get('Content-Type')?.includes('text/html')) return response;
  const result = new Response(response.body, response);
  // A browser must ask the Worker again after a launch or rollback.
  result.headers.set('Cache-Control', 'no-store');
  return result;
}

export default {
  async fetch(request: Request, env: SiteEnvironment): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/releases' || url.pathname.startsWith('/releases/')) {
      const file = Object.values(CORE_FILES).find(item => CORE_RELEASE_PATH + item.name === url.pathname);
      if (!file || env.SITE_MODE !== 'live') return textResponse(request, 'Not found', 404);
      if (request.method !== 'GET' && request.method !== 'HEAD') return textResponse(request, 'Method not allowed', 405);
      const asset = await env.ASSETS.fetch(new Request(url.origin + url.pathname, { method: request.method }));
      if (asset.status !== 200 || asset.headers.get('Content-Type')?.includes('text/html') ||
          (asset.headers.has('Content-Length') && asset.headers.get('Content-Length') !== String(file.size))) {
        await asset.body?.cancel();
        return textResponse(request, 'Release file unavailable', asset.status === 404 ? 404 : 503);
      }
      let bytes: ArrayBuffer | null = null;
      if (request.method === 'GET') {
        bytes = await asset.arrayBuffer();
        if (bytes.byteLength !== file.size) return textResponse(request, 'Release file unavailable', 503);
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        if (Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') !== file.sha256) {
          return textResponse(request, 'Release file unavailable', 503);
        }
      }
      return new Response(bytes, { headers: {
        'Content-Type': file.type, 'Content-Length': String(file.size), 'ETag': '"sha256:' + file.sha256 + '"',
        'Content-Disposition': 'attachment; filename="' + file.name + '"',
        'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
      } });
    }
    if (url.pathname === '/install/chocolatey') return chocolateyAvailability(request, env);
    if (url.pathname === '/install/homebrew') return homebrewAvailability(request, env);
    // Downloads never pass through presentation gates or the HTML fallback.
    if (url.pathname === '/install.sh' || url.pathname === '/install.ps1') return publicInstaller(request, env);
    if (isDownloadPath(url.pathname)) return applicationDownload(request, env);
    // Operational routes are independent of the public presentation. The
    // current site hosts OAuth metadata as an asset; future API handlers belong
    // before this gate. Unknown operational paths remain real 404s.
    if (OPERATIONAL_PREFIXES.some(prefix =>
      url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))) {
      return env.ASSETS.fetch(request);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return textResponse(request, 'Method not allowed', 405);
    }

    // Only the explicit value "live" publishes the full presentation.
    if (env.SITE_MODE !== 'live') {
      if (!isDocumentRequest(request, url.pathname)) {
        return textResponse(request, 'Not found', 404);
      }
      return new Response(request.method === 'HEAD' ? null : comingSoon, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
          'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        },
      });
    }

    let response = await env.ASSETS.fetch(request);
    if (response.status === 404 && isDocumentRequest(request, url.pathname)) {
      // SPA fallback is limited to page navigation. API, metadata, and missing
      // asset requests must never receive the application's index.html.
      url.pathname = '/';
      url.search = '';
      response = await env.ASSETS.fetch(new Request(url, request));
    }
    return withoutDocumentCache(response);
  },
};
