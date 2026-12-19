[CmdletBinding()]
param([switch]$Write,[string]$Endpoint='http://127.0.0.1:8875/mcp',[string]$Project,[string]$TrackId)
$ErrorActionPreference='Stop'
if($Endpoint -ne 'http://127.0.0.1:8875/mcp'){throw 'Dieser Smoke-Wrapper prüft den festgelegten lokalen aktuellen Release'}
& (Join-Path $PSScriptRoot 'test-current-release.ps1') -Write:$Write -Project $Project -TrackId $TrackId
