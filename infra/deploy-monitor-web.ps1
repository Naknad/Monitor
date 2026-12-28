# SPDX-License-Identifier: AGPL-3.0-only
# Builds the Monitor SPA (web/) and deploys it into the appliance VM, replacing
# the Zabbix PHP UI. Shared by setup-monitor-vm.ps1 and start-monitor.ps1.
[CmdletBinding()]
param(
  [string]$WorkDir = (Join-Path $env:LOCALAPPDATA 'monitor-vm'),
  [int]$SshPort = 2222,
  [string]$BindAddress = '127.0.0.1',
  [string]$WebDist = '',
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
function Log([string]$Message) { Write-Host "[monitor-web] $Message" }

foreach ($tool in @('ssh.exe', 'scp.exe', 'tar.exe')) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
    throw "$tool not found. Install the OpenSSH client (Windows optional feature); tar ships with Windows 10+."
  }
}

# -WebDist points at a pre-built SPA (bundled by the installer): no Node needed.
if ($WebDist -ne '') {
  $distDir = $WebDist
} else {
  $distDir = Join-Path (Join-Path (Split-Path $PSScriptRoot -Parent) 'web') 'dist'
}

if (-not $SkipBuild -and $WebDist -eq '') {
  if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw 'npm not found. Install Node.js 22+ or pass -WebDist / -SkipBuild with a pre-built dist.'
  }
  $webDir = Join-Path (Split-Path $PSScriptRoot -Parent) 'web'
  Push-Location $webDir
  try {
    if (-not (Test-Path (Join-Path $webDir 'node_modules'))) {
      Log 'installing web dependencies (npm ci)'
      & npm.cmd ci
      if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
    }
    Log 'building SPA (npm run build)'
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'SPA build failed' }
  } finally {
    Pop-Location
  }
}
if (-not (Test-Path (Join-Path $distDir 'index.html'))) {
  throw "SPA dist not found at $distDir (index.html missing). Build web/ or pass -WebDist."
}

$keyPath = Join-Path $WorkDir 'vm_key'
if (-not (Test-Path $keyPath)) {
  throw "SSH key not found: $keyPath. Run setup-monitor-vm.ps1 first."
}
$knownHosts = Join-Path $WorkDir 'known_hosts'

$tarPath = Join-Path $WorkDir 'monitor-web.tar.gz'
& tar.exe -czf $tarPath -C $distDir .
if ($LASTEXITCODE -ne 0) { throw 'failed to pack web/dist' }

$guestScript = Join-Path $PSScriptRoot 'monitor-web.sh'
Log 'uploading SPA to the VM'
& scp.exe -i $keyPath -o "UserKnownHostsFile=$knownHosts" -o StrictHostKeyChecking=accept-new `
  -P $SshPort $tarPath $guestScript "ubuntu@${BindAddress}:/tmp/" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'SPA upload failed' }

Log 'switching Apache to the Monitor SPA'
& ssh.exe -i $keyPath -o "UserKnownHostsFile=$knownHosts" -o StrictHostKeyChecking=accept-new `
  -p $SshPort "ubuntu@$BindAddress" 'bash /tmp/monitor-web.sh /tmp/monitor-web.tar.gz'
if ($LASTEXITCODE -ne 0) { throw 'guest web deploy failed' }
Log 'SPA deployed; Apache serves Monitor at /'
