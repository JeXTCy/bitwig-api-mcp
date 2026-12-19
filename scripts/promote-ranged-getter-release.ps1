[CmdletBinding()]
param([switch]$CheckOnly,[switch]$FinalizeInstalledArchive)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
$taskOldPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'
$taskStagePath=Join-Path $taskRoot 'docs\RANGED_GETTER_STAGED_RELEASE.json'
$taskOld=Get-Content -LiteralPath $taskOldPath -Raw|ConvertFrom-Json
$taskStage=Get-Content -LiteralPath $taskStagePath -Raw|ConvertFrom-Json
$taskStart=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Raw|ConvertFrom-Json
function Get-TaskHash($path){(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()}
if($taskStage.previousBuildId -ne $taskOld.buildId -or (Get-TaskHash $taskOldPath) -ne $taskStage.baseManifestSha256){throw 'Basismanifest geändert; kein Wechsel'}
foreach($taskManifest in @($taskOldPath,$taskStagePath)){
 & node (Join-Path $taskRoot 'scripts\check-current-release.mjs') $taskManifest | Out-Null
 if($LASTEXITCODE){throw 'Quellen-/Archiv-/Dokumentprüfung fehlgeschlagen'}
}
if($taskStage.extensionDestination -ne $taskOld.extensionDestination -or $taskStage.endpoint -ne 'http://127.0.0.1:8875/mcp'){throw 'Unerwartetes Ziel'}
$taskExpectedTarget=if($FinalizeInstalledArchive){$taskStage.archiveSha256}else{$taskOld.archiveSha256}
if((Get-TaskHash $taskOld.extensionDestination) -ne $taskExpectedTarget){throw 'Installierter Zielhash passt nicht zur gewählten Phase'}
function Assert-TaskOfflineOwnProcess {
 $taskPresence=Get-BitwigProcessPresence
 if(!$taskPresence.inventoryComplete -or !$taskPresence.closedVerified){throw 'Bitwig ist nicht bestätigt geschlossen'}
 $taskProcess=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskStart.pid)
 if(!$taskProcess -or $taskProcess.ExecutablePath -ne $taskStart.nodeExecutable -or $taskProcess.CreationDate.ToUniversalTime().Ticks -ne ([DateTimeOffset]$taskStart.processCreation).UtcDateTime.Ticks -or $taskProcess.CommandLine -notmatch '^"C:\\Program Files\\nodejs\\node\.exe" src/server\.mjs$'){throw 'Eigene aktuelle Prozessidentität nicht bestätigt'}
 $taskListeners=@(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue)
 if($taskListeners.Count -ne 1 -or $taskListeners[0].OwningProcess -ne $taskStart.pid -or $taskListeners[0].LocalAddress -ne '127.0.0.1'){throw 'Loopback-Listener gehört nicht eindeutig zum eigenen Prozess'}
 if(Get-NetTCPConnection -State Listen -LocalPort 8876 -ErrorAction SilentlyContinue){throw 'Native Brücke weiterhin belegt'}
 $taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
 $taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 3
 $taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 3
 if($taskVersion.buildId -ne $taskOld.buildId -or $taskStart.httpBuildId -ne $taskOld.buildId -or !$taskStart.identityVerified -or $taskHealth.bitwigConnected -or $taskHealth.pendingCommands -ne 0){throw 'Eigener HTTP-Build-/Offline-/Pending-Nachweis fehlt'}
 return $taskPresence
}
$taskPreservation=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\RANGED_GETTER_NEW1_PRESERVATION.json') -Raw|ConvertFrom-Json
if(!$taskPreservation.saveVerified -or !$taskPreservation.bitwigClosed -or !$taskPreservation.closedPresence.closedVerified -or !$taskPreservation.ownSessionTerminated -or $taskPreservation.unresolvedRequests -ne 0){throw 'Eigene New1-Sicherung und reguläres Schließen fehlen'}
if((Get-TaskHash $taskPreservation.projectFile) -ne $taskPreservation.afterSha256 -or (Get-TaskHash (Join-Path $taskRoot $taskPreservation.postSaveBackup)) -ne $taskPreservation.afterSha256){throw 'Gespeicherte Projektdatei oder Sicherung abweichend'}
$taskPresence=Assert-TaskOfflineOwnProcess
if($CheckOnly){Write-Output 'RANGED_GETTER_OWN_PROCESS_CLOSED_AND_PINS_PREFLIGHT_PASS';return}
$taskBackup=Join-Path $taskRoot ('docs\ranged-getter-transition\'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $taskBackup | Out-Null
foreach($taskName in @('CURRENT_RELEASE.json','CURRENT_RELEASE_HTTP_START.json','CURRENT_RELEASE_INSTALLATION.json')){
 $taskSource=Join-Path $taskRoot ('docs\'+$taskName);$taskTarget=Join-Path $taskBackup $taskName
 Copy-Item -LiteralPath $taskSource -Destination $taskTarget
 if((Get-TaskHash $taskSource) -ne (Get-TaskHash $taskTarget)){throw 'Sicherung nicht bestätigt'}
}
$taskArchiveBackup=Join-Path $taskBackup 'Bitwig-API-MCP.bwextension'
Copy-Item -LiteralPath $taskOld.extensionDestination -Destination $taskArchiveBackup
if((Get-TaskHash $taskArchiveBackup) -ne $taskExpectedTarget){throw 'Archivbackup nicht bestätigt'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PREPARED';phase='BEFORE_COPY';backup=$taskBackup;oldBuildId=$taskOld.buildId;newBuildId=$taskStage.buildId;oldPid=$taskStart.pid;oldCreation=$taskStart.processCreation;finalizeInstalledArchive=[bool]$FinalizeInstalledArchive;copyAttempted=$false;copied=$false;stopAttempted=$false;stopped=$false;manifestSelected=$false;serverStartAttempted=$false;securityChanged=$false;bitwigClosedByAgent=$true;nativeVerified=$false;fullGoalComplete=$false}
$taskJournal=Join-Path $taskBackup 'EXECUTION.json'
function Save-TaskJournal {$taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $taskJournal -Encoding utf8}
Save-TaskJournal
try{
 if(!$FinalizeInstalledArchive){
  $taskReport.copyAttempted=$true;Save-TaskJournal
  Copy-Item -LiteralPath $taskStage.archive -Destination $taskOld.extensionDestination -Force
 }
 if((Get-TaskHash $taskOld.extensionDestination) -ne $taskStage.archiveSha256){throw 'Neue Installation nicht per Zielhash bestätigt'}
 $taskReport.copied=$true;$taskReport.phase='BEFORE_OWN_HTTP_STOP';Save-TaskJournal
 $null=Assert-TaskOfflineOwnProcess
 if((Get-TaskHash $taskOldPath) -ne $taskStage.baseManifestSha256){throw 'Manifest gleichzeitig geändert'}
 $taskReport.stopAttempted=$true;Save-TaskJournal
 Stop-Process -Id $taskStart.pid -ErrorAction Stop
 if(Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskStart.pid)){throw 'Eigener Prozessstop nicht bestätigt'}
 if(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue){throw 'Port nach Stop nicht frei; nicht übernehmen'}
 $taskReport.stopped=$true;$taskReport.phase='BEFORE_MANIFEST_SELECTION';Save-TaskJournal
 Copy-Item -LiteralPath $taskStagePath -Destination $taskOldPath -Force
 if((Get-TaskHash $taskOldPath) -ne (Get-TaskHash $taskStagePath)){throw 'Manifestauswahl nicht bestätigt'}
 $taskReport.manifestSelected=$true;$taskReport.phase='BEFORE_OWN_HTTP_START';Save-TaskJournal
 $taskInstallation=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='RANGED_GETTER_ARCHIVE_INSTALLED_HASH_VERIFIED';buildId=$taskStage.buildId;copied=$true;archive=$taskStage.archive;target=$taskStage.extensionDestination;actualSha256=(Get-TaskHash $taskStage.extensionDestination);archiveBytes=$taskStage.archiveBytes;backup=$taskBackup;copyMethod=if($FinalizeInstalledArchive){'AUTHORIZED_REGULAR_EXPLORER_COPY_WITH_INDEPENDENT_HASH_READBACK'}else{'GUARDED_POWERSHELL_COPY'};bitwigClosedVerified=$true;loadedInBitwig=$false;nativeVerified=$false;fullGoalComplete=$false;securityChanged=$false}
 foreach($taskName in @('CURRENT_RELEASE_INSTALLATION.json','RANGED_GETTER_INSTALLATION.json')){$taskInstallation|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskRoot ('docs\'+$taskName)) -Encoding utf8}
 $taskReport.serverStartAttempted=$true;Save-TaskJournal
 & (Join-Path $taskRoot 'start-current-release.ps1')
 Copy-Item -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Destination (Join-Path $taskRoot 'docs\RANGED_GETTER_HTTP_START.json')
 $taskNewStart=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Raw|ConvertFrom-Json
 if(!$taskNewStart.identityVerified -or !$taskNewStart.httpVerified -or $taskNewStart.httpBuildId -ne $taskStage.buildId){throw 'Neuer HTTP-Start nicht bestätigt'}
 $taskReport.status='INSTALLED_AND_OWN_HTTP_STARTED_OFFLINE';$taskReport.phase='COMPLETE';$taskReport.newPid=$taskNewStart.pid;Save-TaskJournal
}catch{
 $taskReport.status='STOPPED_PARTIAL_OR_UNCERTAIN_STATE';$taskReport.errorType=$_.Exception.GetType().Name;$taskReport.actualTargetHash=Get-TaskHash $taskOld.extensionDestination;Save-TaskJournal
 Write-Output ('Wechseljournal: '+$taskJournal);throw
}
$taskReport|ConvertTo-Json -Depth 8 -Compress

