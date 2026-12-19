[CmdletBinding()]
param([switch]$Write,[string]$Project,[string]$TrackId)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\current-release-common.ps1')
$taskRelease=Get-CheckedCurrentRelease
if($Write -and [string]::IsNullOrWhiteSpace($Project)){throw '-Write verlangt einen ausdrücklich gewählten -Project; kein Schreibtest gestartet'}
$taskOldUrl=$env:BITWIG_MCP_URL;$taskOldProject=$env:BITWIG_SMOKE_PROJECT;$taskOldTrack=$env:BITWIG_SMOKE_TRACK_ID
try{
 $env:BITWIG_MCP_URL=$taskRelease.endpoint;$env:BITWIG_SMOKE_PROJECT=$Project;$env:BITWIG_SMOKE_TRACK_ID=$TrackId
 if($Write){& node (Join-Path $PSScriptRoot 'scripts\run-current-release-smoke.mjs') --write}else{& node (Join-Path $PSScriptRoot 'scripts\run-current-release-smoke.mjs')}
 if($LASTEXITCODE){throw 'Smoke-Test unvollständig oder fehlgeschlagen; datierten CURRENT_RELEASE_SMOKE-Bericht unter docs lesen.'}
}finally{$env:BITWIG_MCP_URL=$taskOldUrl;$env:BITWIG_SMOKE_PROJECT=$taskOldProject;$env:BITWIG_SMOKE_TRACK_ID=$taskOldTrack}
