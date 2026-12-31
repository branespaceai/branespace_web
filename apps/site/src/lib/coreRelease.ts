/** The immutable URL identifies each build of the 0.1.0 Python distribution. */
const originalFiles = {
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

export const CORE_RELEASE_PATH = '/releases/core/0.1.0-hotfix.10/';
const hotfix7Files = {
  wheel: { ...originalFiles.wheel, size: 10266811,
    sha256: '368c93f75d7b933a636462a58e1f3f8b37ec201cef40927ca4fb08461abb890b' },
  source: { ...originalFiles.source, size: 7540511,
    sha256: '738acdbbc432f67699ca44adafe7107176767de385ef808c65e187981a55ca26' },
} as const;

const hotfix9Files = {
  wheel: { ...originalFiles.wheel, size: 10267156,
    sha256: '470ebf974fff0d3a49d8e80605e995be1e3c0df3fdc45e6757a6bbc2044c7087' },
  source: { ...originalFiles.source, size: 7540825,
    sha256: 'fafaac98d494ea9dc7519ed8bf6bd33cc86317798b76c201ae6574b756f15bbd' },
} as const;

export const CORE_FILES = {
  wheel: { ...originalFiles.wheel, size: 10269943,
    sha256: 'e5f89f7c2152f6a0f0c8ead6f1257405ce70c86c2979b36188d6246f971bd6bd' },
  source: { ...originalFiles.source, size: 7543367,
    sha256: 'a3e7170cc373c5b2564a0b8c3ba2404c79b5c2d21971f88adc4e995d176fbecd' },
} as const;

const releases = [
  { path: '/releases/core/0.1.0/', files: originalFiles },
  { path: '/releases/core/0.1.0-hotfix.1/', files: {
    wheel: { ...originalFiles.wheel, size: 10507786,
      sha256: 'bcd4d375a2eb971743487607b37b2ba9bce1947e8ec3eaf8781ad182f44d7f0f' },
    source: { ...originalFiles.source, size: 7803133,
      sha256: '668ffa15dfbba8f89a64a93c2f94035e5ac4cdb6820a2972c960897171b686b5' },
  } },
  { path: '/releases/core/0.1.0-hotfix.2/', files: {
    wheel: { ...originalFiles.wheel, size: 10514174,
      sha256: '5ec011cb2162dfc05d478edbf6b4158d6174290091ce2b411ef397708b397dcc' },
    source: { ...originalFiles.source, size: 7808745,
      sha256: '135f68b56b24f6984426e9682d0ee0c52f8ef33eb0d9217a0025120771866916' },
  } },
  { path: '/releases/core/0.1.0-hotfix.3/', files: {
    wheel: { ...originalFiles.wheel, size: 10537064,
      sha256: 'f7478b91f04c6d639df0bc44f11e47672c35e8e2e66e32ddd9162c5f9c63714d' },
    source: { ...originalFiles.source, size: 7826107,
      sha256: 'eaba34d38e85ded021f79972385ea65f123beeedb2258f7927753a2b398c1ff4' },
  } },
  { path: '/releases/core/0.1.0-hotfix.4/', files: {
    wheel: { ...originalFiles.wheel, size: 10537215,
      sha256: 'cd75b0688d50ad03e11d6b12a530b847d3540567cbcb5b6223b1189b04ee9532' },
    source: { ...originalFiles.source, size: 7826205,
      sha256: '9d5eb04c559dc5d3ffdfaece5d1b25fbca2bb3e2e0e66cde980c30a7b1dc2921' },
  } },
  { path: '/releases/core/0.1.0-hotfix.5/', files: {
    wheel: { ...originalFiles.wheel, size: 10471775,
      sha256: '3123b367e414f36514fc0c4b7cd252af847ecf577e519ba79cf5e245a0a65ddf' },
    source: { ...originalFiles.source, size: 7765300,
      sha256: '4941b99831b8b968db4ce59d917045e310cb0a59e592f1177a4a4e8ca17d49de' },
  } },
  { path: '/releases/core/0.1.0-hotfix.6/', files: {
    wheel: { ...originalFiles.wheel, size: 10474689,
      sha256: '2f9fef7ca34cb2499b04784db4839188d3d538ad728c4d81e54bac5198da72b6' },
    source: { ...originalFiles.source, size: 7767564,
      sha256: 'b49d2c88257fd1b6e626b57dd0979d92b1aeb3758cfe2c8b24bc845aeec7f30e' },
  } },
  { path: '/releases/core/0.1.0-hotfix.7/', files: hotfix7Files },
  { path: '/releases/core/0.1.0-hotfix.8/', files: hotfix7Files },
  { path: '/releases/core/0.1.0-hotfix.9/', files: hotfix9Files },
  { path: CORE_RELEASE_PATH, files: CORE_FILES },
] as const;

export function coreReleaseFile(pathname: string) {
  const release = releases.find(item => pathname.startsWith(item.path));
  return release && Object.values(release.files).find(file => release.path + file.name === pathname);
}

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
