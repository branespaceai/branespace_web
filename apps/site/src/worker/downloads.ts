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
  APPLICATION_RELEASE_CHANNEL?: string;
  APPLICATION_RELEASES?: {
    get(key: string): Promise<DownloadObject | null>;
    head(key: string): Promise<DownloadObject | null>;
  };
}

const VERSION = '[0-9]{1,4}\\.[0-9]{1,4}\\.[0-9]{1,4}(?:(?:a|b|rc)[1-9][0-9]{0,3})?';
const OS_VERSION = '[0-9]{1,3}\\.[0-9]{1,3}(?:\\.[0-9]{1,3})?';
const RELEASE_PATH = new RegExp(`^/downloads/${VERSION}/macos-${OS_VERSION}/(?:arm64|x86_64)/[1-9][0-9]{0,3}/(?:Branespace\\.dmg|install\\.sh)$`);
const DIGEST = '[a-f0-9]{64}';

interface DeliveryFile extends DownloadFile {
  filename: string;
  contentType: string;
  immutable: boolean;
}

function coordinate(path: string, channel: string | undefined) {
  const details = (filename: string, contentType: string, immutable: boolean, digest?: string) =>
    ({ filename, contentType, immutable, digest });
  if (RELEASE_PATH.test(path)) {
    return path.endsWith('/install.sh') ? details('install.sh', 'text/plain; charset=utf-8', true) :
      details('Branespace.dmg', 'application/x-apple-diskimage', true);
  }
  const linux = /^\/downloads\/linux\/(staging|production)\/(.+)$/.exec(path);
  if (!linux || linux[1] !== channel || !linux[2]) return null;
  const relative = linux[2];
  if (relative === 'application-key.asc') return details('application-key.asc', 'application/pgp-keys', false);
  if (new RegExp(`^install/${VERSION}/(?:arm64|x86_64)/install\\.sh$`).test(relative)) {
    return details('install.sh', 'text/plain; charset=utf-8', true);
  }
  const apt = new RegExp(`^apt/(arm64|x86_64)/(?:pool/(${DIGEST})\\.deb|dists/${channel}/(?:(InRelease|Release)|main/binary-(arm64|amd64)/(Packages(?:\\.gz)?|by-hash/SHA256/(${DIGEST}))))$`).exec(relative);
  if (apt) {
    if (apt[4] && apt[4] !== (apt[1] === 'arm64' ? 'arm64' : 'amd64')) return null;
    if (apt[2]) return details(`${apt[2]}.deb`, 'application/vnd.debian.binary-package', true, apt[2]);
    if (apt[6]) return details(apt[6], 'application/octet-stream', true, apt[6]);
    const filename = apt[3] || apt[5];
    if (!filename) return null;
    return details(filename, filename.endsWith('.gz') ? 'application/gzip' : 'text/plain; charset=utf-8', false);
  }
  const rpm = new RegExp(`^dnf/(?:arm64|x86_64)/packages/(${DIGEST})\\.rpm$`).exec(relative);
  if (rpm?.[1]) return details(`${rpm[1]}.rpm`, 'application/x-rpm', true, rpm[1]);
  const dnf = new RegExp(`^dnf/(?:arm64|x86_64)/repodata/(repomd\\.xml(?:\\.asc)?|(${DIGEST})-(?:(?:primary|filelists|other)\\.xml\\.(?:gz|zst)|(?:primary|filelists|other)_db\\.sqlite\\.bz2))$`).exec(relative);
  const filename = dnf?.[1];
  if (!filename) return null;
  return details(filename, filename.endsWith('.asc') ? 'application/pgp-signature' :
    filename === 'repomd.xml' ? 'application/xml' : 'application/octet-stream', Boolean(dnf[2]), dnf[2]);
}

export function isDownloadPath(path: string): boolean {
  return path === '/downloads' || path.startsWith('/downloads/') ||
    path === '/install' || path.startsWith('/install/') ||
    ['/install.sh', '/script.sh', '/install.ps1'].includes(path);
}

export function parseDownloadManifest(raw: string | undefined, channel: string | undefined): Map<string, DeliveryFile> {
  if (raw === undefined) return new Map();
  if (raw.length > 65536) throw new Error('Download manifest exceeds its bound.');
  const value = JSON.parse(raw);
  if (!value || value.schemaVersion !== 1 || !Array.isArray(value.files) ||
      value.files.length > 256 || Object.keys(value).sort().join() !== 'files,schemaVersion') {
    throw new Error('Invalid download manifest.');
  }
  const files = new Map<string, DeliveryFile>();
  for (const file of value.files) {
    if (!file || Object.keys(file).sort().join() !== 'path,sha256,size' ||
        typeof file.path !== 'string' ||
        typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256) ||
        !Number.isSafeInteger(file.size) || file.size < 1 || file.size > 2 * 1024 ** 3 ||
        files.has(file.path)) {
      throw new Error('Invalid or repeated download coordinate.');
    }
    const delivery = coordinate(file.path, channel);
    if (!delivery || (delivery.digest && delivery.digest !== file.sha256)) {
      throw new Error('Download channel or content-addressed coordinate differs.');
    }
    files.set(file.path, { ...file, ...delivery });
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
    const file = parseDownloadManifest(env.APPLICATION_DOWNLOADS, env.APPLICATION_RELEASE_CHANNEL).get(url.pathname);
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
    return new Response(request.method === 'HEAD' ? null : object.body, {
      headers: {
        'Content-Type': file.contentType,
        'Content-Disposition': `attachment; filename="${file.filename}"`,
        'Content-Length': String(file.size),
        'Cache-Control': file.immutable ? 'public, max-age=31536000, immutable, no-transform' : 'no-store, no-transform',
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
