[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
$taskCurrentPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'
$taskStagePath=Join-Path $taskRoot 'docs\BATCHED_INTEGRATION_RELEASE.json'
$taskStage=Get-Content -LiteralPath $taskStagePath -Raw | ConvertFrom-Json
$taskOld=Get-Content -LiteralPath $taskCurrentPath -Raw | ConvertFrom-Json
function Get-TaskHash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()}
$taskStageHash=Get-TaskHash $taskStagePath
function Assert-TaskPreconditions([string]$ExpectedTargetHash){
 if((Get-TaskHash $taskCurrentPath) -ne $taskStage.baseManifestSha256 -or $taskOld.buildId -ne $taskStage.previousBuildId){throw 'Basismanifest geändert; nichts auswählen'}
 if((Get-TaskHash $taskStagePath) -ne $taskStageHash){throw 'Vorbereiteter Release geändert'}
 if($taskStage.extensionDestination -ne 'C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'){throw 'Unerwarteter Zielpfad'}
 foreach($taskManifest in @($taskCurrentPath,$taskStagePath)){
  & node (Join-Path $taskRoot 'scripts\check-current-release.mjs') $taskManifest | Out-Null
  if($LASTEXITCODE){throw 'Manifestgebundene Quellen-/Archiv-/Dokumentprüfung fehlgeschlagen'}
 }
 $taskPresence=Get-BitwigProcessPresence
 if(!$taskPresence.closedVerified){throw 'Bitwig oder verwandter/unklarer Prozess läuft; kein Austausch'}
 $taskListeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object LocalPort -in @(8875,8876))
 if($taskListeners.Count){throw 'Port8875/8876 belegt; keinen Prozess beenden oder Port übernehmen'}
 if((Get-TaskHash $taskStage.extensionDestination) -ne $ExpectedTargetHash){throw 'Installierter Vorwert geändert'}
 return $taskPresence
}
$taskPresence=Assert-TaskPreconditions $taskStage.expectedInstalledBeforeSha256
if($CheckOnly){[ordered]@{status='BATCHED_INTEGRATION_PREFLIGHT_PASS_NO_COPY';buildId=$taskStage.buildId;bitwigClosedVerified=$taskPresence.closedVerified;portsFreeVerified=$true;installedOldHashVerified=$true;processesStopped=0;nativeVerified=$false}|ConvertTo-Json -Compress;return}
$taskBackup=Join-Path $taskRoot ('docs\batched-integration-transition\'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $taskBackup -ErrorAction Stop | Out-Null
foreach($taskName in @('CURRENT_RELEASE.json','CURRENT_RELEASE_HTTP_START.json','CURRENT_RELEASE_INSTALLATION.json')){
 $taskSource=Join-Path $taskRoot ('docs\'+$taskName)
 if(Test-Path -LiteralPath $taskSource){$taskTarget=Join-Path $taskBackup $taskName;Copy-Item -LiteralPath $taskSource -Destination $taskTarget -ErrorAction Stop;if((Get-TaskHash $taskSource) -ne (Get-TaskHash $taskTarget)){throw 'Dokumentsicherung nicht bestätigt'}}
}
$taskArchiveBackup=Join-Path $taskBackup 'Bitwig-API-MCP-before.bwextension'
Copy-Item -LiteralPath $taskStage.extensionDestination -Destination $taskArchiveBackup -ErrorAction Stop
if((Get-TaskHash $taskArchiveBackup) -ne $taskStage.expectedInstalledBeforeSha256){throw 'Rückfallarchiv nicht bestätigt'}
$taskJournal=Join-Path $taskBackup 'EXECUTION.json'
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PREPARED';phase='BEFORE_COPY';oldBuildId=$taskOld.buildId;newBuildId=$taskStage.buildId;backup=$taskBackup;fallbackArchive=$taskArchiveBackup;fallbackArchiveSha256=(Get-TaskHash $taskArchiveBackup);copyAttempted=$false;installedHashVerified=$false;manifestSelected=$false;serverStartAttempted=$false;httpVerified=$false;processesStopped=0;bitwigClosedVerified=$true;securityChanged=$false;nativeVerified=$false;fullGoalComplete=$false;preservedUnknownRequest=$taskStage.preservedUnknownRequest}
function Save-TaskJournal {$taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $taskJournal -Encoding utf8}
Save-TaskJournal
try{
 $null=Assert-TaskPreconditions $taskStage.expectedInstalledBeforeSha256
 $taskReport.copyAttempted=$true;Save-TaskJournal
 Copy-Item -LiteralPath $taskStage.archive -Destination $taskStage.extensionDestination -Force -ErrorAction Stop
 if((Get-TaskHash $taskStage.extensionDestination) -ne $taskStage.archiveSha256){throw 'Neue Extension nicht per Zielhash bestätigt'}
 $taskReport.installedHashVerified=$true;$taskReport.phase='BEFORE_MANIFEST_SELECTION';Save-TaskJournal
 $null=Assert-TaskPreconditions $taskStage.archiveSha256
 Copy-Item -LiteralPath $taskStagePath -Destination $taskCurrentPath -Force -ErrorAction Stop
 if((Get-TaskHash $taskCurrentPath) -ne $taskStageHash){throw 'Releaseauswahl nicht bestätigt'}
 $taskReport.manifestSelected=$true;$taskReport.phase='BEFORE_HTTP_START';Save-TaskJournal
 [ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='BATCHED_COMMON_EXTENSION_INSTALLED_HASH_VERIFIED';buildId=$taskStage.buildId;target=$taskStage.extensionDestination;archive=$taskStage.archive;actualSha256=(Get-TaskHash $taskStage.extensionDestination);beforeSha256=$taskStage.expectedInstalledBeforeSha256;backup=$taskArchiveBackup;backupSha256=(Get-TaskHash $taskArchiveBackup);bitwigClosedVerified=$true;copied=$true;loadedInBitwig=$false;nativeVerified=$false;securityChanged=$false;fullGoalComplete=$false}|ConvertTo-Json -Depth 6|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_INSTALLATION.json') -Encoding utf8
 $taskReport.serverStartAttempted=$true;Save-TaskJournal
 & (Join-Path $taskRoot 'start-current-release.ps1')
 $taskStart=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Raw|ConvertFrom-Json
 if(!$taskStart.identityVerified -or !$taskStart.httpVerified -or $taskStart.httpBuildId -ne $taskStage.buildId){throw 'HTTP-Start nicht unabhängig bestätigt; nicht erneut starten'}
 $taskReport.httpVerified=$true;$taskReport.newPid=$taskStart.pid;$taskReport.phase='AWAITING_NATIVE_INTEGRATION';$taskReport.status='COMMON_RELEASE_INSTALLED_HTTP_VERIFIED';Save-TaskJournal
}catch{
 $taskReport.status='PARTIAL_OR_UNCERTAIN_SWITCH_NO_AUTOMATIC_RETRY';$taskReport.errorType=$_.Exception.GetType().FullName
 $taskReport.actualInstalledSha256=Get-TaskHash $taskStage.extensionDestination;Save-TaskJournal
 $taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\BATCHED_INTEGRATION_SWITCH.json') -Encoding utf8
 Write-Output ('Wechseljournal: '+$taskJournal);throw
}
$taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\BATCHED_INTEGRATION_SWITCH.json') -Encoding utf8
$taskReport|ConvertTo-Json -Depth 8 -Compress
