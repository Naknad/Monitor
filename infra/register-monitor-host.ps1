# SPDX-License-Identifier: AGPL-3.0-only
# Registers a monitored host in Monitor via the JSON-RPC API (the SPA has no
# host creation yet and the Zabbix PHP UI is disabled on the appliance).
# Links the stock agent template and creates the agent interface.
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Hostname,
  [Parameter(Mandatory = $true)][string]$AgentIp,
  [ValidateSet('Windows', 'Linux')][string]$Os = 'Windows',
  [switch]$Active,
  [string]$WorkDir = (Join-Path $env:LOCALAPPDATA 'monitor-vm'),
  [string]$ApiUrl = ''
)

$ErrorActionPreference = 'Stop'
function Log([string]$Message) { Write-Host "[monitor-host] $Message" }

function Invoke-Api([string]$Url, [string]$Method, $Params, [string]$Token) {
  $headers = @{ 'Content-Type' = 'application/json-rpc' }
  if ($Token) { $headers.Authorization = "Bearer $Token" }
  $body = @{ jsonrpc = '2.0'; method = $Method; params = $Params; id = 1 } | ConvertTo-Json -Depth 10
  $response = Invoke-RestMethod -Uri $Url -Method Post -Headers $headers -Body $body
  if ($response.error) { throw "$Method failed: $($response.error.data)" }
  return $response.result
}

$credentialsPath = Join-Path $WorkDir 'credentials.json'
$credentials = $null
if (Test-Path $credentialsPath) {
  $credentials = Get-Content $credentialsPath -Raw | ConvertFrom-Json
}
if (-not $credentials) {
  throw "credentials.json not found in $WorkDir. Run this script on the Monitor host."
}
if ($ApiUrl -eq '') { $ApiUrl = $credentials.api_url }

$groupName = "$Os servers"
$templateName = "$Os by Zabbix agent"
if ($Active) { $templateName += ' active' }

$token = Invoke-Api $ApiUrl 'user.login' @{ username = 'Admin'; password = $credentials.admin_password }
try {
  $existing = Invoke-Api $ApiUrl 'host.get' @{ output = @('hostid'); filter = @{ host = $Hostname } } $token
  if ($existing) {
    Log "host $Hostname already registered (hostid $($existing[0].hostid))"
    return
  }

  $group = Invoke-Api $ApiUrl 'hostgroup.get' @{ output = @('groupid'); filter = @{ name = $groupName } } $token
  if ($group) {
    $groupId = $group[0].groupid
  } else {
    # Zabbix 8.0 default data ships no 'Windows servers' group.
    $createdGroup = Invoke-Api $ApiUrl 'hostgroup.create' @{ name = $groupName } $token
    $groupId = $createdGroup.groupids[0]
    Log "host group '$groupName' created"
  }
  $template = Invoke-Api $ApiUrl 'template.get' @{ output = @('templateid'); filter = @{ host = $templateName } } $token
  if (-not $template) { throw "template '$templateName' not found" }

  $created = Invoke-Api $ApiUrl 'host.create' @{
    host       = $Hostname
    groups     = @(@{ groupid = $groupId })
    templates  = @(@{ templateid = $template[0].templateid })
    interfaces = @(@{ type = 1; main = 1; useip = 1; ip = $AgentIp; port = '10050' })
  } $token
  Log "host $Hostname registered (hostid $($created.hostids[0])), template '$templateName', group '$groupName'"
} finally {
  Invoke-Api $ApiUrl 'user.logout' @{} $token | Out-Null
}
