import { windowsInstallerFileVerification, windowsPowerShellPolicy } from '@branespace/brand';

// Each pair identifies the public signed installer and its installed direct distribution.json.
const directReleases = [
  ['d108228861adada55f74c13c1f58c712202eebd04b6f5ace3ff3e78ab17327a6', '7e112bb51c2cedac8056999572e7687a483bb524e85ba06ba16db1170874b780'],
  ['72db1bef53a539f5ecfead22908cdbae9bfe256acf357b7aad8bdbeeb3af43de', '49798dc7fe675c568e0b10710aadad0fbbfa1108db37f28799138936e9c6ef1c'],
  ['d461ba167f0600fa491902db634e06f446e71deb8c822530af3e44f7c6280c48', 'c6655fecbf906245235699b6783df4164bec22ecfba6d8e966efd95da6aadeb5'],
] as const;
const releases = directReleases.map(([script, distribution], i) => `        ${i + 1} = @('${script}', '${distribution}')`).join('\n');
const packageVersion = '0.1.0.11';
const packageDigest = '09354106c5276abb6f64b51907dd1d539fdfdfe66bd74fdb20efa2965371ed16';
export const chocolateyAfterRemoval = 'choco install branespace --source . --yes';

export const windowsSwitchToChocolatey = String.raw`& {
    $ErrorActionPreference = 'Stop'
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    if (-not ([Security.Principal.WindowsPrincipal]$identity).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Open Windows PowerShell as administrator.' }
    if (-not [Environment]::Is64BitProcess -or @((Get-CimInstance Win32_Processor).Architecture | Where-Object { $_ -eq 9 }).Count -eq 0) { throw 'Use 64-bit Windows PowerShell on an Intel or AMD PC.' }
    if (-not (Get-Command choco.exe -CommandType Application -ErrorAction SilentlyContinue)) { throw 'Install Chocolatey before switching. Your Branespace installation has been kept.' }
    if (-not (Test-Path -LiteralPath (Join-Path ([Environment]::SystemDirectory) 'MSVCP140.dll') -PathType Leaf)) { throw 'Install the Microsoft Visual C++ x64 Redistributable before switching. Your Branespace installation has been kept.' }
    $programFiles = [Environment]::GetFolderPath('ProgramFiles')
    $app = Join-Path $programFiles 'Branespace'
    $base = 'https://branespace.ai/downloads/windows/production/0.1.0/x86_64'
    $uuid = '\A[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\z'
    $releases = @{
${releases}
    }
${windowsPowerShellPolicy}
    $stage = (New-Item -ItemType Directory -Path (Join-Path $programFiles ('Branespace-Chocolatey-' + [guid]::NewGuid()))).FullName

    $downloaded = [Collections.Generic.List[string]]::new()
    $package = Join-Path $stage 'branespace.${packageVersion}.nupkg'
    $keepPackage = $false

    function Save-OfficialFile($url, $file, $hash) {
        $web = @{Uri=$url; UseBasicParsing=$true; MaximumRedirection=0}
        try {
            $etag = (Invoke-WebRequest @web -Method Head).Headers['ETag']
            if (('"sha256:' + $hash + '"') -cne [string]$etag) { throw 'Unexpected release checksum.' }
            $downloaded.Add($file)
            Invoke-WebRequest @web -OutFile $file
        } catch { throw 'The verified Branespace download is unavailable. Your current installation has been kept.' }
        return $etag
    }
    function Get-VerifiedInstaller([int]$revision) {
        $file = Join-Path $stage ("direct-$revision.ps1")
        $etag = Save-OfficialFile "$base/$revision/install.ps1" $file $releases[$revision][0]
${windowsInstallerFileVerification}
        return $file
    }
    function Read-DirectRevision($directory) {
        if (-not (Test-Path -LiteralPath $directory -PathType Container)) { throw 'No direct Branespace installation was found at the expected location.' }
        $dir = Get-Item -LiteralPath $directory -Force
        if (-not $dir.PSIsContainer -or ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'The original application directory could not be verified.' }
        $item = Get-Item -LiteralPath (Join-Path $dir.FullName 'distribution.json') -Force
        if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.Length -gt 8192) { throw 'The installed release could not be verified.' }
        $dist = Get-Content -LiteralPath $item.FullName -Raw | ConvertFrom-Json
        if ($dist.installation_owner -ceq 'chocolatey') { throw 'Chocolatey already manages Branespace. Use Chocolatey to manage this installation.' }
        if ($dist.revision -isnot [int] -and $dist.revision -isnot [long]) { throw 'The installed release could not be verified.' }
        $revision = [int]$dist.revision
        if (-not $releases.ContainsKey($revision) -or (Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash -ine $releases[$revision][1]) { throw 'This direct release is not recognized. Keep the existing installation.' }
        return $revision
    }
    function Invoke-SignedAction($file, $action, $request) {
        $result = @(& $powershell -NoProfile @options -OutputFormat XML -Command {
            param($installer, $operation, $application, $id)
            $ErrorActionPreference = 'Stop'
            $arguments = @{Action=$operation; ApplicationDirectory=$application}
            if ($id) { $arguments.RepairRequestId = $id }
            & $installer @arguments 6>$null
        } -Args $file,$action,$app,$request)
        if ($LASTEXITCODE -ne 0 -or $result.Count -ne 1) { throw "Branespace could not confirm $action. Keep the installation files for inspection." }
        return $result[0]
    }
    function Confirm-Receipt($receipt, $operation) {
        if ($receipt.completed -isnot [bool] -or -not $receipt.completed -or $receipt.operation -cne $operation -or $receipt.request_id -cnotmatch $uuid -or $receipt.version -cne '0.1.0' -or $receipt.architecture -cne 'x86_64' -or $receipt.application -cne $app) { throw "Branespace could not confirm $operation. Keep the installation files for inspection." }
    }

    try {
        $statusInstaller = Get-VerifiedInstaller 3
        $status = Invoke-SignedAction $statusInstaller 'Status' ''
        if ($status.RunningInstallers -ne 0) { throw 'A Branespace installer is active. Let it finish before switching.' }
        $request = $null
        if ($status.Record -ceq 'absent') {
            if ($status.Request -or $status.Owner -or $status.Journal -cne 'absent' -or $status.Receipt -or $status.RemovalHelper) { throw 'The installation state is uncertain. Keep its files for inspection.' }
            $revision = Read-DirectRevision $app
        } else {
            if ($status.Owner -ceq 'chocolatey') { throw 'Chocolatey already manages Branespace. Keep its package and original transaction.' }
            if ($status.Record -cne 'branespace.windows_package_reservation.v1' -or $status.Owner -cne 'direct' -or $status.Version -cne '0.1.0' -or $status.Request -cnotmatch $uuid -or $status.Journal -in @('absent','unrecognized') -or $status.Receipt -or $status.RemovalHelper) { throw 'The interrupted update could not be identified. Keep its files for inspection.' }
            $request = $status.Request
            $revision = Read-DirectRevision "$app.branespace-worker.$request"
            if ($status.Revision -ne $revision -or $status.RecoveryInstaller -cne "$base/$revision/install.ps1" -or $status.RepairArguments -cne "-Action Repair -RepairRequestId $request") { throw 'The original signed repair could not be verified.' }
        }
        $installer = if ($revision -eq 3) { $statusInstaller } else { Get-VerifiedInstaller $revision }
        $null = Save-OfficialFile "$base/11/chocolatey/branespace.${packageVersion}.nupkg" $package '${packageDigest}'
        if ((Get-Item -LiteralPath $package).Length -ne 30526 -or (Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash -ine '${packageDigest}') { throw 'The official Chocolatey package could not be verified. Keep the existing installation.' }
        if ($request) {
            $repair = Invoke-SignedAction $installer 'Repair' $request
            Confirm-Receipt $repair 'repair'
            if ($repair.request_id -cne $request) { throw 'The original update did not confirm repair.' }
        }
        $ready = Invoke-SignedAction $statusInstaller 'Status' ''
        if ($ready.Record -cne 'absent' -or $ready.RunningInstallers -ne 0 -or (Read-DirectRevision $app) -ne $revision) { throw 'The direct installation is still unsettled. Keep its files for inspection.' }
        $removed = Invoke-SignedAction $installer 'Uninstall' ''
        Confirm-Receipt $removed 'remove'
        if ($removed.request_id -ceq $request -or (Test-Path -LiteralPath $app)) { throw 'Branespace could not confirm the original application was removed.' }
        Set-Location -LiteralPath $stage
        $keepPackage = $true
        Write-Host 'Branespace was removed. Your workspaces were kept. Run this command in the same window:'
        Write-Output '${chocolateyAfterRemoval}'
    } finally {
        foreach ($download in $downloaded) {
            if ($keepPackage -and $download -ceq $package) { continue }
            try { [IO.File]::Delete($download) } catch { Write-Warning "Could not remove the temporary download: $download" }
        }
        if (-not $keepPackage) {
            try { [IO.Directory]::Delete($stage, $false) } catch { Write-Warning "Temporary download folder retained: $stage" }
        }
    }
}`;
