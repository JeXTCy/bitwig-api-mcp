[CmdletBinding()]
param([switch]$CheckOnly,[switch]$Apply)
$ErrorActionPreference='Stop'
if($CheckOnly -eq $Apply){throw 'Genau CheckOnly oder Apply angeben'}
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
$taskCurrentPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'
$taskStagePath=Join-Path $taskRoot 'docs\POSITION_PRIMING_STAGED_RELEASE.json'
$taskCurrentHash='e013a6687f7be1c6fad00322cf03733d27c6ce743b2084604d64998113268777'
$taskStageHash='9f8ee783242232b146a1f0b3d137e570f5ffe2d917e25588a785869a0d70caef'
$taskBeforeHash='73bcc5fc04455ffb4dbd5b58e688674a20d2aa8cacb7079a8236040f136ed56c'
function Get-TaskHash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()}
function Assert-TaskOffline {
 $taskPresence=Get-BitwigProcessPresence
 if(!$taskPresence.closedVerified){throw 'Bitwig ist nicht vollständig geschlossen'}
 if(Get-NetTCPConnection -LocalPort 8875,8876 -State Listen -ErrorAction SilentlyContinue){throw 'Projektport belegt; keine Installation oder Prozessbeendigung'}
 if(Get-CimInstance Win32_Process -Filter 'ProcessId=46096' -ErrorAction Stop){throw 'Historische PID ist vorhanden; keine Annahme über deren Zugehörigkeit'}
 return $taskPresence
}
function Assert-TaskPins {
 if((Get-TaskHash $taskStagePath) -ne $taskStageHash){throw 'Staged-Manifest verändert'}
 & node (Join-Path $PSScriptRoot 'check-current-release.mjs') $taskStagePath | Out-Null
 if($LASTEXITCODE){throw 'Kandidatenquellen/Archiv/Dokumente nicht hashbestätigt'}
}
if((Get-TaskHash $taskCurrentPath) -ne $taskCurrentHash){throw 'Aktives Manifest seit Vorbereitung verändert; keine alte Transition wiederholen'}
Assert-TaskPins
$taskStage=Get-Content -LiteralPath $taskStagePath -Raw | ConvertFrom-Json
if($taskStage.buildId -ne '029076e4c356f7e28f4080f38ea43e4a04f694f6d848dc673fb8ac5548d18d53'){throw 'Unerwarteter Kandidat'}
if($taskStage.extensionDestination -ne 'C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'){throw 'Unerwartetes Installationsziel'}
$taskTarget=[IO.Path]::GetFullPath($taskStage.extensionDestination)
if((Get-TaskHash $taskTarget) -ne $taskBeforeHash){throw 'Installiertes Archiv seit Vorbereitung verändert'}
$taskPresence=Assert-TaskOffline
if($CheckOnly){[pscustomobject]@{status='OFFLINE_POSITION_PRIMING_PREFLIGHT_PASS';bitwigClosed=$true;portsFree=$true;oldPidAbsent=$true;buildId=$taskStage.buildId;processesStopped=0;mutations=0}|ConvertTo-Json -Compress;return}
$taskBackupDirectory=Join-Path $taskRoot ('docs\position-priming-offline-transition\'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $taskBackupDirectory -ErrorAction Stop | Out-Null
foreach($taskFile in @('CURRENT_RELEASE.json','CURRENT_RELEASE_HTTP_START.json','CURRENT_RELEASE_INSTALLATION.json')){
 $taskSource=Join-Path $taskRoot ('docs\'+$taskFile)
 $taskBackup=Join-Path $taskBackupDirectory $taskFile
 Copy-Item -LiteralPath $taskSource -Destination $taskBackup -ErrorAction Stop
 if((Get-TaskHash $taskSource) -ne (Get-TaskHash $taskBackup)){throw 'Dokumentensicherung nicht bestätigt'}
}
$taskArchiveBackup=Join-Path $taskBackupDirectory 'Bitwig-API-MCP-before.bwextension'
Copy-Item -LiteralPath $taskTarget -Destination $taskArchiveBackup -ErrorAction Stop
if((Get-TaskHash $taskArchiveBackup) -ne $taskBeforeHash){throw 'Archivsicherung nicht bestätigt'}
$taskJournalPath=Join-Path $taskBackupDirectory 'EXECUTION.json'
$taskJournal=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PREPARED';phase='BEFORE_COPY';buildId=$taskStage.buildId;backup=$taskBackupDirectory;installedBeforeSha256=$taskBeforeHash;copyAttempted=$false;copied=$false;manifestSelected=$false;serverStartAttempted=$false;serverVerified=$false;processesStopped=0;bitwigProcessesStopped=0;nativeVerified=$false;fullGoalComplete=$false;automaticRetry=$false;securityChanged=$false}
function Save-TaskJournal {$taskJournal | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $taskJournalPath -Encoding utf8}
Save-TaskJournal
try{
 Assert-TaskPins
 $null=Assert-TaskOffline
 if((Get-TaskHash $taskCurrentPath) -ne $taskCurrentHash -or (Get-TaskHash $taskTarget) -ne $taskBeforeHash){throw 'Vorwerte nach Sicherung verändert'}
 $taskJournal.copyAttempted=$true;Save-TaskJournal
 Copy-Item -LiteralPath $taskStage.archive -Destination $taskTarget -ErrorAction Stop
 $taskJournal.actualInstalledSha256=Get-TaskHash $taskTarget
 if($taskJournal.actualInstalledSha256 -ne $taskStage.archiveSha256){throw 'Installierter Kandidat nicht hashbestätigt'}
 $taskJournal.copied=$true;$taskJournal.phase='ARCHIVE_VERIFIED';Save-TaskJournal
 $taskInstallation=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_INSTALLED_FILE_HASH_VERIFIED';buildId=$taskStage.buildId;target=$taskTarget;expectedSha256=$taskStage.archiveSha256;actualSha256=$taskJournal.actualInstalledSha256;beforeSha256=$taskBeforeHash;backup=$taskArchiveBackup;backupSha256=Get-TaskHash $taskArchiveBackup;copied=$true;loadedInBitwig=$false;liveVerified=$false;processesStopped=0;securityChanged=$false}
 foreach($taskFile in @('CURRENT_RELEASE_INSTALLATION.json','POSITION_PRIMING_INSTALLATION.json')){$taskInstallation|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $taskRoot ('docs\'+$taskFile)) -Encoding utf8}
 $null=Assert-TaskOffline
 Assert-TaskPins
 if((Get-TaskHash $taskCurrentPath) -ne $taskCurrentHash){throw 'Manifest vor Auswahl verändert'}
 Copy-Item -LiteralPath $taskStagePath -Destination $taskCurrentPath -ErrorAction Stop
 if((Get-TaskHash $taskCurrentPath) -ne $taskStageHash){throw 'Manifestauswahl nicht hashbestätigt'}
 $taskJournal.manifestSelected=$true;$taskJournal.phase='MANIFEST_SELECTED';Save-TaskJournal
 $null=Assert-TaskOffline
 $taskJournal.serverStartAttempted=$true;$taskJournal.phase='SERVER_START_ATTEMPT';Save-TaskJournal
 & (Join-Path $taskRoot 'start-current-release.ps1') | Out-Null
 $taskStartPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json'
 $taskStart=Get-Content -LiteralPath $taskStartPath -Raw | ConvertFrom-Json
 if(!$taskStart.identityVerified -or !$taskStart.httpVerified -or $taskStart.httpBuildId -ne $taskStage.buildId -or $taskStart.bitwigConnected){throw 'Neuer eigener Server nicht passend offline bestätigt'}
 Copy-Item -LiteralPath $taskStartPath -Destination (Join-Path $taskRoot 'docs\POSITION_PRIMING_HTTP_START.json') -ErrorAction Stop
 $taskJournal.pid=$taskStart.pid;$taskJournal.processCreation=$taskStart.processCreation;$taskJournal.serverVerified=$true;$taskJournal.phase='FINISHED';$taskJournal.status='OFFLINE_POSITION_PRIMING_INSTALLED_AND_HTTP_VERIFIED';Save-TaskJournal
}catch{
 $taskJournal.status='STOPPED_PARTIAL_OR_UNCERTAIN_STATE';$taskJournal.errorType=$_.Exception.GetType().Name
 $taskJournal.actualInstalledSha256=Get-TaskHash $taskTarget
 Save-TaskJournal
 throw
}
$taskJournal | ConvertTo-Json -Depth 6 -Compress
