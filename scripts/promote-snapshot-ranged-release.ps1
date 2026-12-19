[CmdletBinding()]
param([switch]$CheckOnly,[switch]$FinalizeInstalledArchive)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
$taskOldPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'
$taskStagePath=Join-Path $taskRoot 'docs\SNAPSHOT_RANGED_STAGED_RELEASE.json'
$taskOld=Get-Content -LiteralPath $taskOldPath -Raw|ConvertFrom-Json
$taskStage=Get-Content -LiteralPath $taskStagePath -Raw|ConvertFrom-Json
$taskStart=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Raw|ConvertFrom-Json
$taskPreservation=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\SNAPSHOT_RANGED_SWITCH_PRESERVATION.json') -Raw|ConvertFrom-Json
function Get-TaskHash($path){(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()}
if($taskStage.previousBuildId -ne $taskOld.buildId -or (Get-TaskHash $taskOldPath) -ne $taskStage.baseManifestSha256){throw 'Basismanifest geändert; kein Wechsel'}
foreach($taskManifest in @($taskOldPath,$taskStagePath)){
 & node (Join-Path $taskRoot 'scripts\check-current-release.mjs') $taskManifest | Out-Null
 if($LASTEXITCODE){throw 'Quellen-/Archiv-/Dokumentprüfung fehlgeschlagen'}
}
if($taskStage.extensionDestination -ne $taskOld.extensionDestination -or $taskStage.endpoint -ne 'http://127.0.0.1:8875/mcp'){throw 'Unerwartetes Ziel'}
$taskExpectedTarget=if($FinalizeInstalledArchive){$taskStage.archiveSha256}else{$taskOld.archiveSha256}
if((Get-TaskHash $taskOld.extensionDestination) -ne $taskExpectedTarget){throw 'Installierter Zielhash passt nicht zur gewählten Phase'}
if(!$taskPreservation.saveVerified -or !$taskPreservation.bitwigClosed -or !$taskPreservation.closedPresence.closedVerified -or !$taskPreservation.bothTabsNativeModifiedFalse -or !$taskPreservation.ownSessionsTerminated -or $taskPreservation.unresolvedRequests -ne 0){throw 'Bestätigte Sicherung beider Projekte und geschlossener Zustand fehlen'}
foreach($taskProject in @($taskPreservation.mainProject,$taskPreservation.additionalProject)){
 foreach($taskFile in @($taskProject.file,$taskProject.backup)){
  $taskResolved=[IO.Path]::GetFullPath((Join-Path $taskRoot $taskFile))
  if([IO.Path]::IsPathRooted($taskFile)){$taskResolved=[IO.Path]::GetFullPath($taskFile)}
  if(!(Test-Path -LiteralPath $taskResolved) -or (Get-TaskHash $taskResolved) -ne $taskProject.sha256){throw 'Gespeicherte Projektdatei oder Sicherung abweichend'}
 }
}
function Assert-TaskOfflineProcessState {
 $taskPresence=Get-BitwigProcessPresence
 if(!$taskPresence.inventoryComplete -or !$taskPresence.closedVerified){throw 'Bitwig ist nicht bestätigt geschlossen'}
 if(Get-NetTCPConnection -State Listen -LocalPort 8876 -ErrorAction SilentlyContinue){throw 'Native Brücke belegt; nicht übernehmen'}
 $taskProcess=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskStart.pid)
 $taskListeners=@(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue)
 if(!$taskProcess){
  if($taskListeners.Count -ne 0){throw 'Alter eigener Prozess fehlt, Endpoint gehört möglicherweise einem anderen Prozess'}
  return [pscustomobject]@{bitwigPresence=$taskPresence;oldServerAbsentVerified=$true;oldServerIdentityVerified=$false;pendingCommands=0;pendingProof='CIM old PID absent and no8875/8876 listener; no old process can execute requests'}
 }
 if($taskProcess.ExecutablePath -ne $taskStart.nodeExecutable -or $taskProcess.CreationDate.ToUniversalTime().Ticks -ne ([DateTimeOffset]$taskStart.processCreation).UtcDateTime.Ticks -or $taskProcess.CommandLine -notmatch '^"C:\\Program Files\\nodejs\\node\.exe" src/server\.mjs$'){throw 'Eigene aktuelle Prozessidentität nicht bestätigt'}
 if($taskListeners.Count -ne 1 -or $taskListeners[0].OwningProcess -ne $taskStart.pid -or $taskListeners[0].LocalAddress -ne '127.0.0.1'){throw 'Loopbacklistener gehört nicht eindeutig zum eigenen Prozess'}
 $taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
 $taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 3
 $taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 3
 if($taskVersion.buildId -ne $taskOld.buildId -or $taskStart.httpBuildId -ne $taskOld.buildId -or !$taskStart.identityVerified -or $taskHealth.bitwigConnected -or $taskHealth.pendingCommands -ne 0){throw 'Eigener HTTP-Build-/Offline-/Pending-Nachweis fehlt'}
 return [pscustomobject]@{bitwigPresence=$taskPresence;oldServerAbsentVerified=$false;oldServerIdentityVerified=$true;pendingCommands=0;pendingProof='Actual identified own HTTP health offline and pending0'}
}
$taskPreflight=Assert-TaskOfflineProcessState
if($CheckOnly){$taskPreflight|ConvertTo-Json -Depth 8 -Compress;return}
$taskBackup=Join-Path $taskRoot ('docs\snapshot-ranged-transition\'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $taskBackup | Out-Null
foreach($taskName in @('CURRENT_RELEASE.json','CURRENT_RELEASE_HTTP_START.json','CURRENT_RELEASE_INSTALLATION.json')){
 $taskSource=Join-Path $taskRoot ('docs\'+$taskName);$taskTarget=Join-Path $taskBackup $taskName
 Copy-Item -LiteralPath $taskSource -Destination $taskTarget
 if((Get-TaskHash $taskSource) -ne (Get-TaskHash $taskTarget)){throw 'Sicherung nicht bestätigt'}
}
$taskArchiveBackup=Join-Path $taskBackup 'Bitwig-API-MCP.bwextension'
Copy-Item -LiteralPath $taskOld.extensionDestination -Destination $taskArchiveBackup
if((Get-TaskHash $taskArchiveBackup) -ne $taskExpectedTarget){throw 'Archivbackup nicht bestätigt'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PREPARED';phase='BEFORE_COPY';backup=$taskBackup;oldBuildId=$taskOld.buildId;newBuildId=$taskStage.buildId;oldPid=$taskStart.pid;oldCreation=$taskStart.processCreation;oldServerAlreadyAbsent=$taskPreflight.oldServerAbsentVerified;finalizeInstalledArchive=[bool]$FinalizeInstalledArchive;copyAttempted=$false;copied=$false;stopAttempted=$false;stopped=$false;manifestSelected=$false;serverStartAttempted=$false;securityChanged=$false;bitwigClosedVerified=$true;bitwigClosureAttribution=$taskPreservation.closureAttribution;nativeVerified=$false;fullGoalComplete=$false}
$taskJournal=Join-Path $taskBackup 'EXECUTION.json'
function Save-TaskJournal {$taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $taskJournal -Encoding utf8}
Save-TaskJournal
try{
 if(!$FinalizeInstalledArchive){$taskReport.copyAttempted=$true;Save-TaskJournal;Copy-Item -LiteralPath $taskStage.archive -Destination $taskOld.extensionDestination -Force}
 if((Get-TaskHash $taskOld.extensionDestination) -ne $taskStage.archiveSha256){throw 'Neue Installation nicht per Zielhash bestätigt'}
 $taskReport.copied=$true;$taskReport.phase='BEFORE_OWN_HTTP_SELECTION';Save-TaskJournal
 $taskNow=Assert-TaskOfflineProcessState
 if((Get-TaskHash $taskOldPath) -ne $taskStage.baseManifestSha256){throw 'Manifest gleichzeitig geändert'}
 if(!$taskNow.oldServerAbsentVerified){
  $taskReport.stopAttempted=$true;Save-TaskJournal
  $null=Assert-TaskOfflineProcessState
  Stop-Process -Id $taskStart.pid -ErrorAction Stop
  if(Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskStart.pid)){throw 'Eigener Prozessstop nicht bestätigt'}
  $taskReport.stopped=$true
 }
 if(Get-NetTCPConnection -State Listen -LocalPort 8875,8876 -ErrorAction SilentlyContinue){throw 'Port nach Prüfung nicht frei; nicht übernehmen'}
 $taskReport.phase='BEFORE_MANIFEST_SELECTION';Save-TaskJournal
 Copy-Item -LiteralPath $taskStagePath -Destination $taskOldPath -Force
 if((Get-TaskHash $taskOldPath) -ne (Get-TaskHash $taskStagePath)){throw 'Manifestauswahl nicht bestätigt'}
 $taskReport.manifestSelected=$true;$taskReport.phase='BEFORE_OWN_HTTP_START';Save-TaskJournal
 $taskInstallation=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SNAPSHOT_RANGED_ARCHIVE_INSTALLED_HASH_VERIFIED';buildId=$taskStage.buildId;copied=$true;archive=$taskStage.archive;target=$taskStage.extensionDestination;actualSha256=(Get-TaskHash $taskStage.extensionDestination);archiveBytes=$taskStage.archiveBytes;backup=$taskBackup;copyMethod=if($FinalizeInstalledArchive){'AUTHORIZED_REGULAR_EXPLORER_COPY_WITH_INDEPENDENT_HASH_READBACK'}else{'GUARDED_POWERSHELL_COPY'};bitwigClosedVerified=$true;loadedInBitwig=$false;nativeVerified=$false;fullGoalComplete=$false;securityChanged=$false}
 foreach($taskName in @('CURRENT_RELEASE_INSTALLATION.json','SNAPSHOT_RANGED_INSTALLATION.json')){$taskInstallation|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskRoot ('docs\'+$taskName)) -Encoding utf8}
 $taskReport.serverStartAttempted=$true;Save-TaskJournal
 & (Join-Path $taskRoot 'start-current-release.ps1')
 Copy-Item -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Destination (Join-Path $taskRoot 'docs\SNAPSHOT_RANGED_HTTP_START.json')
 $taskNewStart=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Raw|ConvertFrom-Json
 if(!$taskNewStart.identityVerified -or !$taskNewStart.httpVerified -or $taskNewStart.httpBuildId -ne $taskStage.buildId){throw 'Neuer HTTP-Start nicht bestätigt'}
 $taskReport.status='INSTALLED_AND_OWN_HTTP_STARTED_OFFLINE';$taskReport.phase='COMPLETE';$taskReport.newPid=$taskNewStart.pid;Save-TaskJournal
}catch{
 $taskReport.status='STOPPED_PARTIAL_OR_UNCERTAIN_STATE';$taskReport.errorType=$_.Exception.GetType().Name;$taskReport.actualTargetHash=Get-TaskHash $taskOld.extensionDestination;Save-TaskJournal
 Write-Output ('Wechseljournal: '+$taskJournal);throw
}
$taskReport|ConvertTo-Json -Depth 8 -Compress
