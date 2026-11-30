export const BRAND = {
  name: 'branespace',
  tagline:
    'AI operating space with 3D UX. 100% agentic, plugin native (not only skills, integrations or extensions), model-agnostic, self-improving, open & fully modular.',
  siteOrigin: 'https://branespace.ai',
  docsOrigin: 'https://docs.branespace.ai',
  registryOrigin: 'https://registry.branespace.ai',
  githubUrl: 'https://github.com/branespaceai',
  repositoryUrl: 'https://github.com/branespaceai/branespace',
  registryDescriptorPath: '/.well-known/branespace-registry.json',
  defaultLocalBranespaceUrl: 'http://127.0.0.1:47371',
} as const;

/** Commands shown in both the installation guide and the landing site. */
const desktopVersion = '0.1.0';
const downloadShell = 'curl -fsSLo install.sh https://branespace.ai/install.sh';
export const INSTALLATION = {
  version: desktopVersion,
  macos: `${downloadShell}\nbash install.sh --version ${desktopVersion}`,
  linux: `${downloadShell}\nsudo bash install.sh --version ${desktopVersion}`,
  windows: 'Invoke-WebRequest https://branespace.ai/install.ps1 -OutFile install.ps1\n.\\install.ps1 -Action Install',
} as const;
