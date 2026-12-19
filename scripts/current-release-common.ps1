$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
function Get-CheckedCurrentRelease {
 $taskRoot=Split-Path -Parent $PSScriptRoot
 & node (Join-Path $taskRoot 'scripts\check-current-release.mjs') | Out-Null
 if($LASTEXITCODE){throw 'Release-Quellen, Archiv oder Dokumentation stimmen nicht mit dem Manifest überein'}
 $taskRelease=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE.json')|ConvertFrom-Json
 if($taskRelease.extensionDestination -ne 'C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'){throw 'Unerwarteter Extension-Zielpfad'}
 return $taskRelease
}
function Get-CurrentReleaseInstalledHash($Path){
 if(Test-Path -LiteralPath $Path){return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()}
 return $null
}
