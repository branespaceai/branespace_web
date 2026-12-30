import { applicationDownload, chocolateyPackageVersion, loadDownloadMap, MAX_SIGNED_WINDOWS_BOOTSTRAP_BYTES, parseDownloadManifest, parseInstallRelease, selectedLinuxInstaller, selectedWindowsSetup, type DownloadEnvironment, type DownloadFile } from './downloads';

export interface InstallerEnvironment extends DownloadEnvironment {
  /** Stable release and base revision with optional explicit macOS and Windows revisions. */
  APPLICATION_INSTALL_RELEASE?: string;
}

const OFFICIAL_ORIGIN = 'https://branespace.ai';
// The published tap recipe (SHA-256 6b37dfddd98ed4ff4e62d211ed3bbf495622a0785e823d9b689fbe150a8ca973)
// and its managed image advance together after the public Homebrew readback.
const PUBLIC_CASK = {
  release: '0.1.0/18',
  url: 'https://raw.githubusercontent.com/branespaceai/homebrew-tap/9b388cb4238d33a55edeccbad0ae3e8c910d8ad7/Casks/branespace.rb',
  image: 'sha256:29dd7c46f39d6d4d42b20e0082d0828fbe42b9f99534f3c918ef5868c6cd0f25',
};

/** Serve the previously published recipe only while its managed image is available in the active release. */
export async function homebrewAvailability(request: Request, env: InstallerEnvironment) {
  const status = (code: number) => new Response(null, { status: code, headers: { 'Cache-Control': 'no-store' } });
  if (request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'HEAD', 'Cache-Control': 'no-store' } });
  const url = new URL(request.url);
  const selected = parseInstallRelease(env.APPLICATION_INSTALL_RELEASE);
  const cask = parseInstallRelease(PUBLIC_CASK.release)!;
  if (url.origin !== OFFICIAL_ORIGIN || url.search || env.APPLICATION_RELEASE_CHANNEL !== 'production' ||
      !selected || selected.version !== cask.version ||
      (selected.independent ? selected.macos < cask.revision : selected.macos !== cask.revision)) return status(404);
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

/** Resolve the project-signed package independently of its direct Windows installer. */
export async function chocolateyAvailability(request: Request, env: InstallerEnvironment): Promise<Response> {
  const status = (code: number, headers: Record<string, string> = {}) =>
    new Response(null, { status: code, headers: { 'Cache-Control': 'no-store', ...headers } });
  if (request.method !== 'HEAD') return status(405, { Allow: 'HEAD' });
  const url = new URL(request.url);
  if (url.origin !== OFFICIAL_ORIGIN || url.search || env.APPLICATION_RELEASE_CHANNEL !== 'production' ||
      !env.APPLICATION_INSTALL_RELEASE) return status(404);
  const selected = parseInstallRelease(env.APPLICATION_INSTALL_RELEASE);
  if (!selected) return status(503);
  const prefix = '/downloads/windows/production/' + selected.version + '/x86_64/' + selected.windows + '/chocolatey/';
  const path = prefix + 'branespace.' + chocolateyPackageVersion(selected.version, selected.windows) + '.nupkg';
  try {
    env = await loadDownloadMap(env);
    const check = (path: string) => applicationDownload(new Request(OFFICIAL_ORIGIN + path, { method: 'HEAD' }), env);
    const recipe = await check(path);
    if (recipe.status === 404) return status(404);
    if (!recipe.ok || recipe.headers.get('Content-Type') !== 'application/zip') return status(503);
    const companions = await Promise.all(['payload.json','payload.cat','application.zip','BranespaceInstaller.exe']
      .map(name => check(prefix + name)));
    if (!companions.every(reply => reply.ok)) return status(503);
    return status(204, { Link: '<' + path + '>; rel="download"' });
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
    // With redirected output sudo-rs can keep the terminal foreground group.
    // APT can then suspend the installer while handling the terminal.
    'if [[ $system == Linux && -t 0 && ( ! -t 1 || ! -t 2 ) ]] && command -v apt-get >/dev/null; then',
    '  stat="$(</proc/self/stat)"',
    '  read -r _ _ group _ _ foreground _ <<< "${stat##*) }"',
    '  if [[ $group != "$foreground" ]]; then',
    '    echo "Installation stopped before making changes. APT needs the foreground terminal. Run sudo bash install.sh --version $version directly without tee or redirection." >&2',
    '    exit 1',
    '  fi',
    'fi',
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
  const selection = parseInstallRelease(env.APPLICATION_INSTALL_RELEASE);
  if (!selection) return unavailable();
  const windowsArm64 = url.pathname === '/install/windows/arm64.ps1';
  if (windowsArm64 && selection.windowsArm64 === undefined) return missing();
  const { version } = selection;
  try {
    env = await loadDownloadMap(env);
    const files = parseDownloadManifest(env.APPLICATION_DOWNLOADS, 'production');
    if (url.pathname === '/install.ps1' || windowsArm64) {
      const arch = windowsArm64 ? 'arm64' : 'x86_64';
      const revision = windowsArm64 ? selection.windowsArm64 : selection.windows;
      const prefix = `/downloads/windows/production/${version}/${arch}/${revision}/`;
      const installer = files.get(prefix + 'install.ps1');
      if (!installer) return missing();
      if (installer.size > MAX_SIGNED_WINDOWS_BOOTSTRAP_BYTES) return unavailable();
      for (const name of ['payload.json', 'payload.cat', 'application.zip', 'BranespaceInstaller.exe']) {
        const check = await applicationDownload(new Request(OFFICIAL_ORIGIN + prefix + name, { method: 'HEAD' }), env);
        if (!check.ok) return unavailable();
      }
      const selected = await applicationDownload(new Request(OFFICIAL_ORIGIN + prefix + 'install.ps1', { method: request.method }), env);
      if (!selected.ok) return unavailable();
      const result = new Response(selected.body, selected);
      result.headers.set('Cache-Control', 'no-store, no-transform');
      result.headers.set('Branespace-Installer-Version', version);
      result.headers.set('Branespace-Installer-Targets', 'windows/' + arch);
      const setup = arch === 'x86_64' && request.method === 'HEAD' ? selectedWindowsSetup(files, prefix) : undefined;
      if (setup) {
        const [binary, managed] = await Promise.all([
          applicationDownload(new Request(OFFICIAL_ORIGIN + setup, { method: 'HEAD' }), env),
          chocolateyAvailability(new Request(OFFICIAL_ORIGIN + '/install/chocolatey', { method: 'HEAD' }), env),
        ]);
        if (binary.ok && managed.ok) result.headers.set('Branespace-Windows-Setup', setup);
      }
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
      if (parts[2] === version && parts[5] === String(selection.macos) && parts[3]?.startsWith('macos-')) {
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
