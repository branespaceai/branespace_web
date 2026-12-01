/** Public Python distributions built from the same Core 0.1.0 source. */
export const CORE_RELEASE_PATH = '/releases/core/0.1.0/';
export const CORE_FILES = {
  wheel: {
    name: 'branespace-0.1.0-py3-none-any.whl', size: 10507808,
    sha256: '26ebd6c50d338d98faf07c2a30a76af95d15a0a17354de53c43e604573b57196',
    type: 'application/octet-stream',
  },
  source: {
    name: 'branespace-0.1.0.tar.gz', size: 7803266,
    sha256: 'a446342158f4325ed675da501537af3a873e86672999477e62a1bdc0c25677a8',
    type: 'application/gzip',
  },
} as const;

export async function publishedCoreRelease(fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const results = await Promise.all(Object.values(CORE_FILES).map(async file => {
      const reply = await fetcher(CORE_RELEASE_PATH + file.name, {
        method: 'HEAD', credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
      });
      return reply.status === 200 && reply.headers.get('Content-Type') === file.type &&
        reply.headers.get('Content-Length') === String(file.size) &&
        reply.headers.get('ETag') === '"sha256:' + file.sha256 + '"';
    }));
    return results.every(Boolean);
  } catch {
    return false;
  }
}
