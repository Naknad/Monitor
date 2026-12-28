# SPDX-License-Identifier: AGPL-3.0-only
# One-launch Zabbix agent 2 installer for Windows machines monitored by Monitor.
# Server IP is a positional argument; without it the script asks interactively.
# Hostname defaults to the computer name. Re-runs reconfigure an existing agent.
#
#   powershell -ExecutionPolicy Bypass -File infra\install-monitor-agent.ps1 192.168.1.10
#   (or double-click install-monitor-agent.cmd and type the server IP)
[CmdletBinding()]
param(
  [Parameter(Position = 0)][string]$ServerIP,
  [int]$ServerPort = 10051,
  [string]$Hostname = $env:COMPUTERNAME,
  [string]$Version = '8.0.1'
)

$ErrorActionPreference = 'Stop'

function Log([string]$Message) { Write-Host "[monitor-agent] $Message" }

trap {
  Write-Host "[monitor-agent] ERROR: $_" -ForegroundColor Red
  exit 1
}

if ([string]::IsNullOrWhiteSpace($ServerIP)) {
  $ServerIP = Read-Host 'Monitor server IP (e.g. 192.168.1.10)'
}
$ServerIP = $ServerIP.Trim()
if ($ServerIP -eq '') { throw 'server IP is required' }
$Hostname = $Hostname.Trim()
if ($Hostname -eq '') { throw 'hostname is required' }

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Log 'requesting administrator rights (UAC prompt)'
  $argList = "-NoExit -ExecutionPolicy Bypass -File `"$PSCommandPath`" -ServerIP `"$ServerIP`" -ServerPort $ServerPort -Hostname `"$Hostname`" -Version $Version"
  Start-Process powershell -Verb RunAs -ArgumentList $argList
  exit
}

# An agent on the VM host itself must use loopback: connecting to the host's own
# LAN IP through the VirtualBox NAT forward hairpins and corrupts the data
# (server logs "missing header"). Remote agents keep the LAN IP.
$serverAddr = $ServerIP
$localIPs = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty IPAddress
if ($localIPs -contains $ServerIP) {
  $serverAddr = '127.0.0.1'
  Log 'server IP belongs to this machine (agent on the VM host) - using 127.0.0.1 to avoid NAT hairpin'
}

Log "server: ${serverAddr}:${ServerPort}, hostname: $Hostname"

$serviceName = 'Zabbix Agent 2'
$installDir = Join-Path $env:ProgramFiles 'Zabbix Agent 2'
$conf = Join-Path $installDir 'zabbix_agent2.conf'
$existing = Get-Service -Name $serviceName -ErrorAction SilentlyContinue

if ($existing) {
  # Recover the real paths from the service registration (custom INSTALLFOLDER).
  $svcPath = (Get-CimInstance Win32_Service -Filter "Name='$serviceName'").PathName
  if ($svcPath -match '"([^"]+zabbix_agent2\.exe)"') {
    $installDir = Split-Path $Matches[1]
  }
  if ($svcPath -match '-c\s+"([^"]+)"') {
    $conf = $Matches[1]
  } else {
    $conf = Join-Path $installDir 'zabbix_agent2.conf'
  }
  Log "existing installation found at $installDir - reconfiguring"
} else {
  $majorMinor = ($Version.Split('.')[0..1]) -join '.'
  $msiUrl = "https://cdn.zabbix.com/zabbix/binaries/stable/$majorMinor/$Version/zabbix_agent2-$Version-windows-amd64-openssl.msi"
  $msiPath = Join-Path $env:TEMP "zabbix_agent2-$Version-windows-amd64.msi"

  if ((Test-Path $msiPath) -and (Get-Item $msiPath).Length -gt 1MB) {
    Log "using cached MSI: $msiPath"
  } else {
    Log "downloading $msiUrl"
    & curl.exe -L --fail --retry 3 -o $msiPath $msiUrl
    if ($LASTEXITCODE -ne 0) { throw "download failed: $msiUrl" }
    if ((Get-Item $msiPath).Length -lt 1MB) { throw 'downloaded MSI is unexpectedly small' }
  }

  $msiLog = Join-Path $env:TEMP 'zabbix_agent2-install.log'
  Log 'installing (silent MSI)'
  $msiArgs = @(
    '/i', "`"$msiPath`"", '/qn', '/l*v', "`"$msiLog`"",
    "SERVER=$serverAddr",
    "SERVERACTIVE=${serverAddr}:${ServerPort}",
    "HOSTNAME=$Hostname",
    'LISTENPORT=10050',
    'ENABLEPATH=1',
    'STARTUPTYPE=automatic',
    'SKIP=fw'
  )
  $proc = Start-Process msiexec.exe -ArgumentList $msiArgs -Wait -PassThru
  if ($proc.ExitCode -ne 0 -and $proc.ExitCode -ne 3010) {
    throw "msiexec failed with code $($proc.ExitCode); log: $msiLog"
  }
  if (-not (Test-Path $conf)) { throw "agent config not found at $conf after install" }
}

# MSI properties cover fresh installs; rewrite the key lines so re-runs apply too.
function Set-ConfValue([string]$Name, [string]$Value) {
  $pattern = '^' + [regex]::Escape($Name) + '='
  $found = $false
  $updated = foreach ($line in (Get-Content $conf)) {
    if ($line -match $pattern) { $found = $true; "$Name=$Value" } else { $line }
  }
  if (-not $found) { $updated += "$Name=$Value" }
  Set-Content -Path $conf -Value $updated -Encoding ASCII
}

Set-ConfValue 'Server' $serverAddr
Set-ConfValue 'ServerActive' "${serverAddr}:${ServerPort}"
Set-ConfValue 'Hostname' $Hostname
Set-ConfValue 'ListenPort' '10050'
# HostMetadata drives server-side auto-registration (links the Windows active template).
Set-ConfValue 'HostMetadata' 'Windows'

# Passive checks: allow the server only, not the whole subnet (MSI rule skipped).
$firewallRuleName = 'Zabbix agent 2 (Monitor)'
Get-NetFirewallRule -DisplayName $firewallRuleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $firewallRuleName -Direction Inbound -Protocol TCP `
  -LocalPort 10050 -RemoteAddress $ServerIP -Action Allow | Out-Null
Log "firewall: inbound TCP 10050 allowed from $ServerIP"

# Agent 2 exits fatally when 10050 is already taken (typical: an old Zabbix
# agent v1 or a stray agent process), so free the port before starting.
$ourPid = (Get-CimInstance Win32_Service -Filter "Name='$serviceName'").ProcessId
$conflicts = @(Get-NetTCPConnection -LocalPort 10050 -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $_.OwningProcess -ne $ourPid -and $_.OwningProcess -ne 0 })
foreach ($conn in $conflicts) {
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$($conn.OwningProcess)"
  if (-not $proc) { continue }
  if ($proc.Name -notin @('zabbix_agent.exe', 'zabbix_agent2.exe')) {
    throw "TCP port 10050 is held by $($proc.Name) (PID $($conn.OwningProcess)). Free the port and re-run the installer."
  }
  $ownerSvc = Get-CimInstance Win32_Service -Filter "ProcessId=$($conn.OwningProcess)"
  if ($ownerSvc) {
    Log "port 10050 held by service '$($ownerSvc.Name)' ($($proc.Name)) - stopping and disabling it"
    Stop-Service -Name $ownerSvc.Name -Force
    Set-Service -Name $ownerSvc.Name -StartupType Disabled
  } else {
    Log "port 10050 held by stray $($proc.Name) (PID $($conn.OwningProcess)) - stopping the process"
    Stop-Process -Id $conn.OwningProcess -Force
  }
}
if ($conflicts) {
  $deadline = (Get-Date).AddSeconds(10)
  while ((Get-Date) -lt $deadline) {
    $left = @(Get-NetTCPConnection -LocalPort 10050 -State Listen -ErrorAction SilentlyContinue |
      Where-Object { $_.OwningProcess -ne $ourPid -and $_.OwningProcess -ne 0 })
    if ($left.Count -eq 0) { break }
    Start-Sleep -Milliseconds 500
  }
}

Set-Service -Name $serviceName -StartupType Automatic
$service = Get-Service -Name $serviceName
if ($service.Status -eq 'Running') {
  Restart-Service -Name $serviceName
} else {
  Start-Service -Name $serviceName
}
Log 'service restarted'

# The SCM reports "Running" even if the agent dies right after startup, so
# verify the service process actually owns the listen port before reporting success.
$healthy = $false
$deadline = (Get-Date).AddSeconds(15)
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 1
  $svc = Get-CimInstance Win32_Service -Filter "Name='$serviceName'"
  if ($svc.State -eq 'Running' -and $svc.ProcessId -ne 0) {
    $listening = Get-NetTCPConnection -LocalPort 10050 -State Listen -ErrorAction SilentlyContinue |
      Where-Object { $_.OwningProcess -eq $svc.ProcessId }
    if ($listening) { $healthy = $true; break }
  }
}
if (-not $healthy) {
  $agentLog = Join-Path $installDir 'zabbix_agent2.log'
  if (Test-Path $agentLog) {
    Write-Host '--- last agent log lines ---'
    Get-Content $agentLog -Tail 20 | Write-Host
    Write-Host '----------------------------'
  }
  throw "agent service is not listening on 10050 after start; see $agentLog"
}
Log 'service is running and listening on 10050'

$exe = Join-Path $installDir 'zabbix_agent2.exe'
$ping = (& $exe -c $conf -t agent.ping 2>&1 | Out-String).Trim()
Log "local item test agent.ping: $ping"

$portTest = (Test-NetConnection $serverAddr -Port $ServerPort -WarningAction SilentlyContinue).TcpTestSucceeded
Log "server port ${ServerPort} reachable: $portTest"

# A local antivirus proxy (e.g. Dr.Web SpIDer Gate) can accept the TCP connection
# yet drop the payload, so probe the actual Zabbix protocol, not just the port.
# The probe also triggers server-side auto-registration immediately.
$probeOk = $false
try {
  $body = [Text.Encoding]::UTF8.GetBytes('{"request":"active checks","host":"' + $Hostname + '","host_metadata":"Windows"}')
  $packet = [Text.Encoding]::ASCII.GetBytes('ZBXD') + [byte]1 + [BitConverter]::GetBytes([long]$body.Length) + $body
  $client = New-Object Net.Sockets.TcpClient
  $client.ReceiveTimeout = 5000
  $client.SendTimeout = 5000
  $client.Connect($serverAddr, $ServerPort)
  $stream = $client.GetStream()
  $stream.Write($packet, 0, $packet.Length)
  $header = New-Object byte[] 13
  $read = 0
  while ($read -lt 13) {
    $n = $stream.Read($header, $read, 13 - $read)
    if ($n -le 0) { break }
    $read += $n
  }
  if ($read -eq 13) {
    $len = [BitConverter]::ToInt64($header, 5)
    if ($len -gt 0 -and $len -le 16MB) {
      $buf = New-Object byte[] $len
      $read = 0
      while ($read -lt $len) {
        $n = $stream.Read($buf, $read, $len - $read)
        if ($n -le 0) { break }
        $read += $n
      }
      $probeOk = ($read -eq $len)
    }
  }
  $client.Close()
} catch {
  $probeOk = $false
}
if ($probeOk) {
  Log 'server answered the active checks request - host auto-registration triggered'
} else {
  Write-Host '  WARNING: server did not answer the Zabbix protocol probe.' -ForegroundColor Yellow
  Write-Host '  If an antivirus (Dr.Web SpIDer Gate, DLP) intercepts connections on this PC,' -ForegroundColor Yellow
  Write-Host "  add $exe to its exclusions, then restart the 'Zabbix Agent 2' service." -ForegroundColor Yellow
}

Write-Host ''
Write-Host "  Done. The host '$Hostname' registers itself in Monitor automatically"
Write-Host '  (active auto-registration: Windows template + group). No manual registration needed.'
Write-Host '  Check it in Monitor: Hosts / Latest data (values appear within the item intervals).'
Write-Host "  Agent log: $(Join-Path $installDir 'zabbix_agent2.log')"
Write-Host '  Uninstall: Settings -> Apps -> Zabbix Agent 2'
if (-not $portTest) {
  Write-Host '  WARNING: server port is not reachable - check the appliance forward (docs/agent2.md).' -ForegroundColor Yellow
}
