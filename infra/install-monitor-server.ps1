# SPDX-License-Identifier: AGPL-3.0-only
# One-launch Monitor server installer for Windows. Double-click the .exe (or the
# .cmd in the payload): it elevates, installs VirtualBox and the OpenSSH client if
# missing, deploys the bundled pre-built SPA (no Node.js needed), creates the
# headless appliance VM, registers logon autostart and opens the web UI.
#
# Distribution payload (built by build-installers.ps1) is this script + the infra
# scripts + web-dist.zip. The payload is copied to %LOCALAPPDATA%\monitor-setup so
# it survives the self-extractor's temp cleanup.
[CmdletBinding()]
param(
  [string]$WorkDir = (Join-Path $env:LOCALAPPDATA 'monitor-vm'),
  [int]$SshPort = 2222,
  [int]$HttpPort = 8080,
  [string]$BindAddress = '127.0.0.1',
  # LAN-first: agents on other machines connect out of the box (firewall: LocalSubnet).
  [string]$AgentBindAddress = '0.0.0.0',
  # IP baked into the generated agent installer; auto-detected (LAN IP) when empty.
  [string]$AgentServerIP = '',
  [switch]$NoBrowser,
  [switch]$NoAutoStart
)

$ErrorActionPreference = 'Stop'
function Log([string]$Message) { Write-Host "[monitor-setup] $Message" }

$persist = Join-Path $env:LOCALAPPDATA 'monitor-setup'
$fwd = "-WorkDir `"$WorkDir`" -SshPort $SshPort -HttpPort $HttpPort -BindAddress $BindAddress -AgentBindAddress `"$AgentBindAddress`" -AgentServerIP `"$AgentServerIP`""
if ($NoBrowser) { $fwd += ' -NoBrowser' }
if ($NoAutoStart) { $fwd += ' -NoAutoStart' }

# Stage 1: running from the extractor's temp dir -> copy payload to a persistent
# location and relaunch from there (the temp dir is deleted once we exit).
if ($PSScriptRoot -ne $persist) {
  New-Item -ItemType Directory -Force -Path $persist | Out-Null
  Copy-Item -Path (Join-Path $PSScriptRoot '*') -Destination $persist -Recurse -Force
  $self = Join-Path $persist 'install-monitor-server.ps1'
  Log 'launching installer (UAC prompt)'
  Start-Process powershell -Verb RunAs -ArgumentList "-NoExit -NoProfile -ExecutionPolicy Bypass -File `"$self`" $fwd"
  exit
}

# Stage 2: in the persistent dir -> ensure administrator rights.
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Log 'requesting administrator rights (UAC prompt)'
  Start-Process powershell -Verb RunAs -ArgumentList "-NoExit -NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" $fwd"
  exit
}

function Resolve-VBoxManage {
  $command = Get-Command VBoxManage.exe -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  $default = 'C:\Program Files\Oracle\VirtualBox\VBoxManage.exe'
  if (Test-Path $default) { return $default }
  return $null
}

# The host's LAN IPv4: prefer the interface carrying the default route, skip
# loopback/link-local and virtual adapters. Agents connect to this IP:10051.
function Get-LanIPv4 {
  $route = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
    Sort-Object -Property RouteMetric | Select-Object -First 1
  if ($route) {
    $addr = Get-NetIPAddress -InterfaceIndex $route.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
      Select-Object -First 1
    if ($addr) { return $addr.IPAddress }
  }
  $fallback = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
      $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and
      $_.InterfaceAlias -notmatch 'VirtualBox|VMware|vEthernet|Loopback'
    } | Select-Object -First 1
  if ($fallback) { return $fallback.IPAddress }
  return $null
}

try {
  # VirtualBox: install via winget when absent.
  $vbox = Resolve-VBoxManage
  if (-not $vbox) {
    Log 'VirtualBox not found - installing via winget (a few minutes)'
    if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) {
      throw 'winget not found. Install VirtualBox manually: https://www.virtualbox.org/wiki/Downloads'
    }
    & winget.exe install --id Oracle.VirtualBox -e --silent --disable-interactivity `
      --accept-source-agreements --accept-package-agreements
    $vbox = Resolve-VBoxManage
    if (-not $vbox) { throw 'VirtualBox installation did not produce VBoxManage.exe. Reboot and re-run.' }
  }
  Log "VirtualBox: $vbox"

  # OpenSSH client (ssh/scp/ssh-keygen): built into Windows 10+, install if missing.
  $needSsh = $false
  foreach ($tool in @('ssh.exe', 'scp.exe', 'ssh-keygen.exe')) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { $needSsh = $true }
  }
  if ($needSsh) {
    Log 'installing the OpenSSH client (Windows capability)'
    Add-WindowsCapability -Online -Name 'OpenSSH.Client~~~~0.0.1.0' | Out-Null
  }
  foreach ($tool in @('ssh.exe', 'scp.exe', 'ssh-keygen.exe', 'curl.exe', 'tar.exe')) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
      throw "$tool not found. Install the OpenSSH client (Settings -> Optional features)."
    }
  }

  # Unpack the bundled pre-built SPA.
  $zip = Join-Path $persist 'web-dist.zip'
  if (-not (Test-Path $zip)) { throw "web-dist.zip not found in $persist (corrupt installer payload)." }
  $distDir = Join-Path $persist 'web-dist'
  if (Test-Path $distDir) { Remove-Item $distDir -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $distDir | Out-Null
  Log 'unpacking the Monitor web UI'
  # tar.exe extracts zip reliably; PS 5.1 Expand-Archive is broken on some .NET builds.
  & tar.exe -xf $zip -C $distDir
  if ($LASTEXITCODE -ne 0) { throw 'failed to unpack web-dist.zip' }

  # Provision the appliance and deploy the SPA.
  $setup = Join-Path $persist 'setup-monitor-vm.ps1'
  $setupArgs = @{
    WorkDir          = $WorkDir
    SshPort          = $SshPort
    HttpPort         = $HttpPort
    BindAddress      = $BindAddress
    AgentBindAddress = $AgentBindAddress
    VBoxManage       = $vbox
    WebDist          = $distDir
  }
  if (-not $NoAutoStart) { $setupArgs.AutoStart = $true }
  & $setup @setupArgs

  # Active-agent auto-registration: agents register themselves, no manual step.
  & (Join-Path $persist 'setup-monitor-autoreg.ps1') -WorkDir $WorkDir

  # Desktop shortcut: one click boots the VM, redeploys the bundled SPA, opens the UI.
  $startScript = Join-Path $persist 'start-monitor.ps1'
  $distArg = Join-Path $persist 'web-dist'
  $lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Monitor.lnk'
  $ws = New-Object -ComObject WScript.Shell
  $sc = $ws.CreateShortcut($lnk)
  $sc.TargetPath = 'powershell.exe'
  $sc.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$startScript`" -WebDist `"$distArg`" -HttpPort $HttpPort -BindAddress $BindAddress"
  $sc.WorkingDirectory = $persist
  $sc.Description = 'Start Monitor and open the web UI'
  $sc.Save()
  Log "desktop shortcut created: $lnk"

  # Generate an agent installer with this host's LAN IP baked in: on a monitored
  # PC it is just double-click + UAC. Best-effort; never fails the server install.
  try {
    $agentIp = if ($AgentServerIP -ne '') { $AgentServerIP } else { Get-LanIPv4 }
    $builder = Join-Path $persist 'build-agent-installer.ps1'
    $agentExe = Join-Path $persist 'Monitor-Agent-Setup.exe'
    if ($agentIp) {
      & $builder -ServerIP $agentIp -OutputExe $agentExe
    } else {
      Log 'could not auto-detect a LAN IP - building a generic agent installer (asks for the IP)'
      & $builder -OutputExe $agentExe
    }
    $desktopAgent = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Monitor-Agent-Setup.exe'
    Copy-Item $agentExe $desktopAgent -Force
    Log "agent installer ready: $desktopAgent"
    if ($agentIp) {
      Log "copy it to a monitored PC and double-click (server IP $agentIp is baked in, no input needed)"
    } else {
      Log 'copy it to a monitored PC and double-click; type this host''s LAN IP when asked'
    }
  } catch {
    Log "WARNING: could not build the agent installer: $_"
    Log 'You can build it later: infra\build-agent-installer.ps1 -ServerIP <this host LAN IP>'
  }

  # Stop script on the Desktop: one double-click shuts the server down + removes autostart.
  $stopBat = Join-Path $persist 'stop-monitor.bat'
  if (Test-Path $stopBat) {
    $desktopStop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'stop-monitor.bat'
    Copy-Item $stopBat $desktopStop -Force
    Log "stop script ready: $desktopStop"
  }

  $url = "http://${BindAddress}:${HttpPort}/"
  Log "Monitor is ready: $url"
  Log "login: Admin / admin_password from $(Join-Path $WorkDir 'credentials.json')"
  Log 'Monitor starts automatically at logon; the VM runs headless in the background.'
  if (-not $NoBrowser) { Start-Process $url }
} catch {
  Write-Host "[monitor-setup] ERROR: $_" -ForegroundColor Red
  Write-Host 'See the messages above. Re-run the installer after fixing the issue.' -ForegroundColor Yellow
  exit 1
}
