[CmdletBinding()]
param([int]$Port=8875,[switch]$CheckOnly)
$ErrorActionPreference='Stop'
if($Port -ne 8875){throw 'Aktueller Release verwendet den bestätigten MCP-Port 8875'}
& (Join-Path $PSScriptRoot 'start-current-release.ps1') -CheckOnly:$CheckOnly
