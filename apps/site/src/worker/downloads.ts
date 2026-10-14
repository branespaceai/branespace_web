/** Read-only delivery of explicitly mapped application bytes. Not a release signer. */
export interface DownloadFile {
  path: string;
  sha256: string;
  size: number;
}

interface DownloadObject {
  size: number;
  checksums: { sha256?: ArrayBuffer };
  body?: ReadableStream<Uint8Array>;
}

export interface DownloadEnvironment {
  APPLICATION_DOWNLOADS?: string;
  APPLICATION_RELEASES?: {
    get(key: string): Promise<DownloadObject | null>;
    head(key: string): Promise<DownloadObject | null>;
  };
}

const VERSION = '[0-9]{1,4}\\.[0-9]{1,4}\\.[0-9]{1,4}(?:(?:a|b|rc)[1-9][0-9]{0,3})?';
const OS_VERSION = '[0-9]{1,3}\\.[0-9]{1,3}(?:\\.[0-9]{1,3})?';
const RELEASE_PATH = new RegExp(`^/downloads/${VERSION}/macos-${OS_VERSION}/(?:arm64|x86_64)/[1-9][0-9]{0,3}/(?:Branespace\\.dmg|install\\.sh)$`);

export function isDownloadPath(path: string): boolean {
  return path === '/downloads' || path.startsWith('/downloads/') ||
    path === '/install' || path.startsWith('/install/') ||
    ['/install.sh', '/script.sh', '/install.ps1'].includes(path);
}

function manifest(raw: string | undefined): Map<string, DownloadFile> {
  if (raw === undefined) return new Map();
  if (raw.length > 65536) throw new Error('Download manifest exceeds its bound.');
  const value = JSON.parse(raw);
  if (!value || value.schemaVersion !== 1 || !Array.isArray(value.files) ||
      value.files.length > 256 || Object.keys(value).sort().join() !== 'files,schemaVersion') {
    throw new Error('Invalid download manifest.');
  }
  const files = new Map<string, DownloadFile>();
  for (const file of value.files) {
    if (!file || Object.keys(file).sort().join() !== 'path,sha256,size' ||
        typeof file.path !== 'string' || !RELEASE_PATH.test(file.path) ||
        typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256) ||
        !Number.isSafeInteger(file.size) || file.size < 1 || file.size > 2 * 1024 ** 3 ||
        files.has(file.path)) {
      throw new Error('Invalid or repeated download coordinate.');
    }
    files.set(file.path, file);
  }
  return files;
}

function failure(request: Request, status: number): Response {
  const message = status === 404 ? 'This download is not available.\n' :
    status === 405 ? 'Use GET or HEAD for downloads.\n' : 'This download is temporarily unavailable.\n';
  return new Response(request.method === 'HEAD' ? null : message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(status === 405 ? { Allow: 'GET, HEAD' } : {}),
    },
  });
}

export async function applicationDownload(request: Request, env: DownloadEnvironment): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return failure(request, 405);
  const url = new URL(request.url);
  if (url.search) return failure(request, 404);
  let object: DownloadObject | null = null;
  try {
    const file = manifest(env.APPLICATION_DOWNLOADS).get(url.pathname);
    if (!file) return failure(request, 404);
    if (!env.APPLICATION_RELEASES) return failure(request, 503);
    const key = `sha256/${file.sha256}`;
    object = await env.APPLICATION_RELEASES[request.method === 'HEAD' ? 'head' : 'get'](key);
    const checksum = object?.checksums.sha256;
    // R2 validates this stored checksum on upload. Never buffer the image in a Worker.
    const hex = checksum && Array.from(new Uint8Array(checksum), byte => byte.toString(16).padStart(2, '0')).join('');
    if (!object || object.size !== file.size || hex !== file.sha256 ||
        (request.method === 'GET' && !object.body)) {
      await object?.body?.cancel();
      return failure(request, 503);
    }
    const installer = file.path.endsWith('/install.sh');
    return new Response(request.method === 'HEAD' ? null : object.body, {
      headers: {
        'Content-Type': installer ? 'text/plain; charset=utf-8' : 'application/x-apple-diskimage',
        'Content-Disposition': `attachment; filename="${installer ? 'install.sh' : 'Branespace.dmg'}"`,
        'Content-Length': String(file.size),
        'Cache-Control': 'public, max-age=31536000, immutable, no-transform',
        'ETag': `"sha256:${file.sha256}"`,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
        // The first bootstrap consumes complete HTTP 200 responses. No resume claim.
        'Accept-Ranges': 'none',
      },
    });
  } catch {
    try { await object?.body?.cancel(); } catch { /* May already be closed. */ }
    return failure(request, 503);
  }
}
