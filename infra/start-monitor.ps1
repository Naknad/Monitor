# SPDX-License-Identifier: AGPL-3.0-only
# Starts the Monitor appliance: boots the headless VM, deploys the current SPA
# build and opens the web UI. The Zabbix PHP frontend stays disabled; Apache
# serves only the SPA and api_jsonrpc.php.
[CmdletBinding()]
param(
  [string]$VmName = 'Monitor',
  [string]$WorkDir = (Join-Path $env:LOCALAPPDATA 'monitor-vm'),
  [int]$SshPort = 2222,
  [int]$HttpPort = 8080,
  [string]$BindAddress = '127.0.0.1',
  [string]$VBoxManage = '',
  [string]$WebDist = '',
  [switch]$SkipBuild,
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
function Log([string]$Message) { Write-Host "[monitor] $Message" }

function Resolve-VBoxManage {
  if ($VBoxManage -ne '') { return $VBoxManage }
  $command = Get-Command VBoxManage.exe -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  $default = 'C:\Program Files\Oracle\VirtualBox\VBoxManage.exe'
  if (Test-Path $default) { return $default }
  throw 'VBoxManage.exe not found. Install VirtualBox or pass -VBoxManage.'
}

$vbox = Resolve-VBoxManage

$vmExists = (& $vbox list vms) -match "`"$VmName`""
if (-not $vmExists) {
  throw "VM $VmName not found. Create it first: infra\setup-monitor-vm.ps1"
}

$state = (& $vbox showvminfo $VmName --machinereadable | Select-String '^VMState=').ToString()
if ($state -notmatch 'running') {
  Log "starting VM $VmName headless"
  & $vbox startvm $VmName --type headless | Out-Null
} else {
  Log "VM $VmName already running"
}

$keyPath = Join-Path $WorkDir 'vm_key'
$sshArgs = @(
  '-i', $keyPath,
  '-o', "UserKnownHostsFile=$(Join-Path $WorkDir 'known_hosts')",
  '-o', 'StrictHostKeyChecking=accept-new',
  '-o', 'ConnectTimeout=10',
  '-p', $SshPort,
  "ubuntu@$BindAddress"
)

Log 'waiting for SSH'
$ready = $false
for ($i = 0; $i -lt 60; $i++) {
  # PS 5.1 turns redirected native stderr into a terminating error under
  # ErrorActionPreference=Stop; SSH banner noise during boot is expected.
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & ssh.exe @sshArgs 'test -f /var/lib/monitor-provisioned' 2>$null | Out-Null
  $sshExitCode = $LASTEXITCODE
  $ErrorActionPreference = $previousPreference
  if ($sshExitCode -eq 0) { $ready = $true; break }
  Start-Sleep -Seconds 5
}
if (-not $ready) {
  throw "VM is not provisioned or unreachable over SSH. Run infra\setup-monitor-vm.ps1 first."
}

& (Join-Path $PSScriptRoot 'deploy-monitor-web.ps1') -WorkDir $WorkDir -SshPort $SshPort `
  -BindAddress $BindAddress -WebDist $WebDist -SkipBuild:$SkipBuild

$url = "http://${BindAddress}:${HttpPort}/"
Log "Monitor is up: $url"
Log "login: Admin / admin_password from $(Join-Path $WorkDir 'credentials.json')"
if (-not $NoBrowser) { Start-Process $url }
