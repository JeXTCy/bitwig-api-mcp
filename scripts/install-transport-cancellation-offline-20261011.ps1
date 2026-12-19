[CmdletBinding()]
param([switch]$AfterManualCopy,[switch]$CheckOnly)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
function Task-Hash([string]$Path){(Get-FileHash -LiteralPath $Path -ErrorAction Stop).Hash.ToLowerInvariant()}
$taskCurrent=Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'
$taskPrepared=Join-Path $taskRoot 'docs\TRANSPORT_CANCELLATION_RELEASE_20261011.json'
$taskOld=Get-Content -LiteralPath $taskCurrent -Raw|ConvertFrom-Json
$taskNew=Get-Content -LiteralPath $taskPrepared -Raw|ConvertFrom-Json
if((Task-Hash $taskCurrent) -ne $taskNew.baseManifestSha256 -or $taskOld.buildId -ne $taskNew.previousBuildId){throw 'Auswahlbasis geändert'}
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs') $taskPrepared
if($LASTEXITCODE){throw 'Neuer Release nicht unabhängig geprüft'}
if(!(Get-BitwigProcessPresence).closedVerified){if($CheckOnly){Write-Output 'SEND_RELEASE_HASHES_VALID_NATIVE_APP_RUNNING_NO_COPY_NO_STOP';return};throw 'Bitwig läuft; kein Austausch'}; if((Task-Hash $taskNew.ownedNativeProjectFile) -ne $taskNew.ownedNativeProjectSha256){throw 'Gesicherte Produktionskopie geändert'}
$taskAllPorts=@(Get-NetTCPConnection -State Listen -ErrorAction Stop)
if(@($taskAllPorts|Where-Object LocalPort -in @(8875,8876)).Count){throw 'HTTP-/Brückenport belegt; keine Prozesse stoppen'}
$taskExpectedInstalled=if($AfterManualCopy){$taskNew.archiveSha256}else{$taskOld.archiveSha256}
if((Task-Hash $taskNew.extensionDestination) -ne $taskExpectedInstalled -or (Task-Hash $taskOld.immutableCheckpoint) -ne $taskOld.archiveSha256){throw 'Installierter oder alter Archivhash abweichend'}
$taskProject=Join-Path $taskRoot 'logs\native-batched-integration-20261010T135338688Z\Project\Bitwig API MCP Integration.bwproject'
if((Task-Hash $taskProject) -ne '92d83904ccd9aec8bfaabf53f78dea5f07a43a570ccc3d4707b7315cbf07c6d0'){throw 'Gesicherte eigene Projektdatei geändert'}
if($CheckOnly){Write-Output 'SEND_RELEASE_OFFLINE_PREFLIGHT_PASS_NO_COPY_NO_STOP';return}
$taskBackup=Join-Path $taskRoot ('docs\common-release-switch\'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $taskBackup|Out-Null
foreach($taskName in @('CURRENT_RELEASE.json','CURRENT_RELEASE_HTTP_START.json','CURRENT_RELEASE_INSTALLATION.json')){ $taskFile=Join-Path $taskRoot ('docs\'+$taskName);if(Test-Path -LiteralPath $taskFile){Copy-Item -LiteralPath $taskFile -Destination (Join-Path $taskBackup $taskName);if((Task-Hash $taskFile) -ne (Task-Hash (Join-Path $taskBackup $taskName))){throw 'Dokumentsicherung abweichend'}} }
$taskFallback=Join-Path $taskBackup 'Bitwig-API-MCP-before.bwextension'
Copy-Item -LiteralPath $(if($AfterManualCopy){$taskOld.immutableCheckpoint}else{$taskNew.extensionDestination}) -Destination $taskFallback
if((Task-Hash $taskFallback) -ne $taskOld.archiveSha256){throw 'Archiv-Sicherung abweichend'}
$taskJournal=Join-Path $taskBackup 'EXECUTION.json'
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OFFLINE_PREFLIGHT_BACKUP_PASS';buildId=$taskNew.buildId;previousBuildId=$taskOld.buildId;fallbackArchive=$taskFallback;fallbackArchiveSha256=(Task-Hash $taskFallback);processesStopped=0;bitwigClosedVerified=$true;portsFreeVerified=$true;projectSha256=(Task-Hash $taskProject);manualCopyHashVerified=[bool]$AfterManualCopy;installedHashVerified=$false;manifestSelected=$false;httpStarted=$false;nativeVerified=$false;fullGoalComplete=$false;securityChanged=$false}
function Save-TaskReport {$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath $taskJournal -Encoding utf8}
Save-TaskReport
if(!(Get-BitwigProcessPresence).closedVerified -or @(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in @(8875,8876)).Count -or (Task-Hash $taskCurrent) -ne $taskNew.baseManifestSha256 -or (Task-Hash $taskNew.extensionDestination) -ne $taskExpectedInstalled){throw 'Zustand unmittelbar vor Auswahl geändert'}
if(!$AfterManualCopy){try{Copy-Item -LiteralPath $taskNew.archive -Destination $taskNew.extensionDestination -Force -ErrorAction Stop}catch{$taskReport.status='REGULAR_COPY_DENIED_SELECTION_UNCHANGED';Save-TaskReport;throw}}
if((Task-Hash $taskNew.extensionDestination) -ne $taskNew.archiveSha256){throw 'Neue Extension nicht zielhashbestätigt'}
$taskReport.installedHashVerified=$true;Save-TaskReport
Copy-Item -LiteralPath $taskPrepared -Destination $taskCurrent -Force
if((Task-Hash $taskCurrent) -ne (Task-Hash $taskPrepared)){throw 'Manifestwahl abweichend'}
$taskReport.manifestSelected=$true;Save-TaskReport
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs');if($LASTEXITCODE){throw 'Neue Auswahl nicht bestätigt'}
$taskOut=Join-Path $taskBackup 'http-out.log';$taskErr=Join-Path $taskBackup 'http-error.log'
$taskStarted=Start-Process -FilePath 'C:\Program Files\nodejs\node.exe' -ArgumentList ('"'+(Join-Path $taskRoot 'scripts\start-current-release.mjs')+'"') -WorkingDirectory $taskRoot -WindowStyle Hidden -RedirectStandardOutput $taskOut -RedirectStandardError $taskErr -PassThru
$taskReport.newServerPid=$taskStarted.Id;$taskReport.status='HTTP_STARTED_PENDING_READBACK';Save-TaskReport
$taskReady=$null
for($taskAttempt=0;$taskAttempt -lt 20;$taskAttempt++){try{$taskReady=Invoke-RestMethod 'http://127.0.0.1:8875/health' -TimeoutSec 2;if($taskReady.ok){break}}catch{};Start-Sleep -Milliseconds 250}
if(!$taskReady.ok -or $taskReady.bitwigConnected -or $taskReady.pendingCommands -ne 0){throw 'HTTP-Laufzeit nicht bestätigt'}
$taskPorts=@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in @(8875,8876))
if($taskPorts.Count -ne 1 -or $taskPorts[0].LocalPort -ne 8875 -or $taskPorts[0].OwningProcess -ne $taskStarted.Id){throw 'Neuer HTTP-Listener nicht eindeutig'}
$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -TimeoutSec 3
if($taskVersion.buildId -ne $taskNew.buildId){throw 'Tatsächlicher HTTP-Build abweichend'}
if(!(Select-String -LiteralPath $taskOut -SimpleMatch $taskNew.buildId -Quiet)){throw 'Server meldet Build-ID nicht'}
$taskReport.httpStarted=$true;$taskReport.status='COMMON_RELEASE_INSTALLED_SELECTED_HTTP_VERIFIED_NATIVE_PENDING';Save-TaskReport
$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\TRANSPORT_CANCELLATION_RELEASE_SWITCH_20261011.json') -Encoding utf8
[ordered]@{timestamp=$taskReport.timestamp;status=$taskReport.status;buildId=$taskNew.buildId;pid=$taskStarted.Id;entrypoint=$taskNew.serverEntrypoint;wrapper=(Join-Path $taskRoot 'scripts\start-current-release.mjs');nativeVerified=$false;transition=$taskBackup}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Encoding utf8
[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_INSTALLED_FILE_HASH_VERIFIED';buildId=$taskNew.buildId;target=$taskNew.extensionDestination;expectedSha256=$taskNew.archiveSha256;actualSha256=(Task-Hash $taskNew.extensionDestination);beforeSha256=$taskOld.archiveSha256;backup=$taskFallback;copied=$true;loadedInBitwig=$false;liveVerified=$false;processesStopped=0;securityChanged=$false}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_INSTALLATION.json') -Encoding utf8
$taskReport|ConvertTo-Json -Compress -Depth 3


