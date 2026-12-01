import { INSTALLATION } from '@branespace/brand';

export type Platform = 'macos' | 'linux' | 'windows';
type Availability = 'available' | 'pending' | 'unavailable';
type InstallerAvailability = { direct: Availability; architectures: string[]; chocolatey?: Availability; macImage?: string };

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

async function chocolateyAvailability(fetcher: typeof fetch): Promise<Availability> {
  const path = new URL(INSTALLATION.chocolateyPackage).pathname;
  const recipe = await head(path, fetcher);
  if (recipe?.status === 404) return 'pending';
  if (!checkedObject(recipe) || recipe?.headers.get('Content-Type') !== 'application/zip') return 'unavailable';
  // The signed recipe fetches these adjacent files when a new user runs it.
  const folder = path.slice(0, path.lastIndexOf('/') + 1);
  const files = ['payload.json', 'payload.cat', 'application.zip', 'BranespaceInstaller.exe'];
  const companions = await Promise.all(files.map(name => head(folder + name, fetcher)));
  return companions.every(checkedObject) ? 'available' : 'unavailable';
}

export async function installerAvailability(platform: Platform, fetcher: typeof fetch = fetch): Promise<InstallerAvailability> {
  const helper = platform === 'windows' ? '/install.ps1' : '/install.sh';
  const [reply, chocolatey] = await Promise.all([
    head(helper, fetcher), platform === 'windows' ? chocolateyAvailability(fetcher) : undefined,
  ]);
  if (reply?.status === 404) return { direct: 'pending', chocolatey, architectures: [] } as const;
  const targets = reply?.headers.get('Branespace-Installer-Targets')?.split(',');
  if (reply?.status !== 200 || reply.headers.get('Branespace-Installer-Version') !== INSTALLATION.version ||
      !targets?.length || !targets.every(target => /^(?:(?:macos|linux)\/(?:arm64|x86_64)|windows\/x86_64)$/.test(target))) {
    return { direct: 'unavailable', chocolatey, architectures: [] } as const;
  }
  const architectures = targets.filter(target => target.startsWith(platform + '/')).map(target => target.split('/')[1]!);
  if (platform === 'macos' && architectures.includes('arm64')) {
    const image = reply.headers.get('Branespace-Installer-MacOS-Image');
    const prefix = `/downloads/${INSTALLATION.version}/`;
    if (image?.startsWith(prefix) && /^macos-\d{1,3}\.\d{1,3}(?:\.\d{1,3})?\/arm64\/[1-9]\d{0,3}\/Branespace\.dmg$/.test(image.slice(prefix.length))) {
      return { direct: 'available', chocolatey, architectures, macImage: image };
    }
  }
  return { direct: architectures.length ? 'available' : 'pending', chocolatey, architectures } as const;
}
