import { INSTALLATION } from '@branespace/brand';

export type Platform = 'macos' | 'linux' | 'windows';
export const WINDOWS_ARM64_INSTALLER = '/install/windows/arm64.ps1';
type Availability = 'available' | 'pending' | 'unavailable';
const LINUX_DISTRIBUTIONS = [
  { route: 'apt/ubuntu/24.04', label: 'Ubuntu 24.04', manager: 'APT' },
  { route: 'apt/ubuntu/26.04', label: 'Ubuntu 26.04', manager: 'APT' },
  { route: 'dnf/centos/10', label: 'CentOS Stream 10', manager: 'DNF' },
  { route: 'dnf/rhel/10.3', label: 'Red Hat Enterprise Linux 10.3', manager: 'DNF' },
] as const;
type LinuxPackage = { label: string; manager: string; architectures: string[] };
type InstallerAvailability = {
  direct: Availability; architectures: string[]; chocolatey?: Availability; chocolateyPackage?: string; chocolateyCommunity?: boolean; macImage?: string; windowsSetup?: string;
  linuxPackages?: LinuxPackage[];
};

/** Read same-origin release metadata without downloading a package or opening a session. */
async function head(path: string, fetcher: typeof fetch): Promise<Response | undefined> {
  try {
    return await fetcher(path, {
      method: 'HEAD', cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000),
    });
  } catch {
    return undefined;
  }
}

function checkedObject(reply: Response | undefined): boolean {
  return reply?.status === 200 && /^"sha256:[a-f0-9]{64}"$/.test(reply.headers.get('ETag') ?? '');
}

async function chocolateyAvailability(fetcher: typeof fetch): Promise<Pick<InstallerAvailability, 'chocolatey' | 'chocolateyPackage' | 'chocolateyCommunity'>> {
  const reply = await head('/install/chocolatey', fetcher);
  if (reply?.status === 404) return { chocolatey: 'pending' };
  const link = /^<([^<>]+)>; rel="download"$/.exec(reply?.headers.get('Link') ?? '');
  const path = link?.[1];
  const revision = path?.split('/')[6];
  if (reply?.status === 204 && revision && /^[1-9]\d{0,3}$/.test(revision) &&
      path === '/downloads/windows/production/' + INSTALLATION.version + '/x86_64/' + revision +
        '/chocolatey/branespace.' + INSTALLATION.version + '.' + revision + '.nupkg') {
    return {
      chocolatey: 'available',
      chocolateyPackage: path,
      chocolateyCommunity: INSTALLATION.version + '.' + revision === INSTALLATION.chocolateyCommunityVersion,
    };
  }
  return { chocolatey: 'unavailable' };
}

// The Worker verifies the advisory and its referenced native files before returning it.
async function publishedOwner(scope: string, owner: string, revision: number, fetcher: typeof fetch): Promise<boolean> {
  try {
    const reply = await fetcher('/downloads/updates/v1/stable/' + scope + '.json', {
      method: 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    const size = Number(reply.headers.get('Content-Length'));
    if (!checkedObject(reply) || reply.headers.get('Content-Type') !== 'application/json' ||
        !Number.isSafeInteger(size) || size <= 0 || size > 65536) return false;
    const advisory = await reply.json();
    const parts = scope.split('/');
    return advisory?.schema === 'branespace.application_updates.v1' && advisory.channel === 'production' &&
      advisory.track === 'stable' && advisory.platform === parts[0] && advisory.architecture === parts.at(-1) &&
      (parts[0] !== 'linux' || advisory.linux_distribution === parts.slice(2, -1).join('/')) &&
      Array.isArray(advisory.releases) && advisory.releases.some(
        (release: { installation_owner?: string; version?: string; revision?: number }) =>
          release?.installation_owner === owner && release.version === INSTALLATION.version && release.revision === revision,
      );
  } catch {
    return false;
  }
}

async function linuxPackages(architectures: string[], revision: number, fetcher: typeof fetch): Promise<LinuxPackage[]> {
  const rows = await Promise.all(LINUX_DISTRIBUTIONS.map(async ({ route, label, manager }) => {
    const selected = architectures.filter(arch => route !== 'dnf/rhel/10.3' || arch === 'x86_64');
    const active = await Promise.all(selected.map(arch =>
      publishedOwner('linux/' + route + '/' + arch, manager.toLowerCase(), revision, fetcher)));
    return { label, manager, architectures: selected.filter((_, index) => active[index]) };
  }));
  return rows.filter(row => row.architectures.length);
}

async function directInstaller(platform: Platform, fetcher: typeof fetch): Promise<InstallerAvailability> {
  if (platform === 'windows') {
    const sources = [['x86_64', '/install.ps1'], ['arm64', WINDOWS_ARM64_INSTALLER]] as const;
    const replies = await Promise.all(sources.map(([, path]) => head(path, fetcher)));
    const results = sources.map(([arch], i) => {
      const reply = replies[i];
      if (reply?.status === 404) return 'pending';
      return checkedObject(reply) && reply?.headers.get('Branespace-Installer-Version') === INSTALLATION.version &&
        reply.headers.get('Branespace-Installer-Targets') === 'windows/' + arch ? 'available' : 'unavailable';
    });
    const architectures = sources.filter((_, index) => results[index] === 'available').map(([arch]) => arch);
    const setup = replies[0]?.headers.get('Branespace-Windows-Setup');
    const prefix = '/downloads/windows/production/' + INSTALLATION.version + '/x86_64/';
    const windowsSetup = results[0] === 'available' && setup?.startsWith(prefix) &&
      /^[1-9]\d{0,3}\/(?:setup\/(?:[2-9]|[1-9]\d{1,3})\/)?BranespaceSetup\.exe$/.test(setup.slice(prefix.length)) ? setup : undefined;
    return { direct: architectures.length ? 'available' : results.includes('unavailable') ? 'unavailable' : 'pending',
      architectures, windowsSetup };
  }
  const reply = await head('/install.sh', fetcher);
  if (reply?.status === 404) return { direct: 'pending', architectures: [] };
  const targets = reply?.headers.get('Branespace-Installer-Targets')?.split(',');
  if (reply?.status !== 200 || reply.headers.get('Branespace-Installer-Version') !== INSTALLATION.version ||
      !targets?.length || !targets.every(target => /^(?:macos|linux)\/(?:arm64|x86_64)$/.test(target))) {
    return { direct: 'unavailable', architectures: [] };
  }
  const architectures = targets.filter(target => target.startsWith(platform + '/')).map(target => target.split('/')[1]!);
  if (platform === 'macos' && architectures.includes('arm64')) {
    const image = reply.headers.get('Branespace-Installer-MacOS-Image');
    const prefix = `/downloads/${INSTALLATION.version}/`;
    if (image?.startsWith(prefix) && /^macos-\d{1,3}\.\d{1,3}(?:\.\d{1,3})?\/arm64\/[1-9]\d{0,3}\/Branespace\.dmg$/.test(image.slice(prefix.length))) {
      return { direct: 'available', architectures, macImage: image };
    }
  }
  return { direct: architectures.length ? 'available' : 'pending', architectures };
}

export async function installerAvailability(platform: Platform, fetcher: typeof fetch = fetch): Promise<InstallerAvailability> {
  const [direct, chocolatey] = await Promise.all([
    directInstaller(platform, fetcher),
    platform === 'windows' ? chocolateyAvailability(fetcher) : undefined,
  ]);
  if (platform === 'linux' && direct.direct === 'available') {
    const packages = await linuxPackages(direct.architectures, INSTALLATION.revision, fetcher);
    return { ...direct, linuxPackages: packages };
  }
  return { ...direct, ...chocolatey };
}

export async function publishedMacImage(): Promise<string | undefined> {
  return (await directInstaller('macos', fetch)).macImage;
}

export async function publishedHomebrew(fetcher: typeof fetch = fetch): Promise<boolean> {
  return (await head('/install/homebrew', fetcher))?.status === 204;
}

/** The visitor's desktop system, if the browser says so. Phones and tablets get no guess. */
export function detectPlatform(): Platform | undefined {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform || nav.platform || '';
  const agent = nav.userAgent || '';
  if (/android|iphone|ipad|ipod|\bCrOS\b/i.test(agent) || (/mac/i.test(platform) && navigator.maxTouchPoints > 1)) return;
  if (/win/i.test(platform) || /windows/i.test(agent)) return 'windows';
  if (/mac/i.test(platform) || /mac os/i.test(agent)) return 'macos';
  if (/linux|x11|cros/i.test(platform) || /linux/i.test(agent)) return 'linux';
}
