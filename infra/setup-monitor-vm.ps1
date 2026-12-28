# SPDX-License-Identifier: AGPL-3.0-only
# Creates and provisions a headless VirtualBox appliance: Zabbix 8.0 backend
# (Ubuntu 24.04 cloud image + PostgreSQL) serving the Monitor SPA; the Zabbix
# PHP UI is disabled, only api_jsonrpc.php remains. Idempotent: safe to re-run.
[CmdletBinding()]
param(
  [string]$VmName = 'Monitor',
  [string]$WorkDir = (Join-Path $env:LOCALAPPDATA 'monitor-vm'),
  [int]$SshPort = 2222,
  [int]$HttpPort = 8080,
  [string]$BindAddress = '127.0.0.1',
  [string]$AgentBindAddress = '127.0.0.1',
  [int]$MemoryMB = 4096,
  [int]$Cpus = 2,
  [int]$DiskGB = 20,
  [string]$VBoxManage = '',
  [string]$WebDist = '',
  [switch]$AutoStart
)

$ErrorActionPreference = 'Stop'
$ImageUrl = 'https://cloud-images.ubuntu.com/releases/24.04/release/ubuntu-24.04-server-cloudimg-amd64.img'

function Log([string]$Message) { Write-Host "[monitor-vm] $Message" }

function Resolve-VBoxManage {
  if ($VBoxManage -ne '') { return $VBoxManage }
  $command = Get-Command VBoxManage.exe -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  $default = 'C:\Program Files\Oracle\VirtualBox\VBoxManage.exe'
  if (Test-Path $default) { return $default }
  throw 'VBoxManage.exe not found. Install VirtualBox or pass -VBoxManage.'
}

function New-RandomPassword {
  -join ((48..57) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ })
}

function Invoke-Api([string]$Url, [string]$Method, $Params, [string]$Token) {
  $headers = @{ 'Content-Type' = 'application/json-rpc' }
  if ($Token) { $headers.Authorization = "Bearer $Token" }
  $body = @{ jsonrpc = '2.0'; method = $Method; params = $Params; id = 1 } | ConvertTo-Json -Depth 10
  $response = Invoke-RestMethod -Uri $Url -Method Post -Headers $headers -Body $body
  if ($response.error) { throw "$Method failed: $($response.error.data)" }
  return $response.result
}

function New-SeedIso([string]$SourceDir, [string]$IsoPath) {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;

public static class IsoStream
{
    public static byte[] ReadAll(object comStream, int size)
    {
        IStream stream = (IStream)comStream;
        byte[] buffer = new byte[size];
        IntPtr bytesReadPtr = Marshal.AllocHGlobal(sizeof(int));
        try
        {
            stream.Read(buffer, size, bytesReadPtr);
            return buffer;
        }
        finally
        {
            Marshal.FreeHGlobal(bytesReadPtr);
        }
    }
}
'@
  $fsi = New-Object -ComObject IMAPI2FS.MsftFileSystemImage
  $fsi.VolumeName = 'cidata'
  $fsi.FileSystemsToCreate = 3
  $fsi.Root.AddTree($SourceDir, $false)
  $result = $fsi.CreateResultImage()
  $size = [int]$result.TotalBlocks * 2048
  $bytes = [IsoStream]::ReadAll($result.ImageStream, $size)
  [System.IO.File]::WriteAllBytes($IsoPath, $bytes)
}

# Applies a named NAT forward on a running VM; delete+add keeps re-runs idempotent
# and lets a changed bind address take effect without recreating the VM.
function Set-NatRule([string]$Name, [string]$Bind, [int]$HostPort, [int]$GuestPort) {
  # PS 5.1 turns redirected native stderr into a terminating error under
  # ErrorActionPreference=Stop; deleting an absent rule is an expected no-op.
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & $vbox controlvm $VmName natpf1 delete $Name 2>$null | Out-Null
  $ErrorActionPreference = $previousPreference
  & $vbox controlvm $VmName natpf1 "$Name,tcp,$Bind,$HostPort,,$GuestPort" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "failed to apply NAT rule $Name" }
}

$vbox = Resolve-VBoxManage
Log "using $vbox"
foreach ($tool in @('ssh.exe', 'scp.exe', 'ssh-keygen.exe', 'curl.exe')) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
    throw "$tool not found. Install the OpenSSH client (Windows optional feature) and curl."
  }
}

New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
# WorkDir holds the SSH key and generated passwords: restrict it to the current user.
& icacls $WorkDir /inheritance:r /grant:r "${env:USERNAME}:(OI)(CI)F" | Out-Null

$imagePath = Join-Path $WorkDir 'ubuntu-24.04-cloudimg-amd64.img'
if (-not (Test-Path $imagePath)) {
  Log 'downloading Ubuntu 24.04 cloud image (~600 MB)'
  & curl.exe -L --retry 3 --fail -o $imagePath $ImageUrl
  if ($LASTEXITCODE -ne 0) { throw 'cloud image download failed' }
}

$keyPath = Join-Path $WorkDir 'vm_key'
if (-not (Test-Path $keyPath)) {
  # PowerShell 5.1 drops empty native arguments; '""' survives as an empty passphrase.
  & ssh-keygen -t ed25519 -f $keyPath -N '""' -C 'monitor-vm' | Out-Null
}
$publicKey = (Get-Content "$keyPath.pub" -Raw).Trim()

$seedDir = Join-Path $WorkDir 'seed'
New-Item -ItemType Directory -Force -Path $seedDir | Out-Null
Set-Content -Path (Join-Path $seedDir 'meta-data') -Value "instance-id: $VmName-01`nlocal-hostname: monitor`n"
Set-Content -Path (Join-Path $seedDir 'user-data') -Value @"
#cloud-config
hostname: monitor
manage_etc_hosts: true
ssh_authorized_keys:
  - $publicKey
ssh_pwauth: false
disable_root: true
package_update: true
packages:
  - curl
  - ca-certificates
"@
$isoPath = Join-Path $WorkDir 'seed.iso'
New-SeedIso -SourceDir $seedDir -IsoPath $isoPath
Log "seed ISO ready: $isoPath"

$vmExists = (& $vbox list vms) -match "`"$VmName`""
if (-not $vmExists) {
  Log "creating VM $VmName"
  & $vbox createvm --name $VmName --ostype Ubuntu_64 --register --basefolder $WorkDir | Out-Null
  & $vbox modifyvm $VmName --memory $MemoryMB --cpus $Cpus --vram 16 --nic1 nat `
    --boot1 disk --boot2 dvd | Out-Null
  $vdiPath = Join-Path $WorkDir "$VmName.vdi"
  & $vbox clonemedium disk $imagePath $vdiPath --format VDI | Out-Null
  & $vbox modifymedium disk $vdiPath --resize ($DiskGB * 1024) | Out-Null
  & $vbox storagectl $VmName --name SATA --add sata --portcount 2 --hostiocache on | Out-Null
  & $vbox storageattach $VmName --storagectl SATA --port 0 --device 0 --type hdd --medium $vdiPath | Out-Null
  & $vbox storageattach $VmName --storagectl SATA --port 1 --device 0 --type dvddrive --medium $isoPath | Out-Null
} else {
  Log "VM $VmName already exists, reusing it"
}

$state = (& $vbox showvminfo $VmName --machinereadable | Select-String '^VMState=').ToString()
if ($state -notmatch 'running') {
  Log 'starting VM headless'
  & $vbox startvm $VmName --type headless | Out-Null
}

Log 'applying NAT port forwards'
Set-NatRule 'ssh' $BindAddress $SshPort 22
Set-NatRule 'http' $BindAddress $HttpPort 80
# 10051 serves active checks and trapper/sender; passive checks are outbound
# from the server and need no forward.
Set-NatRule 'agent-active' $AgentBindAddress 10051 10051

if ($AgentBindAddress -ne '127.0.0.1') {
  $firewallRuleName = 'Monitor agent active (TCP 10051)'
  try {
    if (-not (Get-NetFirewallRule -DisplayName $firewallRuleName -ErrorAction SilentlyContinue)) {
      New-NetFirewallRule -DisplayName $firewallRuleName -Direction Inbound -Protocol TCP `
        -LocalPort 10051 -RemoteAddress LocalSubnet -Action Allow | Out-Null
      Log "Windows Firewall rule added: $firewallRuleName (LocalSubnet)"
    }
  } catch {
    Log 'WARNING: could not add the firewall rule (needs an elevated shell). Run manually:'
    Log "  New-NetFirewallRule -DisplayName '$firewallRuleName' -Direction Inbound -Protocol TCP -LocalPort 10051 -RemoteAddress LocalSubnet -Action Allow"
  }
}

$sshArgs = @(
  '-i', $keyPath,
  '-o', "UserKnownHostsFile=$(Join-Path $WorkDir 'known_hosts')",
  '-o', 'StrictHostKeyChecking=accept-new',
  '-o', 'ConnectTimeout=10',
  '-p', $SshPort,
  "ubuntu@$BindAddress"
)

Log 'waiting for SSH and cloud-init'
$ready = $false
for ($i = 0; $i -lt 60; $i++) {
  # PS 5.1 turns redirected native stderr into a terminating error under
  # ErrorActionPreference=Stop; SSH banner noise during boot is expected.
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & ssh.exe @sshArgs 'cloud-init status --wait' 2>$null | Out-Null
  $sshExitCode = $LASTEXITCODE
  $ErrorActionPreference = $previousPreference
  if ($sshExitCode -eq 0) { $ready = $true; break }
  Start-Sleep -Seconds 5
}
if (-not $ready) { throw 'VM did not become reachable over SSH' }
Log 'cloud-init finished'

$credentialsPath = Join-Path $WorkDir 'credentials.json'
if (Test-Path $credentialsPath) {
  $credentials = Get-Content $credentialsPath -Raw | ConvertFrom-Json
} else {
  $credentials = [pscustomobject]@{
    db_password    = New-RandomPassword
    admin_password = New-RandomPassword
  }
}

$provisionScript = Join-Path $PSScriptRoot 'provision-monitor.sh'
& scp.exe -i $keyPath -o "UserKnownHostsFile=$(Join-Path $WorkDir 'known_hosts')" `
  -o StrictHostKeyChecking=accept-new -P $SshPort $provisionScript "ubuntu@${BindAddress}:/tmp/monitor-provision.sh" | Out-Null
Log 'provisioning Zabbix 8.0 + PostgreSQL (takes a few minutes)'
& ssh.exe @sshArgs "bash /tmp/monitor-provision.sh '$($credentials.db_password)'"
if ($LASTEXITCODE -ne 0) { throw 'guest provisioning failed' }

& (Join-Path $PSScriptRoot 'deploy-monitor-web.ps1') -WorkDir $WorkDir -SshPort $SshPort `
  -BindAddress $BindAddress -WebDist $WebDist

$apiUrl = "http://${BindAddress}:${HttpPort}/api_jsonrpc.php"
$version = Invoke-Api $apiUrl 'apiinfo.version' @{}
Log "API reports Zabbix $version"

$token = $null
$loginPassword = 'zabbix'
try {
  $token = Invoke-Api $apiUrl 'user.login' @{ username = 'Admin'; password = $loginPassword }
} catch {
  $loginPassword = $credentials.admin_password
  $token = Invoke-Api $apiUrl 'user.login' @{ username = 'Admin'; password = $loginPassword }
}
if ($token -and $credentials.admin_password) {
  $admin = Invoke-Api $apiUrl 'user.get' @{ output = @('userid'); filter = @{ username = 'Admin' } } $token
  # Zabbix 8.0 requires the current password when changing your own (CUser::update).
  Invoke-Api $apiUrl 'user.update' @{
    userid         = $admin[0].userid
    passwd         = $credentials.admin_password
    current_passwd = $loginPassword
  } $token | Out-Null
  # Changing the password terminates existing sessions; verify with a fresh one.
  $token = Invoke-Api $apiUrl 'user.login' @{ username = 'Admin'; password = $credentials.admin_password }
  Invoke-Api $apiUrl 'user.logout' @{} $token | Out-Null
  Log 'Admin password replaced with a generated one'
}

$credentials | Add-Member -NotePropertyName ssh_port -NotePropertyValue $SshPort -Force
$credentials | Add-Member -NotePropertyName http_port -NotePropertyValue $HttpPort -Force
$credentials | Add-Member -NotePropertyName api_url -NotePropertyValue $apiUrl -Force
$credentials | ConvertTo-Json | Set-Content -Path $credentialsPath
Log "credentials stored in $credentialsPath (user-only ACL)"

if ($AutoStart) {
  try {
    $action = New-ScheduledTaskAction -Execute $vbox -Argument "startvm $VmName --type headless"
    $trigger = New-ScheduledTaskTrigger -AtLogOn
    Register-ScheduledTask -TaskName 'MonitorVmAutoStart' -Action $action -Trigger $trigger `
      -Description 'Start the Monitor Zabbix appliance VM at logon' -Force | Out-Null
    Log 'scheduled task MonitorVmAutoStart registered'
  } catch {
    Log "WARNING: could not register the autostart task: $_"
  }
}

Log 'done'
Write-Host ''
Write-Host "  VM:        $VmName (headless)"
Write-Host "  SSH:       ssh -i `"$keyPath`" -p $SshPort ubuntu@$BindAddress"
Write-Host "  Web UI:    http://${BindAddress}:${HttpPort}/  (Monitor SPA; Admin / see credentials.json)"
Write-Host "  API:       $apiUrl"
Write-Host "  Agent:     10051 bound to $AgentBindAddress (agent ServerActive = <this host's IP>:10051)"
Write-Host "  SPA dev:   set VITE_API_TARGET=http://${BindAddress}:${HttpPort} in web/.env.local"
Write-Host ''
Write-Host "  Daily:     infra\start-monitor.ps1  (boots VM, redeploys SPA, opens the web UI)"
Write-Host "  Stop:      VBoxManage controlvm $VmName acpipowerbutton"