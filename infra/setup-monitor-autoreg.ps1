# SPDX-License-Identifier: AGPL-3.0-only
# Configures Zabbix active-agent auto-registration so monitored hosts register
# themselves: the agent installer sets HostMetadata=Windows/Linux and connects to
# the server; these actions then add the host, put it in the OS host group and link
# the active agent template. No manual host registration, no credentials on agents.
# Idempotent: existing actions are left as-is. Run on the Monitor host.
[CmdletBinding()]
param(
  [string]$WorkDir = (Join-Path $env:LOCALAPPDATA 'monitor-vm'),
  [string]$ApiUrl = ''
)

$ErrorActionPreference = 'Stop'
function Log([string]$Message) { Write-Host "[monitor-autoreg] $Message" }

# JavaScriptSerializer keeps single-element arrays as JSON arrays (ConvertTo-Json
# in PS 5.1 unwraps them, which action.create's opgroup/optemplate rules reject).
Add-Type -AssemblyName System.Web.Extensions
$serializer = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$serializer.MaxJsonLength = [int]::MaxValue

function Invoke-Api([string]$Url, [string]$Method, $Params, [string]$Token) {
  $headers = @{ 'Content-Type' = 'application/json-rpc' }
  if ($Token) { $headers.Authorization = "Bearer $Token" }
  $body = $serializer.Serialize(@{ jsonrpc = '2.0'; method = $Method; params = $Params; id = 1 })
  $response = Invoke-RestMethod -Uri $Url -Method Post -Headers $headers -Body $body
  if ($response.error) { throw "$Method failed: $($response.error.data)" }
  return $response.result
}

$credentialsPath = Join-Path $WorkDir 'credentials.json'
if (-not (Test-Path $credentialsPath)) { throw "credentials.json not found in $WorkDir" }
$credentials = Get-Content $credentialsPath -Raw | ConvertFrom-Json
if ($ApiUrl -eq '') { $ApiUrl = $credentials.api_url }

$token = Invoke-Api $ApiUrl 'user.login' @{ username = 'Admin'; password = $credentials.admin_password }
try {
  foreach ($os in 'Windows', 'Linux') {
    $actionName = "Monitor $os auto-registration"
    $existing = Invoke-Api $ApiUrl 'action.get' @{ output = @('actionid'); filter = @{ name = $actionName } } $token
    if ($existing) {
      Log "action '$actionName' already exists"
      continue
    }

    $groupName = "$os servers"
    $group = Invoke-Api $ApiUrl 'hostgroup.get' @{ output = @('groupid'); filter = @{ name = $groupName } } $token
    if ($group) {
      $groupId = $group[0].groupid
    } else {
      $createdGroup = Invoke-Api $ApiUrl 'hostgroup.create' @{ name = $groupName } $token
      $groupId = $createdGroup.groupids[0]
    }

    $templateName = "$os by Zabbix agent active"
    $template = Invoke-Api $ApiUrl 'template.get' @{ output = @('templateid'); filter = @{ host = $templateName } } $token
    if (-not $template) { throw "template '$templateName' not found" }

    # eventsource 2 = auto-registration; condition 24 = host metadata, operator 2 = contains;
    # operations: 2 = add host, 4 = add to group, 6 = link template.
    $action = @{
      name        = $actionName
      eventsource = 2
      status      = 0
      filter      = @{
        evaltype   = 0
        conditions = @(@{ conditiontype = 24; operator = 2; value = $os })
      }
      operations  = @(
        @{ operationtype = 2 },
        @{ operationtype = 4; opgroup = @(@{ groupid = $groupId }) },
        @{ operationtype = 6; optemplate = @(@{ templateid = $template[0].templateid }) }
      )
    }
    Invoke-Api $ApiUrl 'action.create' $action $token | Out-Null
    Log "auto-registration configured: $os -> group '$groupName', template '$templateName'"
  }
} finally {
  Invoke-Api $ApiUrl 'user.logout' @{} $token | Out-Null
}
