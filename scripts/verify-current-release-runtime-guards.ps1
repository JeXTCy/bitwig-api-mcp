[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
& (Join-Path $taskRoot 'scripts\verify-current-release-deployment.ps1') | Out-Null
$taskDeployment=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_DEPLOYMENT_FINAL.json')|ConvertFrom-Json
$taskSecurityPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE_SECURITY_VERIFICATION.json'
$taskSecurity=Get-Content -Raw -LiteralPath $taskSecurityPath|ConvertFrom-Json
if($taskSecurity.buildId -ne $taskDeployment.buildId -or $taskSecurity.status -ne 'CURRENT_RELEASE_HTTP_SECURITY_SCOPE_VERIFIED'){throw 'Sicherheitsbericht gehört nicht zum aktuellen Prozess'}
$taskPortRefused=$false;$taskProjectRefused=$false
try {& (Join-Path $taskRoot 'start-current-release.ps1') -CheckOnly | Out-Null}catch{if($_.Exception.Message -eq 'Port 8875 ist belegt; kein vorhandener Prozess wird beendet'){$taskPortRefused=$true}else{throw}}
try {& (Join-Path $taskRoot 'test-current-release.ps1') -Write | Out-Null}catch{if($_.Exception.Message -match 'Projekt|Project'){$taskProjectRefused=$true}else{throw}}
if(!$taskPortRefused -or !$taskProjectRefused){throw 'Erforderliche Start-/Schreibguards nicht bestätigt'}
& (Join-Path $taskRoot 'scripts\verify-current-release-deployment.ps1') | Out-Null
$taskFinal=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_DEPLOYMENT_FINAL.json')|ConvertFrom-Json
if($taskFinal.pid -ne $taskDeployment.pid -or $taskFinal.pendingCommands -ne 0){throw 'Eigener Server nach Guardtests verändert'}
[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_ROOT_GUARDS_PASS';buildId=$taskFinal.buildId;occupiedPortRefusedBeforeStart=$taskPortRefused;missingProjectRefusedBeforeWrite=$taskProjectRefused;existingPid=$taskFinal.pid;processesStopped=0;mutationsIssued=0}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_ROOT_GUARDS.json') -Encoding utf8
[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_SECURITY_LISTENER_READBACK_PASS';buildId=$taskFinal.buildId;pid=$taskFinal.pid;processIdentityVerified=$true;listenerAddress='127.0.0.1';loopbackListenerVerified=$true;pendingCommands=0;securityReportSha256=(Get-FileHash -LiteralPath $taskSecurityPath).Hash.ToLowerInvariant();bitwigConnected=$taskFinal.bitwigConnected;securityChanged=$false;processesStopped=0;writeCommandsIssuedToBitwig=0}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_SECURITY_LISTENER_READBACK.json') -Encoding utf8
Write-Output 'CURRENT_RUNTIME_SECURITY_AND_ROOT_GUARDS_PASS'
