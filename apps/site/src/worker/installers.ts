import { applicationDownload, loadDownloadMap, parseDownloadManifest, selectedLinuxInstaller, type DownloadEnvironment, type DownloadFile } from './downloads';

export interface InstallerEnvironment extends DownloadEnvironment {
  /** Exact public application version and packaging revision, for example 0.1.0/1. */
  APPLICATION_INSTALL_RELEASE?: string;
}

const RELEASE = /^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\/[1-9][0-9]{0,3}$/;
const OFFICIAL_ORIGIN = 'https://branespace.ai';
// The anonymous tap readback verified this immutable recipe (SHA-256 c6d899637b84d56b9d1d5f754551ec21bb77de5ffe755276e534a7c2776d68db)
// and a fresh Homebrew fetch verified the managed image. Each new publication needs its own recorded pair.
const PUBLIC_CASK = {
  release: '0.1.0/1',
  url: 'https://raw.githubusercontent.com/branespaceai/homebrew-tap/11ec268eb3df00783a5e2e8e89e7d8b6a204e580/Casks/branespace.rb',
  image: 'sha256:b9ba6cf2c23ed45a2e3a69182eaf4218f76cf74b6a536c1985e2f2c51b71054d',
};

/** Serve the previously published recipe only while its managed image is available in the active release. */
export async function homebrewAvailability(request: Request, env: InstallerEnvironment) {
  const status = (code: number) => new Response(null, { status: code, headers: { 'Cache-Control': 'no-store' } });
  if (request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'HEAD', 'Cache-Control': 'no-store' } });
  const url = new URL(request.url);
  if (url.origin !== OFFICIAL_ORIGIN || url.search || env.APPLICATION_RELEASE_CHANNEL !== 'production' ||
      env.APPLICATION_INSTALL_RELEASE !== PUBLIC_CASK.release) return status(404);
  try {
    const reply = await applicationDownload(new Request(OFFICIAL_ORIGIN + '/downloads/updates/v1/stable/macos/arm64.json'), env);
    if (reply.status !== 200) return status(reply.status === 404 ? 404 : 503);
    const index = await reply.json() as { releases: { installation_owner: string; version: string; revision: number; delivery: { sha256: string } }[] };
    if (!index.releases.some(release => release.installation_owner === 'homebrew' &&
        release.version + '/' + release.revision === PUBLIC_CASK.release && release.delivery.sha256 === PUBLIC_CASK.image)) return status(404);
    return new Response(null, {
      status: 204,
      headers: { 'Cache-Control': 'no-store', Link: `<${PUBLIC_CASK.url}>; rel="describedby"` },
    });
  } catch {
    return status(503);
  }
}

function response(request: Request, status: number, content: string, filename?: string) {
  return new Response(request.method === 'HEAD' ? null : content, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Length': String(new TextEncoder().encode(content).length),
      'Cache-Control': status === 200 ? 'no-store, no-transform' : 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(status === 405 ? { Allow: 'GET, HEAD' } : {}),
      ...(filename ? { 'Content-Disposition': `attachment; filename="${filename}"` } : {}),
    },
  });
}

function shellInstaller(version: string, entries: Map<string, DownloadFile>): string {
  const cases = [...entries].map(([platform, file]) =>
    `  ${platform}) url='${OFFICIAL_ORIGIN}${file.path}'; digest='${file.sha256}'; bytes=${file.size} ;;`);
  return [
    '#!/bin/bash',
    'set -eu',
    'PATH=/usr/bin:/bin:/usr/sbin:/sbin; export PATH',
    `version='${version}'`,
    'if [ "$#" -ne 2 ] || [ "$1" != --version ] || [ "$2" != "$version" ]; then',
    '  echo "Usage: bash install.sh --version $version (use sudo on Linux)" >&2; exit 2',
    'fi',
    'system=$(uname -s)',
    'case "$system/$(uname -m)" in',
    ...cases,
    '  *) echo "This release has no published installer for this platform." >&2; exit 1 ;;',
    'esac',
    'if [ "$system" = Darwin ] && [ "$(id -u)" = 0 ]; then echo "Run as your ordinary macOS user." >&2; exit 1; fi',
    'if [ "$system" = Linux ] && [ "$(id -u)" != 0 ]; then echo "Run the Linux installer with sudo." >&2; exit 1; fi',
    'umask 077',
    'work=$(mktemp -d /tmp/branespace-bootstrap.XXXXXXXX)',
    'trap \'rm -f "$work/install.sh"; rmdir "$work"\' EXIT',
    'trap \'exit 1\' HUP INT TERM',
    'curl --disable --fail --silent --show-error --proto "=https" --tlsv1.2 --max-time 120 --max-filesize "$bytes" --output "$work/install.sh" "$url"',
    '[ "$(wc -c < "$work/install.sh")" -eq "$bytes" ] || { echo "Installer size verification failed." >&2; exit 1; }',
    'if [ "$system" = Darwin ]; then actual=$(shasum -a 256 "$work/install.sh"); else actual=$(sha256sum "$work/install.sh"); fi',
    '[ "${actual%% *}" = "$digest" ] || { echo "Installer checksum verification failed." >&2; exit 1; }',
    'if [ "$system" = Darwin ]; then /bin/bash "$work/install.sh"; else /bin/bash "$work/install.sh" --version "$version"; fi',
    '',
  ].join('\n');
}

/** Serve only bootstraps for the operator-selected, immutable production release. */
export async function publicInstaller(request: Request, env: InstallerEnvironment): Promise<Response> {
  const url = new URL(request.url);
  const missing = () => response(request, 404, 'This installer is not available.\n');
  const unavailable = () => response(request, 503, 'This installer is temporarily unavailable.\n');
  if (request.method !== 'GET' && request.method !== 'HEAD') return response(request, 405, 'Use GET or HEAD.\n');
  if (url.search || url.origin !== OFFICIAL_ORIGIN || env.APPLICATION_RELEASE_CHANNEL !== 'production' ||
      !env.APPLICATION_INSTALL_RELEASE) return missing();
  if (!RELEASE.test(env.APPLICATION_INSTALL_RELEASE)) return unavailable();
  const [version, revision] = env.APPLICATION_INSTALL_RELEASE.split('/') as [string, string];
  try {
    env = await loadDownloadMap(env);
    const files = parseDownloadManifest(env.APPLICATION_DOWNLOADS, 'production');
    if (url.pathname === '/install.ps1') {
      const prefix = `/downloads/windows/production/${version}/x86_64/${revision}/`;
      const installer = files.get(prefix + 'install.ps1');
      if (!installer) return missing();
      if (installer.size > 65536) return unavailable();
      for (const name of ['payload.json', 'payload.cat', 'application.zip', 'BranespaceInstaller.exe']) {
        const check = await applicationDownload(new Request(OFFICIAL_ORIGIN + prefix + name, { method: 'HEAD' }), env);
        if (!check.ok) return unavailable();
      }
      const selected = await applicationDownload(new Request(OFFICIAL_ORIGIN + prefix + 'install.ps1', { method: request.method }), env);
      if (!selected.ok) return unavailable();
      const result = new Response(selected.body, selected);
      result.headers.set('Cache-Control', 'no-store, no-transform');
      result.headers.set('Branespace-Installer-Version', version);
      result.headers.set('Branespace-Installer-Targets', 'windows/x86_64');
      return result;
    }
    if (url.pathname !== '/install.sh') return missing();
    const entries = new Map<string, DownloadFile>();
    const targets: string[] = [];
    const linux = new Set(['arm64', 'x86_64'].map(arch =>
      selectedLinuxInstaller(files, `/downloads/linux/production/install/${version}/${arch}/`)?.path));
    let macImage: string | undefined;
    for (const file of files.values()) {
      if (!file.path.endsWith('/install.sh')) continue;
      const parts = file.path.split('/');
      let platform: string;
      const related: string[] = [];
      if (parts[2] === version && parts[5] === revision && parts[3]?.startsWith('macos-')) {
        platform = `Darwin/${parts[4]}`;
        targets.push('macos/' + parts[4]);
        const image = file.path.replace(/install\.sh$/, 'Branespace.dmg');
        related.push(image);
        if (parts[4] === 'arm64') macImage = image;
      } else if (parts[2] === 'linux' && parts[3] === 'production' && parts[4] === 'install' && parts[5] === version) {
        if (!linux.has(file.path)) continue;
        targets.push('linux/' + parts[6]);
        platform = parts[6] === 'arm64' ? 'Linux/aarch64|Linux/arm64' : 'Linux/x86_64|Linux/amd64';
        related.push('/downloads/linux/production/application-key.asc');
      } else continue;
      if (entries.has(platform) || file.size > 65536) return unavailable();
      for (const path of [file.path, ...related]) {
        const check = await applicationDownload(new Request(OFFICIAL_ORIGIN + path, { method: 'HEAD' }), env);
        if (!check.ok) return unavailable();
      }
      entries.set(platform, file);
    }
    if (!entries.size) return missing();
    const result = response(request, 200, shellInstaller(version, entries), 'install.sh');
    result.headers.set('Branespace-Installer-Version', version);
    result.headers.set('Branespace-Installer-Targets', targets.sort().join(','));
    if (macImage) result.headers.set('Branespace-Installer-MacOS-Image', macImage);
    return result;
  } catch {
    return unavailable();
  }
}
