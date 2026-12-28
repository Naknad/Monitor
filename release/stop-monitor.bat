@echo off
setlocal EnableExtensions
title Monitor - stop server
rem SPDX-License-Identifier: AGPL-3.0-only
rem Stops the Monitor appliance VM (graceful ACPI shutdown, savestate fallback)
rem and removes the logon autostart task. Single file, self-elevating. Double-click.

rem --- self-elevate (UAC) ---
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Requesting administrator rights...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

rem --- run the embedded PowerShell payload (everything after the PSBEGIN marker) ---
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText('%~f0'); $k='#PSBEGIN#'; $p=$t.LastIndexOf($k); if($p -ge 0){ Invoke-Expression $t.Substring($p+$k.Length) } else { Write-Host 'payload missing'; exit 1 }"
set RC=%errorlevel%
echo.
if %RC% neq 0 (echo Stopping failed - see the messages above.) else (echo Done.)
pause
exit /b %RC%

#PSBEGIN#
# Continue (not Stop): PS 5.1 turns native-command stderr into a terminating
# error under Stop; native results are checked via $LASTEXITCODE instead.
$ErrorActionPreference = 'Continue'
function Log($m) { Write-Host "[monitor-stop] $m" }

$vbox = $null
$cmd = Get-Command VBoxManage.exe -ErrorAction SilentlyContinue
if ($cmd) { $vbox = $cmd.Source }
elseif (Test-Path 'C:\Program Files\Oracle\VirtualBox\VBoxManage.exe') { $vbox = 'C:\Program Files\Oracle\VirtualBox\VBoxManage.exe' }
if (-not $vbox) { Log 'VBoxManage.exe not found. Is VirtualBox installed?'; exit 1 }

$vmName = 'Monitor'
$info = & $vbox showvminfo $vmName --machinereadable 2>&1
if ($LASTEXITCODE -ne 0) { Log "VM '$vmName' not found."; exit 1 }
$running = ($info | Select-String '^VMState=') -match 'running'

if ($running) {
  Log 'shutting down the Monitor VM (ACPI)...'
  & $vbox controlvm $vmName acpipowerbutton 2>&1 | Out-Null
  $off = $false
  for ($i = 0; $i -lt 45; $i++) {
    Start-Sleep -Seconds 2
    $s = (& $vbox showvminfo $vmName --machinereadable 2>&1 | Select-String '^VMState=').ToString()
    if ($s -notmatch 'running') { $off = $true; break }
  }
  if (-not $off) {
    Log 'ACPI shutdown timed out - saving state (savestate)...'
    & $vbox controlvm $vmName savestate 2>&1 | Out-Null
  }
  Log 'VM stopped.'
} else {
  Log 'VM is already stopped.'
}

$taskName = 'MonitorVmAutoStart'
schtasks /Delete /TN $taskName /F 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0) { Log "autostart task '$taskName' removed." }
else { Log "autostart task '$taskName' not present (nothing to remove)." }

Log 'Done: Monitor server stopped and autostart removed.'
Log 'To start again: the Monitor desktop shortcut, or infra\start-monitor.ps1.'
Log 'To restore autostart: infra\setup-monitor-vm.ps1 -AutoStart.'
