[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
$taskCurrentPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'
$taskPreparedPath=Join-Path $taskRoot 'docs\BATCHED_COMMON_HIERARCHY_LAUNCHER_PIN_RELEASE.json'
$taskOld=Get-Content -LiteralPath $taskCurrentPath -Raw|ConvertFrom-Json
$taskNew=Get-Content -LiteralPath $taskPreparedPath -Raw|ConvertFrom-Json
function Task-Hash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()}
if((Task-Hash $taskCurrentPath) -ne $taskNew.baseManifestSha256 -or $taskOld.buildId -ne $taskNew.previousBuildId){throw 'Auswahlbasis geändert'}
if($taskNew.extensionDestination -ne 'C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'){throw 'Falsches Extensionziel'}
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs') $taskPreparedPath
if($LASTEXITCODE){throw 'Neuer gemeinsamer Release nicht unabhängig bestätigt'}
if(!(Get-BitwigProcessPresence).closedVerified){throw 'Bitwig nicht vollständig geschlossen'}
if((Task-Hash $taskNew.extensionDestination) -ne $taskNew.expectedInstalledBeforeSha256 -or $taskNew.expectedInstalledBeforeSha256 -ne $taskOld.archiveSha256){throw 'Installierter Vorwert geändert'}
$taskOldCheckpoint=Join-Path $taskOld.releaseDirectory ('logs\checkpoints\'+$taskOld.buildId+'\Bitwig-API-MCP.bwextension')
if((Task-Hash $taskOldCheckpoint) -ne $taskOld.archiveSha256){throw 'Unveränderlicher alter Archivcheckpoint fehlt/abweichend'}
$taskServer=Get-CimInstance Win32_Process -Filter 'ProcessId=89472' -ErrorAction Stop
if(!$taskServer -or $taskServer.ExecutablePath -ne 'C:\Program Files\nodejs\node.exe' -or $taskServer.CommandLine -cne '"C:\Program Files\nodejs\node.exe" "C:\Users\JeXTCy-Razer\source\bitwig-api-mcp\scripts\start-current-release.mjs"' -or $taskServer.CreationDate.ToUniversalTime().ToString('o') -ne '2026-10-10T16:26:42.6854420Z'){throw 'Eigener Server nicht eindeutig frisch identifiziert'}
$taskListeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in @(8875,8876))
if(!$taskListeners.Count -or @($taskListeners|Where-Object OwningProcess -ne 89472).Count -or @($taskListeners|Where-Object LocalPort -eq 8875).Count -ne 1){throw 'Portzugehörigkeit nicht eindeutig eigener Server'}
$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -TimeoutSec 10
if(!$taskHealth.ok -or $taskHealth.bitwigConnected -or $taskHealth.pendingCommands -ne 0){throw 'Serverzustand vor Stopp nicht sicher'}
if($CheckOnly){[ordered]@{status='COMMON_HIERARCHY_LAUNCHER_PIN_SWITCH_PREFLIGHT_PASS_NO_MUTATION';buildId=$taskNew.buildId;oldServerPid=89472;oldArchiveCheckpointVerified=$true;oldSelectedWorkingSourceMatches=$false;bitwigClosedVerified=$true}|ConvertTo-Json -Compress;return}
$taskBackup=Join-Path $taskRoot ('docs\common-release-switch\'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $taskBackup|Out-Null
foreach($taskName in @('CURRENT_RELEASE.json','CURRENT_RELEASE_HTTP_START.json','CURRENT_RELEASE_INSTALLATION.json')){ $taskFile=Join-Path $taskRoot ('docs\'+$taskName);if(Test-Path -LiteralPath $taskFile){Copy-Item -LiteralPath $taskFile -Destination (Join-Path $taskBackup $taskName);if((Task-Hash $taskFile) -ne (Task-Hash (Join-Path $taskBackup $taskName))){throw 'Dokumentsicherung abweichend'}} }
$taskFallback=Join-Path $taskBackup 'Bitwig-API-MCP-before.bwextension';Copy-Item -LiteralPath $taskNew.extensionDestination -Destination $taskFallback
if((Task-Hash $taskFallback) -ne $taskOld.archiveSha256){throw 'Archiv-Sicherung abweichend'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PREPARED';buildId=$taskNew.buildId;previousBuildId=$taskOld.buildId;backup=$taskBackup;fallbackArchive=$taskFallback;fallbackArchiveSha256=(Task-Hash $taskFallback);stoppedServerPid=$null;oldSelectedWorkingSourceMatches=$false;oldArchiveCheckpointVerified=$true;bitwigClosedVerified=$true;copyAttempted=$false;installedHashVerified=$false;manifestSelected=$false;httpStarted=$false;nativeVerified=$false;fullGoalComplete=$false;securityChanged=$false}
$taskJournal=Join-Path $taskBackup 'EXECUTION.json'
function Save-TaskReport {$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath $taskJournal -Encoding utf8}
Save-TaskReport
$taskAgain=Get-CimInstance Win32_Process -Filter 'ProcessId=89472'
if(!$taskAgain -or $taskAgain.CreationDate -ne $taskServer.CreationDate -or $taskAgain.CommandLine -cne $taskServer.CommandLine -or !(Get-BitwigProcessPresence).closedVerified){throw 'Identität unmittelbar vor Stopp geändert'}
Stop-Process -Id $taskAgain.ProcessId -ErrorAction Stop
$taskReport.stoppedServerPid=$taskAgain.ProcessId;$taskReport.status='OWN_SERVER_STOPPED';Save-TaskReport
for($taskAttempt=0;$taskAttempt -lt 20;$taskAttempt++){if(!(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in @(8875,8876))){break};Start-Sleep -Milliseconds 250}
if(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in @(8875,8876)){throw 'Ports noch belegt; keinen weiteren Prozess stoppen'}
if(!(Get-BitwigProcessPresence).closedVerified -or (Task-Hash $taskCurrentPath) -ne $taskNew.baseManifestSha256 -or (Task-Hash $taskNew.extensionDestination) -ne $taskOld.archiveSha256){throw 'Zustand vor Kopie geändert'}
$taskReport.copyAttempted=$true;Save-TaskReport
Copy-Item -LiteralPath $taskNew.archive -Destination $taskNew.extensionDestination -Force -ErrorAction Stop
if((Task-Hash $taskNew.extensionDestination) -ne $taskNew.archiveSha256){throw 'Neue Extension nicht zielhashbestätigt'}
$taskReport.installedHashVerified=$true;Save-TaskReport
Copy-Item -LiteralPath $taskPreparedPath -Destination $taskCurrentPath -Force
if((Task-Hash $taskCurrentPath) -ne (Task-Hash $taskPreparedPath)){throw 'Neue Manifestwahl abweichend'}
$taskReport.manifestSelected=$true;Save-TaskReport
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs');if($LASTEXITCODE){throw 'Neue Auswahl nicht bestätigt'}
$taskOut=Join-Path $taskBackup 'http-out.log';$taskErr=Join-Path $taskBackup 'http-error.log'
$taskStarted=Start-Process -FilePath 'C:\Program Files\nodejs\node.exe' -ArgumentList ('"'+(Join-Path $taskRoot 'scripts\start-current-release.mjs')+'"') -WorkingDirectory $taskRoot -WindowStyle Hidden -RedirectStandardOutput $taskOut -RedirectStandardError $taskErr -PassThru
$taskReport.newServerPid=$taskStarted.Id;$taskReport.status='HTTP_PROCESS_STARTED_NOT_YET_VERIFIED';Save-TaskReport
for($taskAttempt=0;$taskAttempt -lt 20;$taskAttempt++){try{$taskReady=Invoke-RestMethod 'http://127.0.0.1:8875/health' -TimeoutSec 2;if($taskReady.ok){break}}catch{};Start-Sleep -Milliseconds 250}
if(!$taskReady.ok -or $taskReady.bitwigConnected -or $taskReady.pendingCommands -ne 0){throw 'Neue HTTP-Laufzeit nicht bestätigt'}
$taskPorts=@(Get-NetTCPConnection -State Listen|Where-Object LocalPort -in @(8875,8876));if(@($taskPorts|Where-Object { $_.OwningProcess -ne $taskStarted.Id -or $_.LocalPort -ne 8875 }).Count -or $taskPorts.Count -ne 1){throw 'Neuer HTTP-Listener nicht eindeutig; Extension-Port muss bei geschlossenem Bitwig frei bleiben'}
if(!(Select-String -LiteralPath $taskOut -SimpleMatch $taskNew.buildId -Quiet)){throw 'Neuer Server meldet Release-ID nicht'}
$taskReport.httpStarted=$true;$taskReport.status='COMMON_RELEASE_INSTALLED_SELECTED_HTTP_VERIFIED_NATIVE_PENDING';Save-TaskReport
$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\BATCHED_COMMON_RELEASE_SWITCH.json') -Encoding utf8
[ordered]@{timestamp=$taskReport.timestamp;status=$taskReport.status;buildId=$taskNew.buildId;pid=$taskStarted.Id;entrypoint=$taskNew.serverEntrypoint;wrapper=(Join-Path $taskRoot 'scripts\start-current-release.mjs');nativeVerified=$false;transition=$taskBackup}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Encoding utf8
[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_INSTALLED_FILE_HASH_VERIFIED';buildId=$taskNew.buildId;target=$taskNew.extensionDestination;expectedSha256=$taskNew.archiveSha256;actualSha256=(Task-Hash $taskNew.extensionDestination);beforeSha256=$taskOld.archiveSha256;backup=$taskFallback;copied=$true;loadedInBitwig=$false;liveVerified=$false;processesStopped=1;securityChanged=$false}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_INSTALLATION.json') -Encoding utf8
$taskReport|ConvertTo-Json -Compress -Depth 3


