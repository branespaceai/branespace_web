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

/** The application release shown by the public installation guide. */
const desktopVersion = '0.1.0';
const desktopRevision = 1;
const chocolateyCommunityVersion = '0.1.0.3';
const downloadShell = 'curl -fsSLo install.sh https://branespace.ai/install.sh';
/** Verify a downloaded Windows installer in its protected file before invoking it. */
export const windowsInstallerFileVerification = String.raw`    if (-not (Get-Item -LiteralPath $file -Stream * | Where-Object Stream -eq 'Zone.Identifier')) {
        Set-Content -LiteralPath $file -Stream Zone.Identifier -Encoding Ascii -Value '[ZoneTransfer]','ZoneId=3'
    }
    $digest = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($etag -cne ('"sha256:' + $digest + '"')) { throw 'The installer download did not match the release.' }
    $signature = Get-AuthenticodeSignature -LiteralPath $file
    if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode' -or !$signature.TimeStamperCertificate) { throw 'Windows could not verify the signed installer.' }
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $cert = [BitConverter]::ToString($sha.ComputeHash($signature.SignerCertificate.RawData)).Replace('-','') } finally { $sha.Dispose() }
    if ($cert -cne 'C64F3415A57F2D893B92976F8313C69C5D481D44F11EFB7DC0C5891106C225AF') { throw 'The installer publisher did not match Branespace.' }`;

export const windowsPowerShellPolicy = String.raw`    $policy = @(Get-ExecutionPolicy -List)
    if ($policy.Count -ne 5) { throw 'Could not read Windows PowerShell policy.' }
    $options = @()
    if (-not ($policy | Where-Object ExecutionPolicy -ne 'Undefined')) { $options = @('-ExecutionPolicy','AllSigned') }
    $powershell = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe'`;

const windowsCommand = (path: '/install.ps1' | '/install/windows/arm64.ps1') => String.raw`& {
    $ErrorActionPreference = 'Stop'
    $url = 'https://branespace.ai${path}'
    $file = Join-Path ([Environment]::GetFolderPath('ProgramFiles')) ('Branespace-install-' + [guid]::NewGuid() + '.ps1')
    $web = @{Uri=$url; UseBasicParsing=$true; MaximumRedirection=0}
    $etag = (Invoke-WebRequest @web -Method Head).Headers['ETag']
    Invoke-WebRequest @web -OutFile $file
${windowsInstallerFileVerification}
${windowsPowerShellPolicy}
    & $powershell -NoProfile @options -File $file -Action Install
}`;

export const INSTALLATION = {
  version: desktopVersion,
  revision: desktopRevision,
  chocolateyPackage: `https://branespace.ai/downloads/windows/production/${desktopVersion}/x86_64/${desktopRevision}/chocolatey/branespace.${desktopVersion}.${desktopRevision}.nupkg`,
  chocolateyCommunityVersion,
  chocolateyCommunity: `choco install branespace --version=${chocolateyCommunityVersion}`,
  chocolateyCommunityPage: `https://community.chocolatey.org/packages/branespace/${chocolateyCommunityVersion}`,
  chocolateyLocal: 'choco install branespace --source .',
  windowsVerifiedFile: String.raw`.\install.ps1`,
  macos: `${downloadShell}\nbash install.sh --version ${desktopVersion}`,
  linux: `${downloadShell}\nsudo bash install.sh --version ${desktopVersion}`,
  windows: windowsCommand('/install.ps1'),
  windowsArm64: windowsCommand('/install/windows/arm64.ps1'),
} as const;
