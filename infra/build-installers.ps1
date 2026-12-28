# SPDX-License-Identifier: AGPL-3.0-only
# Builds the SPA and packages the server and agent installers into self-extracting
# .exe files. The SFX stub (sfx-stub.cs) is compiled with the built-in .NET Framework
# csc.exe, so no third-party tools are needed. Run on the development machine (needs
# Node.js); the resulting exes are self-contained and need nothing on the target.
#
#   powershell -ExecutionPolicy Bypass -File infra\build-installers.ps1
#   -> release\Monitor-Server-Setup.exe, release\Monitor-Agent-Setup.exe
[CmdletBinding()]
param(
  [string]$OutputDir = '',
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
function Log([string]$Message) { Write-Host "[build-installers] $Message" }

$repo = Split-Path $PSScriptRoot -Parent
$infra = $PSScriptRoot
if ($OutputDir -eq '') { $OutputDir = Join-Path $repo 'release' }
$web = Join-Path $repo 'web'
$dist = Join-Path $web 'dist'

function Resolve-Csc {
  foreach ($p in @(
    'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe',
    'C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe'
  )) {
    if (Test-Path $p) { return $p }
  }
  throw 'csc.exe (.NET Framework 4.x) not found.'
}
$csc = Resolve-Csc
$stubTemplate = Join-Path $infra 'sfx-stub.cs'

if (-not $SkipBuild) {
  if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw 'npm not found. Install Node.js 22+.' }
  Push-Location $web
  try {
    if (-not (Test-Path (Join-Path $web 'node_modules'))) {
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
if (-not (Test-Path (Join-Path $dist 'index.html'))) {
  throw 'web/dist/index.html missing. Build web/ first or run without -SkipBuild.'
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$webZip = Join-Path $OutputDir 'web-dist.zip'
if (Test-Path $webZip) { Remove-Item $webZip -Force }
Log 'packing web/dist -> web-dist.zip'
Compress-Archive -Path (Join-Path $dist '*') -DestinationPath $webZip

function New-StageDir([string]$Name, [string[]]$Files, [string]$Extra) {
  $dir = Join-Path $env:TEMP "monitor-stage-$Name"
  if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  foreach ($f in $Files) { Copy-Item (Join-Path $infra $f) $dir }
  if ($Extra) { Copy-Item $Extra $dir }
  return $dir
}

function New-SfxExe([string]$StageDir, [string]$OutExe, [string]$Subdir, [string]$Launcher) {
  $base = [IO.Path]::GetFileNameWithoutExtension($OutExe)
  $work = Join-Path $env:TEMP "monitor-sfx-$base"
  if (Test-Path $work) { Remove-Item $work -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $work | Out-Null

  $payload = Join-Path $work 'payload.zip'
  Compress-Archive -Path (Join-Path $StageDir '*') -DestinationPath $payload

  $stubCs = Join-Path $work 'stub.cs'
  $src = (Get-Content $stubTemplate -Raw).Replace('__SUBDIR__', $Subdir).Replace('__LAUNCHER__', $Launcher)
  Set-Content -Path $stubCs -Value $src -Encoding UTF8
  $stubExe = Join-Path $work 'stub.exe'
  Log "compiling SFX stub for $base"
  & $csc /nologo /target:exe /optimize+ /reference:System.IO.Compression.dll `
    /reference:System.IO.Compression.FileSystem.dll /out:$stubExe $stubCs
  if ($LASTEXITCODE -ne 0) { throw "csc failed for $OutExe" }

  # exe = stub + payload zip + footer [int64 length][magic "MNSFX001"]
  $stubBytes = [IO.File]::ReadAllBytes($stubExe)
  $payloadBytes = [IO.File]::ReadAllBytes($payload)
  $footer = [BitConverter]::GetBytes([long]$payloadBytes.Length) + [Text.Encoding]::ASCII.GetBytes('MNSFX001')
  [IO.File]::WriteAllBytes($OutExe, ($stubBytes + $payloadBytes + $footer))
  Log "built $([IO.Path]::GetFileName($OutExe)) ($([math]::Round((Get-Item $OutExe).Length / 1KB)) KB)"
}

$serverFiles = @(
  'install-monitor-server.ps1', 'install-monitor-server.cmd',
  'setup-monitor-vm.ps1', 'deploy-monitor-web.ps1', 'start-monitor.ps1',
  'provision-monitor.sh', 'monitor-web.sh', 'register-monitor-host.ps1',
  'setup-monitor-autoreg.ps1', 'install-monitor-agent.ps1', 'sfx-stub.cs', 'build-agent-installer.ps1',
  'stop-monitor.bat'
)
$stageServer = New-StageDir 'server' $serverFiles $webZip
New-SfxExe $stageServer (Join-Path $OutputDir 'Monitor-Server-Setup.exe') 'monitor-setup' 'install-monitor-server.cmd'

& (Join-Path $infra 'build-agent-installer.ps1') -OutputExe (Join-Path $OutputDir 'Monitor-Agent-Setup.exe')

Copy-Item (Join-Path $infra 'stop-monitor.bat') (Join-Path $OutputDir 'stop-monitor.bat') -Force

Log 'done'
Write-Host ''
Write-Host "  Server:  $(Join-Path $OutputDir 'Monitor-Server-Setup.exe')"
Write-Host "  Agent:   $(Join-Path $OutputDir 'Monitor-Agent-Setup.exe')"
Write-Host "  Stop:    $(Join-Path $OutputDir 'stop-monitor.bat')"
Write-Host ''
Write-Host '  Server exe: double-click -> installs VirtualBox/OpenSSH if needed, creates the VM,'
Write-Host '              deploys the bundled SPA, adds a desktop shortcut, opens the web UI.'
Write-Host '  Agent exe:  double-click on a monitored PC -> type the server IP -> installs the agent.'
Write-Host '  Stop bat:   double-click -> shuts down the VM and removes logon autostart.'
