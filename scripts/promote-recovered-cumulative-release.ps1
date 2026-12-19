[CmdletBinding()]
param([switch]$CheckOnly,[switch]$Apply,[switch]$UserConfirmedSavedAndClosedBitwig,[switch]$UserAuthorizedExactOwnHttpRestart)
$ErrorActionPreference='Stop'
if($Apply -and $CheckOnly){throw 'Apply und CheckOnly schließen sich aus'}
if($Apply -and (!$UserConfirmedSavedAndClosedBitwig -or !$UserAuthorizedExactOwnHttpRestart)){throw 'Explizite Freigabe für gespeichertes/geschlossenes Bitwig und ausschließlich eigenen HTTP-Prozess fehlt'}
$switchRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'recovered-cumulative-promotion-guards.ps1')
. (Join-Path $PSScriptRoot 'cumulative-transition-core.ps1')
$switchPlanPath=Join-Path $switchRoot 'docs\RECOVERED_CUMULATIVE_PROMOTION_PLAN.json'
$switchPlan=Get-Content -LiteralPath $switchPlanPath -Raw|ConvertFrom-Json
$switchCurrentPath=Join-Path $switchRoot 'docs\CURRENT_RELEASE.json'
$switchOld=Get-Content -LiteralPath $switchCurrentPath -Raw|ConvertFrom-Json
$switchNew=Get-Content -LiteralPath $switchPlan.stagedManifest.path -Raw|ConvertFrom-Json
$switchStart=Get-Content -LiteralPath $switchPlan.startRecord.path -Raw|ConvertFrom-Json
$switchHeaders=@{};if($env:BITWIG_MCP_TOKEN){$switchHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
function Get-SwitchHash([string]$Path){return (Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()}
function Assert-SwitchPins([string]$Phase){
 if($switchPlan.status -ne 'CUMULATIVE_SWITCH_PREPARED_REVIEWABLE_NOT_EXECUTED' -or $switchPlan.pid -ne 73440 -or $switchPlan.candidateDirectory -ne $switchNew.releaseDirectory){throw 'Wechselplan nicht passend'}
 if((Get-SwitchHash $switchPlan.stagedManifest.path) -ne $switchPlan.stagedManifest.sha256){throw 'Stage-Manifest seit Prüfung verändert'}
 foreach($switchControl in $switchPlan.controls){if((Get-SwitchHash (Join-Path $switchRoot $switchControl.path)) -ne $switchControl.sha256){throw 'Übergangscode seit Prüfung verändert'}}
 if((Get-SwitchHash $switchPlan.installedBackup.path) -ne $switchOld.archiveSha256){throw 'Installationssicherung nicht mehr passend'}
 if($switchOld.extensionDestination -ne 'C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension' -or $switchNew.extensionDestination -ne $switchOld.extensionDestination){throw 'Zielpfad abweichend'}
 $switchExpectedManifest=if($Phase -eq 'before-start'){$switchPlan.stagedManifest.sha256}else{$switchPlan.currentManifest.sha256}
 if((Get-SwitchHash $switchCurrentPath) -ne $switchExpectedManifest){throw 'Aktivmanifest zwischenzeitlich geändert'}
 $switchExpectedTarget=if($Phase -eq 'before-copy'){$switchOld.archiveSha256}else{$switchNew.archiveSha256}
 if((Get-SwitchHash $switchOld.extensionDestination) -ne $switchExpectedTarget){throw 'Installierter Zielhash zwischenzeitlich geändert'}
 & node (Join-Path $switchRoot 'scripts\check-current-release.mjs') $switchPlan.stagedManifest.path|Out-Null
 if($LASTEXITCODE){throw 'Stage-Source/Archiv/Generator/Inventur/Dokumente nicht validiert'}
 if($Phase -in @('before-copy','before-stop')){
  if((Get-SwitchHash $switchPlan.startRecord.path) -ne $switchPlan.startRecord.sha256){throw 'Eigener Startnachweis geändert'}
 }
}
function Get-SwitchOwnSnapshot {
 $switchVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $switchHeaders -TimeoutSec 5
 $switchHealth=$null
 for($switchAttempt=0;$switchAttempt -lt 24;$switchAttempt++){
  $switchHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $switchHeaders -TimeoutSec 5
  if($switchHealth.pendingCommands -eq 0 -and ($switchHealth.bitwigConnected -eq $false -or $switchHealth.state.pendingCommands -eq 0)){break}
  Start-Sleep -Milliseconds 125
 }
 $switchProcess=Get-CimInstance Win32_Process -Filter 'ProcessId=73440' -ErrorAction Stop
 $switchListeners=@(Get-NetTCPConnection -LocalPort 8875 -State Listen -ErrorAction SilentlyContinue)
 $switchUtc=Assert-CumulativeOwnHttp -Start $switchStart -Current $switchOld -Process $switchProcess -Listeners $switchListeners -Version $switchVersion -Health $switchHealth
 return @{health=$switchHealth;utc=$switchUtc;presence=Get-BitwigProcessPresence;nativeListeners=@(Get-NetTCPConnection -LocalPort 8876 -State Listen -ErrorAction SilentlyContinue)}
}
Assert-SwitchPins 'before-copy'
$switchInitial=Get-SwitchOwnSnapshot
$switchReady=$true;try{Assert-CumulativeClosedState -Presence $switchInitial.presence -NativeListeners $switchInitial.nativeListeners -Health $switchInitial.health}catch{$switchReady=$false}
$switchReview=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CUMULATIVE_REVIEWABLE_TRANSITION_PREFLIGHT';candidateDirectory=$switchNew.releaseDirectory;buildId=$switchNew.buildId;archiveSha256=$switchNew.archiveSha256;previousBuildId=$switchOld.buildId;previousPid=73440;previousProcessCreation=$switchStart.processCreation;exactOwnProcessVerified=$true;bitwigPresence=$switchInitial.presence;nativeListenerPresent=$switchInitial.nativeListeners.Count -gt 0;bitwigConnected=$switchInitial.health.bitwigConnected;pendingCommands=$switchInitial.health.pendingCommands;readyForSwitch=$switchReady;approvalRequired=$true;extensionCopied=$false;manifestSelected=$false;productionProcessesStopped=0;productionProcessesStarted=0;nativeVerified=$false;fullGoalComplete=$false}
if(!$Apply){$switchReview|ConvertTo-Json -Depth 7|Set-Content -LiteralPath (Join-Path $switchRoot 'docs\RECOVERED_CUMULATIVE_PROMOTION_PREFLIGHT.json') -Encoding utf8;$switchReview|ConvertTo-Json -Depth 7 -Compress;return}
Assert-CumulativeClosedState -Presence $switchInitial.presence -NativeListeners $switchInitial.nativeListeners -Health $switchInitial.health
$switchJournalPath=Join-Path $switchRoot ('docs\recovered-cumulative-promotion-executions\'+[guid]::NewGuid().ToString()+'.json')
New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($switchJournalPath)) -Force|Out-Null
$switchState=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PREPARED';phase='PREPARED';buildId=$switchNew.buildId;archiveSha256=$switchNew.archiveSha256;candidateDirectory=$switchNew.releaseDirectory;previousPid=73440;previousCreation=$switchStart.processCreation;copyAttempted=$false;copyReturned=$false;installedHashVerified=$false;stopAttempted=$false;stopReturned=$false;ownProcessExitVerified=$false;selectionAttempted=$false;selectionReturned=$false;manifestHashVerified=$false;startAttempted=$false;startReturned=$false;newHttpVerified=$false;nativeVerified=$false;fullGoalComplete=$false;userConfirmedSavedAndClosedBitwig=[bool]$UserConfirmedSavedAndClosedBitwig;userAuthorizedExactOwnHttpRestart=[bool]$UserAuthorizedExactOwnHttpRestart;securityChanged=$false;bitwigStartedOrStopped=$false}
$switchOps=@{}
$switchOps.Save={param($s)$s.timestamp=[DateTime]::UtcNow.ToString('o');$s|ConvertTo-Json -Depth 7|Set-Content -LiteralPath $switchJournalPath -Encoding utf8}
$switchOps.Guard={param($phase)
 Assert-SwitchPins $phase
 if($phase -in @('before-copy','before-stop')){$snapshot=Get-SwitchOwnSnapshot;Assert-CumulativeClosedState -Presence $snapshot.presence -NativeListeners $snapshot.nativeListeners -Health $snapshot.health}
 else{
  if(!(Get-BitwigProcessPresence).closedVerified){throw 'Bitwig zwischenzeitlich aktiv'}
  if(Get-NetTCPConnection -LocalPort 8875,8876 -State Listen -ErrorAction SilentlyContinue){throw 'Port zwischenzeitlich belegt; kein Reclaim'}
  if(Get-CimInstance Win32_Process -Filter 'ProcessId=73440' -ErrorAction Stop){throw 'Alte PID wieder vorhanden; kein weiterer Start'}
 }
}
$switchOps.Copy={Copy-Item -LiteralPath $switchNew.archive -Destination $switchOld.extensionDestination -ErrorAction Stop}
$switchOps.VerifyCopy={
 $switchCopiedHash=Get-SwitchHash $switchOld.extensionDestination
 if($switchCopiedHash -ne $switchNew.archiveSha256){throw 'Installations-Hash nicht bestätigt'}
 $switchInstallation=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_INSTALLED_FILE_HASH_VERIFIED';buildId=$switchNew.buildId;candidateDirectory=$switchNew.releaseDirectory;target=$switchOld.extensionDestination;expectedSha256=$switchNew.archiveSha256;actualSha256=$switchCopiedHash;beforeSha256=$switchOld.archiveSha256;backup=$switchPlan.installedBackup.path;backupSha256=$switchPlan.installedBackup.sha256;copied=$true;loadedInBitwig=$false;liveVerified=$false;processesStopped=0;securityChanged=$false;executionJournal=$switchJournalPath}
 $switchInstallation|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $switchRoot 'docs\CURRENT_RELEASE_INSTALLATION.json') -Encoding utf8
 $switchInstallation|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $switchRoot $switchNew.installationEvidence) -Encoding utf8
}
$switchOps.Stop={
 $switchStopSnapshot=Get-SwitchOwnSnapshot
 Assert-CumulativeClosedState -Presence $switchStopSnapshot.presence -NativeListeners $switchStopSnapshot.nativeListeners -Health $switchStopSnapshot.health
 $switchHandle=[Diagnostics.Process]::GetProcessById(73440);$null=$switchHandle.Handle
 $switchTicks=$switchHandle.StartTime.ToUniversalTime().Ticks;$switchRecorded=ConvertTo-PromotionUtc $switchStart.processCreation
 if($switchHandle.HasExited -or ($switchTicks-($switchTicks%10)) -ne $switchRecorded.Ticks){throw 'Eigene Handleidentität vor Stop geändert'}
 $switchHandle.Kill();if(!$switchHandle.WaitForExit(10000)){throw 'Eigener Prozess nicht bestätigt beendet; keine Wiederholung'}
}
$switchOps.VerifyStop={if((Get-CimInstance Win32_Process -Filter 'ProcessId=73440' -ErrorAction Stop) -or (Get-NetTCPConnection -LocalPort 8875 -State Listen -ErrorAction SilentlyContinue)){throw 'Eigener Exit/Portfreigabe nicht bestätigt'}}
$switchOps.Select={Copy-Item -LiteralPath $switchPlan.stagedManifest.path -Destination $switchCurrentPath -ErrorAction Stop}
$switchOps.VerifySelect={if((Get-SwitchHash $switchCurrentPath) -ne $switchPlan.stagedManifest.sha256){throw 'Manifestwechsel nicht hashbestätigt'}}
$switchOps.Start={& (Join-Path $switchRoot 'start-current-release.ps1')|Out-Null;if(!$?){throw 'Eigener Start nicht bestätigt; keine Wiederholung'}}
$switchOps.VerifyStart={
 $switchNewStart=Get-Content -LiteralPath (Join-Path $switchRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Raw|ConvertFrom-Json
 if($switchNewStart.httpVerified -ne $true -or $switchNewStart.identityVerified -ne $true -or $switchNewStart.httpBuildId -ne $switchNew.buildId -or $switchNewStart.releaseDirectory -ne $switchNew.releaseDirectory){throw 'Neue HTTP-/Quellidentität nicht bestätigt'}
 if(!(Get-BitwigProcessPresence).closedVerified -or (Get-NetTCPConnection -LocalPort 8876 -State Listen -ErrorAction SilentlyContinue)){throw 'Bitwig vor Ende wieder geöffnet; Native-Abnahme separat'}
 $switchState.pid=$switchNewStart.pid;$switchState.processCreation=$switchNewStart.processCreation
 $switchNewStart|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $switchRoot $switchNew.httpEvidence) -Encoding utf8
}
try{Invoke-CumulativeTransition -Operations $switchOps -State $switchState|Out-Null}finally{
 try{$switchState.actualInstalledSha256=Get-SwitchHash $switchOld.extensionDestination}catch{$switchState.actualInstalledSha256=$null;$switchState.finalHashReadErrorType=$_.Exception.GetType().FullName}
 & $switchOps.Save $switchState
}
$switchState|ConvertTo-Json -Depth 7 -Compress
