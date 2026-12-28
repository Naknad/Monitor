# SPDX-License-Identifier: AGPL-3.0-only
# Builds a Monitor agent installer .exe (self-extracting, compiled with the built-in
# .NET csc.exe). With -ServerIP the address is baked into the launcher, so the target
# PC needs only a double-click + UAC. Without -ServerIP the exe asks for the IP.
#
#   powershell -ExecutionPolicy Bypass -File infra\build-agent-installer.ps1 -ServerIP 192.168.1.10
[CmdletBinding()]
param(
  [string]$ServerIP = '',
  [string]$OutputExe = '',
  [string]$Version = '8.0.1'
)

$ErrorActionPreference = 'Stop'
function Log([string]$Message) { Write-Host "[agent-installer] $Message" }

$infra = $PSScriptRoot
if ($OutputExe -eq '') {
  $name = if ($ServerIP -ne '') { "Monitor-Agent-Setup-$ServerIP.exe" } else { 'Monitor-Agent-Setup.exe' }
  $OutputExe = Join-Path (Join-Path (Split-Path $infra -Parent) 'release') $name
}
$outDir = Split-Path $OutputExe -Parent
if ($outDir -and -not (Test-Path $outDir)) { New-Item -ItemType Directory -Force -Path $outDir | Out-Null }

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
$agentScript = Join-Path $infra 'install-monitor-agent.ps1'
foreach ($f in @($stubTemplate, $agentScript)) {
  if (-not (Test-Path $f)) { throw "required file missing: $f" }
}

$work = Join-Path $env:TEMP 'monitor-agent-build'
if (Test-Path $work) { Remove-Item $work -Recurse -Force }
$stage = Join-Path $work 'stage'
New-Item -ItemType Directory -Force -Path $stage | Out-Null
Copy-Item $agentScript $stage

# Launcher: pass the baked server IP (and version) so no prompt is needed.
$cmdArgs = ''
if ($ServerIP -ne '') { $cmdArgs += " $ServerIP" }
if ($Version -ne '8.0.1') { $cmdArgs += " -Version $Version" }
$cmd = "@echo off`r`nrem SPDX-License-Identifier: AGPL-3.0-only`r`npowershell -NoProfile -ExecutionPolicy Bypass -File `"%~dp0install-monitor-agent.ps1`"$cmdArgs %*`r`n"
Set-Content -Path (Join-Path $stage 'install-monitor-agent.cmd') -Value $cmd -Encoding ASCII

$payload = Join-Path $work 'payload.zip'
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $payload

$stubCs = Join-Path $work 'stub.cs'
$src = (Get-Content $stubTemplate -Raw).Replace('__SUBDIR__', 'monitor-agent-setup').Replace('__LAUNCHER__', 'install-monitor-agent.cmd')
Set-Content -Path $stubCs -Value $src -Encoding UTF8
$stubExe = Join-Path $work 'stub.exe'
Log 'compiling SFX stub'
& $csc /nologo /target:exe /optimize+ /reference:System.IO.Compression.dll `
  /reference:System.IO.Compression.FileSystem.dll /out:$stubExe $stubCs
if ($LASTEXITCODE -ne 0) { throw 'csc failed' }

$stubBytes = [IO.File]::ReadAllBytes($stubExe)
$payloadBytes = [IO.File]::ReadAllBytes($payload)
$footer = [BitConverter]::GetBytes([long]$payloadBytes.Length) + [Text.Encoding]::ASCII.GetBytes('MNSFX001')
[IO.File]::WriteAllBytes($OutputExe, ($stubBytes + $payloadBytes + $footer))
$label = if ($ServerIP -ne '') { "server IP $ServerIP baked in" } else { 'asks for the server IP' }
Log "built $OutputExe ($label, $([math]::Round((Get-Item $OutputExe).Length / 1KB)) KB)"
