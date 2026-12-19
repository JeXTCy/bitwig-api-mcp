[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDoc=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\SESSION_SNAPSHOT_CANDIDATE_DOCUMENTATION.json')|ConvertFrom-Json
$taskManifestPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'
$taskOld=Get-Content -Raw -LiteralPath $taskManifestPath|ConvertFrom-Json
$taskNew=Get-Content -Raw -LiteralPath $taskDoc.stagedManifestPath|ConvertFrom-Json
$taskStartPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json'
$taskStart=Get-Content -Raw -LiteralPath $taskStartPath|ConvertFrom-Json
$taskHash={param($p)(Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLowerInvariant()}
if((& $taskHash $taskManifestPath) -ne $taskDoc.currentManifestBeforeSha256 -or (& $taskHash $taskDoc.stagedManifestPath) -ne $taskDoc.stagedManifestSha256){throw 'Manifest oder Kandidat verändert; kein Übergang'}
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs') $taskDoc.stagedManifestPath
if($LASTEXITCODE){throw 'Kandidatenmanifest nicht validiert'}
if((& $taskHash $taskOld.extensionDestination) -ne $taskOld.archiveSha256 -or (& $taskHash $taskDoc.installedBackup.path) -ne $taskOld.archiveSha256){throw 'Installierter Vorwert oder gesicherter Stand abweichend'}
if($taskStart.pid -ne 58992 -or $taskStart.httpBuildId -ne $taskOld.buildId -or $taskStart.releaseDirectory -ne $taskOld.releaseDirectory){throw 'Eigener Startnachweis abweichend'}
$taskProcess=Get-CimInstance Win32_Process -Filter 'ProcessId=58992'
$taskRecorded=if($taskStart.processCreation -is [DateTime]){$taskStart.processCreation.ToUniversalTime()}else{[DateTime]::Parse($taskStart.processCreation).ToUniversalTime()}
if($taskRecorded.ToString('yyyy-MM-ddTHH:mm:ss.fffffffZ') -ne '2026-10-05T22:22:23.3504130Z'){throw 'Eigene aufgezeichnete Startzeit abweichend'}
$taskListeners=@(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue)
if(!$taskProcess -or $taskProcess.ExecutablePath -ne $taskStart.nodeExecutable -or $taskProcess.CreationDate.ToUniversalTime().Ticks -ne $taskRecorded.Ticks -or $taskProcess.CommandLine -ne ('"'+$taskStart.nodeExecutable+'" src/server.mjs') -or $taskListeners.Count -ne 1 -or $taskListeners[0].OwningProcess -ne 58992 -or $taskListeners[0].LocalAddress -ne '127.0.0.1'){throw 'Exakte eigene PID/Startzeit/Exe/Command/Listener nicht bestätigt'}
$taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 5
$taskReadQuietHealth={
 for($taskAttempt=0;$taskAttempt -lt 24;$taskAttempt++){
  $taskSample=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 5
  if($taskSample.pendingCommands -eq 0){return $taskSample}
  Start-Sleep -Milliseconds 250
 }
 throw 'Keine tatsächliche leere Warteschlange beobachtet; kein Übergang'
}
$taskHealth=& $taskReadQuietHealth
if($taskVersion.buildId -ne $taskOld.buildId){throw 'Eigener HTTP-Build nicht bestätigt'}
$taskBitwigRunning=@(Get-CimInstance Win32_Process -Filter "Name='BitwigStudioApp.exe' OR Name='BitwigStudio.exe'").Count -gt 0
$taskNativeListener=@(Get-NetTCPConnection -LocalPort 8876 -State Listen -ErrorAction SilentlyContinue).Count -gt 0
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SESSION_SNAPSHOT_REVIEWABLE_TRANSITION_PREFLIGHT_PASS';previousBuildId=$taskOld.buildId;buildId=$taskNew.buildId;previousPid=58992;previousProcessCreation=$taskStart.processCreation;exactOwnProcessVerified=$true;bitwigRunning=$taskBitwigRunning;nativeListenerPresent=$taskNativeListener;requiresUserSavedAndClosedBitwig=$true;processesStopped=0;extensionCopied=$false;manifestSelected=$false;httpStarted=$false;nativeCandidateVerified=$false;securityChanged=$false;bitwigStarted=$false;fullGoalComplete=$false}
$taskReportPath=Join-Path $taskRoot 'docs\SESSION_SNAPSHOT_PROMOTION_EXECUTION.json'
$taskSave={ $taskReport|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $taskReportPath -Encoding utf8 }
& $taskSave
if($CheckOnly){$taskReport|ConvertTo-Json -Compress;return}
if($taskBitwigRunning -or $taskNativeListener -or $taskHealth.bitwigConnected){throw 'Bitwig oder Brücke aktiv; ausschließlich Benutzer schließt seine gesicherte Arbeit'}
$taskBackup=$taskNew.promotionBackup
foreach($taskName in @('CURRENT_RELEASE_HTTP_START.json','CURRENT_RELEASE_INSTALLATION.json','CURRENT_RELEASE_DEPLOYMENT_FINAL.json','CURRENT_RELEASE_FINAL_VERIFICATION.json','CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json','CURRENT_RELEASE_VAULT_READBACK.json')){
 $taskSource=Join-Path $taskRoot ('docs\'+$taskName);$taskDestination=Join-Path $taskBackup $taskName
 if(Test-Path -LiteralPath $taskDestination){throw 'Vorhandene Übergangssicherung nicht überschreiben'}
 if(Test-Path -LiteralPath $taskSource){Copy-Item -LiteralPath $taskSource -Destination $taskDestination -ErrorAction Stop;if((& $taskHash $taskSource) -ne (& $taskHash $taskDestination)){throw 'Übergangssicherung nicht bestätigt'}}
}
if((& $taskHash $taskOld.extensionDestination) -ne $taskOld.archiveSha256){throw 'Installierter Vorwert unmittelbar vor Kopie geändert'}
Copy-Item -LiteralPath $taskNew.archive -Destination $taskOld.extensionDestination -ErrorAction Stop
if((& $taskHash $taskOld.extensionDestination) -ne $taskNew.archiveSha256){throw 'Neue installierte Datei nicht hashbestätigt; kein Prozessstop'}
$taskReport.extensionCopied=$true;$taskReport.status='SESSION_SNAPSHOT_ARCHIVE_INSTALLED_HASH_VERIFIED';& $taskSave
$taskInstallation=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_INSTALLED_FILE_HASH_VERIFIED';buildId=$taskNew.buildId;target=$taskOld.extensionDestination;expectedSha256=$taskNew.archiveSha256;actualSha256=& $taskHash $taskOld.extensionDestination;beforeSha256=$taskOld.archiveSha256;backup=$taskDoc.installedBackup.path;backupSha256=& $taskHash $taskDoc.installedBackup.path;copied=$true;loadedInBitwig=$false;liveVerified=$false;processesStopped=0;securityChanged=$false}
$taskInstallation|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\SESSION_SNAPSHOT_INSTALLATION.json') -Encoding utf8
$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 5
if($taskHealth.pendingCommands -ne 0 -or $taskHealth.bitwigConnected -or (Get-NetTCPConnection -LocalPort 8876 -State Listen -ErrorAction SilentlyContinue)){throw 'Brücke/Queue unmittelbar vor eigenem Stop verändert'}
$taskHandle=[Diagnostics.Process]::GetProcessById(58992);$taskHandleTicks=$taskHandle.StartTime.ToUniversalTime().Ticks
if(($taskHandleTicks-($taskHandleTicks%10)) -ne $taskRecorded.Ticks){throw 'Prozessidentität unmittelbar vor Stop geändert'}
$taskHandle.Kill();if(!$taskHandle.WaitForExit(10000)){throw 'Eigener Prozess nicht beendet; kein weiterer Start'}
$taskReport.processesStopped=1;$taskReport.status='SESSION_SNAPSHOT_EXACT_OWN_HTTP_STOPPED';& $taskSave
if(Get-NetTCPConnection -LocalPort 8875 -State Listen -ErrorAction SilentlyContinue){throw 'Port jetzt fremd belegt; kein Reclaim'}
if((& $taskHash $taskManifestPath) -ne $taskDoc.currentManifestBeforeSha256){throw 'Manifest während Übergang geändert'}
Copy-Item -LiteralPath $taskDoc.stagedManifestPath -Destination $taskManifestPath -ErrorAction Stop
if((& $taskHash $taskManifestPath) -ne $taskDoc.stagedManifestSha256){throw 'Manifestwechsel nicht bestätigt'}
$taskReport.manifestSelected=$true;& $taskSave
Copy-Item -LiteralPath (Join-Path $taskRoot 'docs\SESSION_SNAPSHOT_INSTALLATION.json') -Destination (Join-Path $taskRoot 'docs\CURRENT_RELEASE_INSTALLATION.json') -ErrorAction Stop
& (Join-Path $taskRoot 'start-current-release.ps1')
if(!$?){throw 'Eigener HTTP-Start fehlgeschlagen; kein blinder weiterer Start'}
$taskNewStart=Get-Content -Raw -LiteralPath $taskStartPath|ConvertFrom-Json
if(!$taskNewStart.httpVerified -or $taskNewStart.httpBuildId -ne $taskNew.buildId){throw 'Neuer HTTP nicht bestätigt'}
$taskReport.httpStarted=$true;$taskReport.pid=$taskNewStart.pid;$taskReport.processCreation=$taskNewStart.processCreation;$taskReport.status='SESSION_SNAPSHOT_INSTALLED_SELECTED_AND_OWN_HTTP_VERIFIED';$taskReport.timestamp=[DateTime]::UtcNow.ToString('o');& $taskSave
$taskReport|ConvertTo-Json -Depth 6 -Compress
