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
const RELEASE_PATH = new RegExp(`^/downloads/${VERSION}/macos-${OS_VERSION}/(?:arm64|x86_64)/[1-9][0-9]{0,3}/(?:(?:homebrew/)?Branespace\\.dmg|install\\.sh)$`);
const DIGEST = '[a-f0-9]{64}';
const LINUX_INSTALLER = new RegExp(`^/downloads/linux/(staging|production)/install/(${VERSION})/(arm64|x86_64)(?:/(current|[1-9][0-9]{0,3}))?/install\\.sh$`);

/** The original, unrevisioned installer remains the default until this architecture is explicitly advanced. */
export function selectedLinuxInstaller(files: ReadonlyMap<string, DownloadFile>, prefix: string): DownloadFile | undefined {
  const current = files.get(prefix + 'current/install.sh');
  if (!current) return files.get(prefix + 'install.sh');
  const matches = [...files.values()].filter(file => file.path.startsWith(prefix) &&
    /^[1-9][0-9]{0,3}\/install\.sh$/.test(file.path.slice(prefix.length)) &&
    file.sha256 === current.sha256 && file.size === current.size);
  if (matches.length !== 1) throw new Error('Current Linux installer requires one matching immutable revision.');
  return matches[0];
}
const APT_DISTRIBUTION = '(?:ubuntu/(?:24\\.04|26\\.04)|debian/13)';
const knownAptDistribution = new RegExp('^' + APT_DISTRIBUTION + '$');
export function isProductionAptDistribution(value: unknown): value is string {
  return typeof value === 'string' && knownAptDistribution.test(value);
}
export function isProductionLinuxDistribution(owner: string, value: unknown, architecture: string): value is string {
  if (architecture !== 'arm64' && architecture !== 'x86_64') return false;
  return owner === 'apt' ? isProductionAptDistribution(value) :
    owner === 'dnf' && (value === 'centos/10' || (value === 'rhel/10.3' && architecture === 'x86_64'));
}
export const MAX_UPDATE_BYTES = 65536;
export const MAX_WINDOWS_BOOTSTRAP_SOURCE_BYTES = 64 * 1024;
export const MAX_AUTHENTICODE_BLOCK_BYTES = 32 * 1024;
export const MAX_SIGNED_WINDOWS_BOOTSTRAP_BYTES = MAX_WINDOWS_BOOTSTRAP_SOURCE_BYTES + MAX_AUTHENTICODE_BLOCK_BYTES;
export const MAX_DOWNLOAD_PATHS = 1024;
export const MAX_DOWNLOAD_MANIFEST_BYTES = 256 * 1024;
const UPDATE_PATH = /^\/downloads\/updates\/v1\/(stable|preview)\/(macos|windows|linux)\/(arm64|x86_64)\.json$/;
const WINDOWS_PATH = new RegExp(`^/downloads/windows/(staging|production)/(${VERSION})/(x86_64|arm64)/([1-9][0-9]{0,3})/(install\\.ps1|payload\\.json|payload\\.cat|application\\.zip|BranespaceInstaller\\.exe|BranespaceSetup\\.exe)$`);

const CHOCOLATEY_PATH = new RegExp(`^/downloads/windows/(staging|production)/(${VERSION})/(x86_64)/([1-9][0-9]{0,3})/chocolatey/([^/]+)$`);
const WINDOWS_SETUP_PATH = new RegExp(`^/downloads/windows/(staging|production)/(${VERSION})/(x86_64)/([1-9][0-9]{0,3})/setup/([1-9][0-9]{0,3})/(BranespaceSetup\\.exe)$`);

/** Keep earlier installers available when only the graphical wrapper changes. */
export function selectedWindowsSetup(files: ReadonlyMap<string, DownloadFile>, prefix: string): string | undefined {
  let latest = files.has(prefix + 'BranespaceSetup.exe') ? prefix + 'BranespaceSetup.exe' : undefined;
  let highest = 1;
  for (const path of files.keys()) {
    if (!path.startsWith(prefix + 'setup/')) continue;
    const revision = Number(WINDOWS_SETUP_PATH.exec(path)?.[5]);
    if (revision > highest) { highest = revision; latest = path; }
  }
  return latest;
}

export interface DesktopRevisions { macos: number; windows: number; windowsArm64?: number }

export function validDesktopRevisions(value: unknown): value is DesktopRevisions {
  if (!value || typeof value !== 'object') return false;
  const keys = Object.keys(value).sort().join();
  if (keys !== 'macos,windows' && keys !== 'macos,windows,windowsArm64') return false;
  return Object.values(value).every(n => Number.isInteger(n) && n >= 1 && n <= 9999);
}

const INSTALL_RELEASE = /^((?:0|[1-9]\d{0,3})\.(?:0|[1-9]\d{0,3})\.(?:0|[1-9]\d{0,3}))\/([1-9]\d{0,3})(?:;macos=([1-9]\d{0,3});windows=([1-9]\d{0,3})(?:;windows-arm64=([1-9]\d{0,3}))?)?$/;

export function parseInstallRelease(binding: string | undefined) {
  const match = typeof binding === 'string' && INSTALL_RELEASE.exec(binding);
  if (!match || match[0] !== binding) return undefined;
  return { version: match[1]!, revision: Number(match[2]), independent: match[3] !== undefined,
    macos: Number(match[3] ?? match[2]), windows: Number(match[4] ?? match[2]),
    ...(match[5] ? { windowsArm64: Number(match[5]) } : {}) };
}

export function installReleaseBinding(release: string, revisions?: DesktopRevisions) {
  const base = parseInstallRelease(release);
  if (!base || base.independent || (revisions !== undefined && !validDesktopRevisions(revisions))) {
    throw new Error('Invalid public install release selection.');
  }
  if (!revisions) return release;
  return release + ';macos=' + revisions.macos + ';windows=' + revisions.windows +
    (revisions.windowsArm64 === undefined ? '' : ';windows-arm64=' + revisions.windowsArm64);
}

/** Match the native Chocolatey renderer's ordered version/revision spelling. */
export function chocolateyPackageVersion(version: string, revision: number): string {
  const match = /^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})(?:(a|b|rc)([1-9][0-9]{0,3}))?$/.exec(version);
  if (!match || !Number.isInteger(revision) || revision < 1 || revision > 9999) throw new Error('Invalid Chocolatey release.');
  const base = match.slice(1, 4).join('.');
  if (!match[4]) return `${base}.${revision}`;
  const label = { a: 'alpha', b: 'beta', rc: 'rc' }[match[4]];
  return `${base}-${label}${match[5]!.padStart(4, '0')}r${String(revision).padStart(4, '0')}`;
}

function windowsRoute(path: string) {
  const setup = WINDOWS_SETUP_PATH.exec(path);
  if (setup) {
    if (Number(setup[5]) < 2) return null;
    return { channel:setup[1], version:setup[2], architecture:setup[3], revision:setup[4],
      filename:'BranespaceSetup.exe', owner:'direct' };
  }
  const direct = WINDOWS_PATH.exec(path), match = direct ?? CHOCOLATEY_PATH.exec(path);
  if (!match) return null;
  const [, channel, version, architecture, revision, filename] = match;
  if (filename === 'BranespaceSetup.exe' && architecture !== 'x86_64') return null;
  if (!direct) {
    let packageName;
    try { packageName = `branespace.${chocolateyPackageVersion(version!, Number(revision))}.nupkg`; }
    catch { return null; }
    if (!['payload.json', 'payload.cat', 'application.zip', 'BranespaceInstaller.exe', packageName].includes(filename!)) return null;
  }
  return { channel, version, architecture, revision, filename: filename!,
    owner: direct ? 'direct' : 'chocolatey' };
}

interface UpdateRoute {
  track: string;
  platform: string;
  arch: string;
  owner?: string;
  distribution?: string;
}

function updateRoute(path: string, channel = 'production'): UpdateRoute | null {
  const match = UPDATE_PATH.exec(path);
  if (match) {
    return { track: match[1]!, platform: match[2]!, arch: match[3]! };
  }
  const scoped = /^\/downloads\/updates\/v1\/(stable)\/linux\/(apt|dnf)\/([^/]+\/[^/]+)\/(arm64|x86_64)\.json$/.exec(path);
  if (channel !== 'production' || !scoped || !isProductionLinuxDistribution(scoped[2]!, scoped[3], scoped[4]!)) return null;
  return { track: scoped[1]!, platform: 'linux', arch: scoped[4]!, owner: scoped[2]!, distribution: scoped[3] };
}

interface DeliveryFile extends DownloadFile {
  filename: string;
  contentType: string;
  immutable: boolean;
}

function coordinate(path: string, channel: string | undefined) {
  const details = (filename: string, contentType: string, immutable: boolean, digest?: string) =>
    ({ filename, contentType, immutable, digest });
  if (updateRoute(path, channel) && (channel === 'staging' || channel === 'production')) {
    return details('updates.json', 'application/json', false);
  }
  if (RELEASE_PATH.test(path)) {
    return path.endsWith('/install.sh') ? details('install.sh', 'text/plain; charset=utf-8', true) :
      details('Branespace.dmg', 'application/x-apple-diskimage', true);
  }
  const windows = windowsRoute(path);
  if (windows) {
    if (windows.channel !== channel) return null;
    const filename = windows.filename;
    const contentType = filename === 'install.ps1' ? 'text/plain; charset=utf-8' :
      filename === 'payload.json' ? 'application/json' :
        (filename === 'application.zip' || filename.endsWith('.nupkg')) ? 'application/zip' : 'application/octet-stream';
    return details(filename, contentType, true);
  }
  const linux = /^\/downloads\/linux\/(staging|production)\/(.+)$/.exec(path);
  if (!linux || linux[1] !== channel || !linux[2]) return null;
  const relative = linux[2];
  if (relative === 'application-key.asc') return details('application-key.asc', 'application/pgp-keys', false);
  const installer = LINUX_INSTALLER.exec(path);
  if (installer && (channel === 'production' || !installer[4])) {
    return details('install.sh', 'text/plain; charset=utf-8', installer[4] !== 'current');
  }
  const scope = channel === 'production' ? `(?:${APT_DISTRIBUTION}/)?` : '';
  const apt = new RegExp(`^apt/${scope}(arm64|x86_64)/(?:pool/(${DIGEST})\\.deb|dists/${channel}/(?:(InRelease|Release)|main/binary-(arm64|amd64)/(Packages(?:\\.gz)?|by-hash/SHA256/(${DIGEST}))))$`).exec(relative);
  if (apt) {
    if (apt[4] && apt[4] !== (apt[1] === 'arm64' ? 'arm64' : 'amd64')) return null;
    if (apt[2]) return details(`${apt[2]}.deb`, 'application/vnd.debian.binary-package', true, apt[2]);
    if (apt[6]) return details(apt[6], 'application/octet-stream', true, apt[6]);
    const filename = apt[3] || apt[5];
    if (!filename) return null;
    return details(filename, filename.endsWith('.gz') ? 'application/gzip' : 'text/plain; charset=utf-8', false);
  }
  const feed = /^dnf\/(?:(\w+\/[\d.]+)\/)?(arm64|x86_64)\/(.+)$/.exec(relative);
  if (!feed || (feed[1] && (channel !== 'production' || !isProductionLinuxDistribution('dnf', feed[1], feed[2]!)))) return null;
  const rpm = new RegExp(`^packages/(${DIGEST})\\.rpm$`).exec(feed[3]!);
  if (rpm?.[1]) return details(`${rpm[1]}.rpm`, 'application/x-rpm', true, rpm[1]);
  const dnf = new RegExp(`^repodata/(repomd\\.xml(?:\\.asc)?|(${DIGEST})-(?:(?:primary|filelists|other)\\.xml\\.(?:gz|zst)|(?:primary|filelists|other)_db\\.sqlite\\.bz2))$`).exec(feed[3]!);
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
  const maxBytes = channel === 'production' ? MAX_DOWNLOAD_MANIFEST_BYTES : 192 * 1024;
  const maxPaths = channel === 'production' ? MAX_DOWNLOAD_PATHS : 768;
  if (raw.length > maxBytes || new TextEncoder().encode(raw).byteLength > maxBytes) {
    throw new Error('Download manifest exceeds its bound.');
  }
  const value = JSON.parse(raw);
  if (!value || value.schemaVersion !== 1 || !Array.isArray(value.files) ||
      value.files.length > maxPaths || Object.keys(value).sort().join() !== 'files,schemaVersion') {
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
    if (!delivery || (delivery.digest && delivery.digest !== file.sha256) ||
        (isUpdateIndexPath(file.path) && file.size > MAX_UPDATE_BYTES) ||
        (delivery.filename === 'BranespaceSetup.exe' && file.size > 2 * 1024 ** 2) ||
        (file.path.endsWith('.nupkg') && file.size > 16 * 1024 ** 2)) {
      throw new Error('Download channel or content-addressed coordinate differs.');
    }
    files.set(file.path, { ...file, ...delivery });
  }
  for (const file of files.values()) {
    if (file.path.endsWith('/current/install.sh')) {
      selectedLinuxInstaller(files, file.path.slice(0, -'current/install.sh'.length));
    }
    if (file.path.endsWith('/homebrew/Branespace.dmg') &&
        files.get(file.path.replace('/homebrew/Branespace.dmg', '/Branespace.dmg'))?.sha256 === file.sha256) {
      throw new Error('Direct and Homebrew images must have distinct signed ownership.');
    }
  }
  return files;
}

/** Native payloads and APT/DNF packages remain advisory until owner verification. */
export function isUpdateIndexPath(path: string): boolean {
  return updateRoute(path) !== null;
}

type Fields = Record<string, unknown>;
function fields(value: unknown, names: string): Fields {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).sort().join() !== names) throw new Error('Invalid update fields.');
  return value as Fields;
}

function dotted(value: unknown): number[] {
  if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]{0,5})(?:\.(?:0|[1-9][0-9]{0,5})){1,3}$/.test(value)) {
    throw new Error('Invalid support version.');
  }
  const parts = value.split('.').map(Number);
  return [...parts, ...Array(4 - parts.length).fill(0)];
}

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
}

function bounds(value: unknown): { minimum: number[]; maximum: number[] } {
  const range = fields(value, 'maximum_exclusive,minimum');
  const minimum = dotted(range.minimum), maximum = dotted(range.maximum_exclusive);
  if (compare(minimum, maximum) >= 0) throw new Error('Empty support interval.');
  return { minimum, maximum };
}

function updateProfile(value: unknown, platform: string, architecture: string) {
  const profile = fields(value, 'architecture,browser,operating_system,python,service');
  const python = fields(profile.python, 'implementation,version');
  const os = fields(profile.operating_system, platform === 'windows' ? 'kind,name,versions' :
    platform === 'linux' ? 'libc,name,versions' : 'name,versions');
  const service = fields(profile.service, platform === 'linux' ? 'manager,minimum,scope' : 'manager,scope');
  const browser = fields(profile.browser, 'name,required_features,versions');
  if (profile.architecture !== architecture || python.implementation !== 'cpython' ||
      typeof python.version !== 'string' || !/^3\.14\.(?:0|[1-9][0-9]{0,5})$/.test(python.version) ||
      os.name !== platform || service.manager !== (platform === 'windows' ? 'task-scheduler' : platform === 'linux' ? 'systemd' : 'launchd') ||
      (platform === 'windows' && !['client', 'server'].includes(String(os.kind))) || service.scope !== 'user-login' ||
      !['safari', 'chrome', 'edge', 'firefox'].includes(String(browser.name)) ||
      JSON.stringify(browser.required_features) !==
        '["eventsource","indexeddb","same-origin-fetch","webcrypto-ecdsa-p256"]') {
    throw new Error('Unsupported update profile.');
  }
  if (platform === 'linux') {
    const libc = fields(os.libc, 'family,minimum');
    if ((libc.family !== 'glibc' && libc.family !== 'musl') ||
        !Number.isInteger(service.minimum) || Number(service.minimum) < 1 || Number(service.minimum) > 9999) {
      throw new Error('Unsupported Linux requirements.');
    }
    dotted(libc.minimum);
  }
  bounds(browser.versions);
  bounds(os.versions);
  return fields(os.versions, 'maximum_exclusive,minimum').minimum;
}

/** Validate advisory data and all required payload mappings; grants no signing authority. */
export function parseUpdateIndex(raw: string, path: string, channel: string | undefined,
  downloads: ReadonlyMap<string, DownloadFile>): DownloadFile[] {
  const route = updateRoute(path, channel);
  if (!route || typeof raw !== 'string' || new TextEncoder().encode(raw).length > MAX_UPDATE_BYTES ||
      (channel !== 'staging' && channel !== 'production')) throw new Error('Invalid update coordinate.');
  const value = JSON.parse(raw);
  // The producer emits compact JSON plus LF. Exact re-encoding also rejects
  // duplicate keys and alternate numeric/string spellings before serving bytes.
  if (JSON.stringify(value) + '\n' !== raw) throw new Error('Noncanonical update index.');
  const index = fields(value, route.distribution ? 'architecture,channel,linux_distribution,platform,releases,schema,track' :
    'architecture,channel,platform,releases,schema,track');
  if (index.schema !== 'branespace.application_updates.v1' || index.channel !== channel ||
      index.track !== route.track || index.platform !== route.platform || index.architecture !== route.arch ||
      index.linux_distribution !== route.distribution ||
      !Array.isArray(index.releases) || index.releases.length > 64) throw new Error('Invalid update index.');
  const references = new Map<string, DownloadFile>(), seen = new Set<string>();
  for (const item of index.releases) {
    const entry = fields(item, 'compatibility_sha256,delivery,installation_owner,package_version,revision,support_profile,version');
    if (typeof entry.version !== 'string' ||
        !/^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})(?:(a|b|rc)[1-9][0-9]{0,3})?$/.test(entry.version) ||
        (index.track === 'stable' && /[a-z]/.test(entry.version)) ||
        !Number.isInteger(entry.revision) || Number(entry.revision) < 1 || Number(entry.revision) > 9999 ||
        typeof entry.compatibility_sha256 !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(entry.compatibility_sha256) ||
        typeof entry.installation_owner !== 'string' || (route.owner !== undefined && entry.installation_owner !== route.owner) ||
        (route.platform === 'linux' ? !['apt', 'dnf'].includes(entry.installation_owner) :
          route.platform === 'windows' ? !['direct', 'chocolatey'].includes(entry.installation_owner) :
            !['direct', 'homebrew'].includes(entry.installation_owner)) ||
        (entry.installation_owner === 'direct' && entry.package_version !== null)) throw new Error('Invalid native update.');
    if (route.platform === 'linux') {
      const nativeVersion = entry.version.replace(/(a|b|rc)([1-9][0-9]{0,3})$/, '~$1$2');
      if (entry.package_version !== `${nativeVersion}-${entry.revision}`) throw new Error('Linux native version differs.');
    }
    if (entry.installation_owner === 'chocolatey' &&
        entry.package_version !== chocolateyPackageVersion(entry.version, Number(entry.revision))) throw new Error('Chocolatey native version differs.');
    const coordinate = `${entry.installation_owner}/${entry.version}/${entry.revision}`;
    if (seen.has(coordinate)) throw new Error('Ambiguous update coordinate.');
    seen.add(coordinate);
    const minimum = updateProfile(entry.support_profile, route.platform, route.arch);
    const delivery = fields(entry.delivery, 'bytes,path,sha256');
    if (typeof delivery.path !== 'string') throw new Error('Missing update payload path.');
    if (route.platform === 'macos') {
      const managed = entry.installation_owner === 'homebrew';
      const expected = `/downloads/${entry.version}/macos-${minimum}/${route.arch}/${entry.revision}/` +
        (managed ? 'homebrew/Branespace.dmg' : 'Branespace.dmg');
      if (delivery.path !== expected || (managed && entry.package_version !== `${entry.version},${entry.revision}`)) {
        throw new Error('Wrong macOS installation owner, cask build or image coordinate.');
      }
    } else if (route.platform === 'linux') {
      const manager = String(entry.installation_owner), format = manager === 'apt' ? 'deb' : 'rpm';
      const scope = route.distribution ? route.distribution + '/' : '';
      const prefix = `/downloads/linux/${channel}/${manager}/${scope}${route.arch}/`;
      const directory = manager === 'apt' ? 'pool' : 'packages';
      const hash = String(delivery.sha256).slice('sha256:'.length);
      if (!new RegExp(`^${DIGEST}$`).test(hash) ||
          delivery.path !== `${prefix}${directory}/${hash}.${format}`) throw new Error('Wrong Linux package coordinate.');
      const catalogs = manager === 'apt' ? [
        `dists/${channel}/InRelease`,
        `dists/${channel}/main/binary-${route.arch === 'arm64' ? 'arm64' : 'amd64'}/Packages`,
      ] : ['repodata/repomd.xml', 'repodata/repomd.xml.asc'];
      for (const path of [`/downloads/linux/${channel}/application-key.asc`, ...catalogs.map(name => prefix + name)]) {
        const input = downloads.get(path);
        if (!input) throw new Error('Linux repository input is absent.');
        references.set(path, input);
      }
      const metadata = [...downloads.values()].filter(file => file.path.startsWith(
        prefix + (manager === 'apt' ? 'dists/' : 'repodata/')));
      if (manager === 'dnf' && !metadata.some(file => /-primary\.xml\.(gz|zst)$/.test(file.path))) {
        throw new Error('Linux repository primary metadata is absent.');
      }
      for (const file of metadata) references.set(file.path, file);
      if (route.owner === 'dnf') {
        const packages = [...downloads.values()].filter(file => file.path.startsWith(prefix + 'packages/'));
        if (packages.length < 2) throw new Error('DNF 4 requires both the application and transaction helper RPMs.');
        if ([...downloads.keys()].some(path => path !== delivery.path && path.startsWith('/downloads/linux/production/dnf/') &&
            path.endsWith('/packages/' + hash + '.rpm'))) throw new Error('Application RPM is mapped to a different native feed.');
        for (const file of packages) references.set(file.path, file);
      }
    } else {
      const parts = windowsRoute(delivery.path), chocolatey = entry.installation_owner === 'chocolatey';
      const name = chocolatey ? `branespace.${entry.package_version}.nupkg` : 'payload.json';
      if (!parts || parts.channel !== channel || parts.architecture !== route.arch || parts.version !== entry.version ||
          parts.revision !== String(entry.revision) || parts.owner !== entry.installation_owner ||
          parts.filename !== name) throw new Error('Wrong Windows payload coordinate.');
      // Native admission authenticates the manifest (embedded in the signed recipe
      // for Chocolatey). All adjacent payload bytes must also remain available.
      const prefix = delivery.path.slice(0, -name.length);
      const required: [string, number][] = [
        ['payload.json', 4096], ['payload.cat', 16 * 1024 ** 2],
        ['BranespaceInstaller.exe', 64 * 1024 ** 2], ['application.zip', 2 * 1024 ** 3],
        chocolatey ? [name, 16 * 1024 ** 2] : ['install.ps1', MAX_SIGNED_WINDOWS_BOOTSTRAP_BYTES],
      ];
      for (const [name, maximum] of required) {
        const input = downloads.get(prefix + name);
        if (!input || input.size > maximum) throw new Error('Windows payload input is absent or oversized.');
        references.set(input.path, input);
      }
    }
    const file = downloads.get(delivery.path);
    if (!file || delivery.sha256 !== `sha256:${file.sha256}` || delivery.bytes !== file.size) {
      throw new Error('Update payload is not mapped with its exact bytes.');
    }
    references.set(file.path, file);
  }
  return [...references.values()];
}

export async function verifiedMetadataBytes(object: { body?: ReadableStream<Uint8Array> | null },
    file: Pick<DownloadFile, 'size' | 'sha256'>, maxBytes = MAX_UPDATE_BYTES): Promise<Uint8Array> {
  const reader = object.body!.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > file.size || size > maxBytes) throw new Error('Oversized metadata.');
      chunks.push(next.value);
    }
  } catch (error) { await reader.cancel(); throw error; }
  finally { reader.releaseLock(); }
  if (size !== file.size) throw new Error('Truncated metadata.');
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  if (hex(await crypto.subtle.digest('SHA-256', bytes)) !== file.sha256) throw new Error('Changed metadata.');
  return bytes;
}

function hex(checksum: ArrayBuffer | undefined): string | undefined {
  return checksum && Array.from(new Uint8Array(checksum), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Production can pin a full bounded map in R2 when it exceeds one Worker text binding. */
export async function loadDownloadMap<E extends DownloadEnvironment>(env: E): Promise<E> {
  const reference = env.APPLICATION_DOWNLOADS;
  if (!reference?.startsWith('sha256:')) return env;
  if (env.APPLICATION_RELEASE_CHANNEL !== 'production' || !/^sha256:[a-f0-9]{64}$/.test(reference)) {
    throw new Error('Invalid production download map reference.');
  }
  const digest = reference.slice(7);
  const object = await env.APPLICATION_RELEASES?.get('sha256/' + digest);
  if (!object?.body || !Number.isSafeInteger(object.size) || object.size < 1 || object.size > MAX_DOWNLOAD_MANIFEST_BYTES ||
      hex(object.checksums.sha256) !== digest) {
    await object?.body?.cancel();
    throw new Error('Production download map unavailable.');
  }
  const bytes = await verifiedMetadataBytes(object, { size: object.size, sha256: digest }, MAX_DOWNLOAD_MANIFEST_BYTES);
  return { ...env, APPLICATION_DOWNLOADS: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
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
    env = await loadDownloadMap(env);
    const downloads = parseDownloadManifest(env.APPLICATION_DOWNLOADS, env.APPLICATION_RELEASE_CHANNEL);
    const file = downloads.get(url.pathname);
    if (!file) return failure(request, 404);
    if (!env.APPLICATION_RELEASES) return failure(request, 503);
    const key = `sha256/${file.sha256}`;
    const update = isUpdateIndexPath(file.path);
    object = await env.APPLICATION_RELEASES[request.method === 'HEAD' && !update ? 'head' : 'get'](key);
    const checksum = object?.checksums.sha256;
    // R2 validates this stored checksum on upload. Never buffer the image in a Worker.
    if (!object || object.size !== file.size || hex(checksum) !== file.sha256 ||
        ((request.method === 'GET' || update) && !object.body)) {
      await object?.body?.cancel();
      return failure(request, 503);
    }
    let body: BodyInit | null = object.body ?? null;
    if (update) {
      const bytes = await verifiedMetadataBytes(object, file);
      const references = parseUpdateIndex(new TextDecoder('utf-8', { fatal: true }).decode(bytes),
        file.path, env.APPLICATION_RELEASE_CHANNEL, downloads);
      // HEAD checks the same publication invariant. Images remain streamed on
      // actual downloads; checking an index reads only their bounded metadata.
      const releases = env.APPLICATION_RELEASES, batchSize = 4;
      for (let i = 0; i < references.length; i += batchSize) {
        const checks = await Promise.allSettled(references.slice(i, i + batchSize).map(async reference => {
          const available = await releases.head(`sha256/${reference.sha256}`);
          return available && available.size === reference.size && hex(available.checksums.sha256) === reference.sha256;
        }));
        if (checks.some(check => check.status === 'rejected' || !check.value)) return failure(request, 503);
      }
      body = bytes as Uint8Array<ArrayBuffer>;
    }
    return new Response(request.method === 'HEAD' ? null : body, {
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
