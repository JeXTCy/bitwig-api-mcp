[CmdletBinding()]
param([switch]$Apply)
$ErrorActionPreference='Stop'
$offlineRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
$offlineStagePath=Join-Path $offlineRoot 'docs\CAPABILITY_MATRIX_STAGED_RELEASE.json'
$offlineCurrentPath=Join-Path $offlineRoot 'docs\CURRENT_RELEASE.json'
$offlineOld=Get-Content -LiteralPath $offlineCurrentPath -Raw|ConvertFrom-Json
$offlineStage=Get-Content -LiteralPath $offlineStagePath -Raw|ConvertFrom-Json
$offlinePlan=Get-Content -LiteralPath (Join-Path $offlineRoot 'docs\RECOVERED_CUMULATIVE_PROMOTION_PLAN.json') -Raw|ConvertFrom-Json
function Get-OfflineHash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()}
function Assert-OfflineClosed {
 if(!(Get-BitwigProcessPresence).closedVerified){throw 'Bitwig nicht bestätigt geschlossen; keine Offlineinstallation'}
 if(Get-NetTCPConnection -State Listen -LocalPort 8875,8876 -ErrorAction SilentlyContinue){throw 'Port belegt; kein Reclaim oder Stop'}
 foreach($offlinePriorPid in @(55220,73440)){if(Get-CimInstance Win32_Process -Filter ('ProcessId='+$offlinePriorPid) -ErrorAction Stop){throw 'Alter eigener Prozess vorhanden; kein Prozessstop autorisiert in diesem Pfad'}}
}
function Assert-OfflinePins([string]$ManifestHash,[string]$TargetHash){
 if((Get-OfflineHash $offlineCurrentPath) -ne $ManifestHash){throw 'Aktivmanifest zwischenzeitlich geändert'}
 if((Get-OfflineHash $offlineStagePath) -ne $offlinePlan.stagedManifest.sha256){throw 'Kandidatenmanifest geändert'}
 if((Get-OfflineHash $offlineOld.extensionDestination) -ne $TargetHash){throw 'Installierter Zielhash geändert'}
 foreach($offlineControl in $offlinePlan.controls){if((Get-OfflineHash (Join-Path $offlineRoot $offlineControl.path)) -ne $offlineControl.sha256){throw 'Geprüfte Installationskontrolle geändert'}}
 & node (Join-Path $offlineRoot 'scripts\check-current-release.mjs') $offlineStagePath|Out-Null
 if($LASTEXITCODE){throw 'Kandidatenquellen/Archive/Dokumente nicht bestätigt'}
}
if($offlineOld.buildId -ne '4a126501d16a8ede88ce47acf97cedc48ebcc9c382f24acfdcf85d8249e57e7a' -or $offlineStage.buildId -ne 'bed8f2faf3eb83465ecfc5c27efe7b1dbf8cb62de36f31bd56f815d875b4126a' -or $offlineStage.archiveSha256 -ne '73bcc5fc04455ffb4dbd5b58e688674a20d2aa8cacb7079a8236040f136ed56c'){throw 'Konkrete 4a-zu-bed8-Offlinescopebindung fehlt'}
if($offlineOld.extensionDestination -ne 'C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension' -or $offlineStage.extensionDestination -ne $offlineOld.extensionDestination){throw 'Zielpfad abweichend'}
Assert-OfflineClosed
Assert-OfflinePins $offlinePlan.currentManifest.sha256 $offlineOld.archiveSha256
if(!$Apply){Write-Output 'OFFLINE_BED8_PREFLIGHT_PASS_NO_COPY_NO_STOP_NO_START';return}
$offlineBackupDir=Join-Path $offlineRoot ('docs\offline-bed8-backups\'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $offlineBackupDir -ErrorAction Stop|Out-Null
$offlineBackups=@()
foreach($offlineSource in @($offlineCurrentPath,(Join-Path $offlineRoot 'docs\CURRENT_RELEASE_HTTP_START.json'),(Join-Path $offlineRoot 'docs\CURRENT_RELEASE_INSTALLATION.json'),(Join-Path $offlineRoot 'HANDOVER.md'),$offlineOld.extensionDestination)){
 $offlineSourceHash=Get-OfflineHash $offlineSource;$offlineBackupPath=Join-Path $offlineBackupDir ([IO.Path]::GetFileName($offlineSource))
 Copy-Item -LiteralPath $offlineSource -Destination $offlineBackupPath -ErrorAction Stop
 if((Get-OfflineHash $offlineBackupPath) -ne $offlineSourceHash){throw 'Sicherung nicht bestätigt'}
 $offlineBackups+=@{path=$offlineBackupPath;sha256=$offlineSourceHash;original=$offlineSource}
}
$offlineReceiptPath=Join-Path $offlineRoot 'docs\OFFLINE_BED8_INSTALLATION.json'
if(Test-Path -LiteralPath $offlineReceiptPath){throw 'Vorhandenen konkreten Ausführungsbeleg nicht überschreiben'}
$offlineState=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OFFLINE_BED8_INSTALLATION_STARTED';phase='BACKUPS_VERIFIED';buildId=$offlineStage.buildId;archiveSha256=$offlineStage.archiveSha256;candidateDirectory=$offlineStage.releaseDirectory;backups=$offlineBackups;standingAuthorization='Explicit adoption of full attachment including installation and HTTP start; no process-stop operation required because Bitwig and old own processes are independently absent.';new73440ApprovalReceived=$false;oldProcessesConfirmedAbsent=$true;bitwigClosedBeforeMutation=$true;manifestSelected=$false;extensionInstalledHashVerified=$false;httpStarted=$false;httpVerified=$false;nativeVerified=$false;fullGoalComplete=$false;productionProcessesStopped=0;bitwigStartedOrStopped=$false;securityChanged=$false}
function Save-OfflineReceipt {$offlineState.timestamp=[DateTime]::UtcNow.ToString('o');$offlineState|ConvertTo-Json -Depth 7|Set-Content -LiteralPath $offlineReceiptPath -Encoding utf8}
Save-OfflineReceipt
try{
 Assert-OfflineClosed;Assert-OfflinePins $offlinePlan.currentManifest.sha256 $offlineOld.archiveSha256
 $offlineState.phase='MANIFEST_SELECTION_REQUESTED';Save-OfflineReceipt
 Copy-Item -LiteralPath $offlineStagePath -Destination $offlineCurrentPath -ErrorAction Stop
 if((Get-OfflineHash $offlineCurrentPath) -ne $offlinePlan.stagedManifest.sha256){throw 'Manifestwechsel nicht bestätigt'}
 $offlineState.manifestSelected=$true;$offlineState.phase='MANIFEST_SELECTED';Save-OfflineReceipt
 Assert-OfflineClosed;Assert-OfflinePins $offlinePlan.stagedManifest.sha256 $offlineOld.archiveSha256
 & (Join-Path $offlineRoot 'install-current-release.ps1')|Out-Null
 if(!$?){throw 'Bestehender geprüfter Installer nicht erfolgreich'}
 if((Get-OfflineHash $offlineOld.extensionDestination) -ne $offlineStage.archiveSha256){throw 'Installierter Kandidatenhash nicht bestätigt'}
 $offlineState.extensionInstalledHashVerified=$true;$offlineState.phase='EXTENSION_INSTALLED_HASH_VERIFIED';Save-OfflineReceipt
 Copy-Item -LiteralPath (Join-Path $offlineRoot 'docs\CURRENT_RELEASE_INSTALLATION.json') -Destination (Join-Path $offlineRoot $offlineStage.installationEvidence) -ErrorAction Stop
 Assert-OfflineClosed;Assert-OfflinePins $offlinePlan.stagedManifest.sha256 $offlineStage.archiveSha256
 $offlineState.phase='OWN_HTTP_START_REQUESTED';Save-OfflineReceipt
 & (Join-Path $offlineRoot 'start-current-release.ps1')|Out-Null
 if(!$?){throw 'Eigener HTTP-Start nicht bestätigt; keine Wiederholung'}
 $offlineStart=Get-Content -LiteralPath (Join-Path $offlineRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Raw|ConvertFrom-Json
 if($offlineStart.identityVerified -ne $true -or $offlineStart.httpVerified -ne $true -or $offlineStart.httpBuildId -ne $offlineStage.buildId){throw 'Eigener HTTP-/Buildnachweis fehlt'}
 $offlineState.httpStarted=$true;$offlineState.httpVerified=$true;$offlineState.pid=$offlineStart.pid;$offlineState.processCreation=$offlineStart.processCreation
 Copy-Item -LiteralPath (Join-Path $offlineRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Destination (Join-Path $offlineRoot $offlineStage.httpEvidence) -ErrorAction Stop
 $offlineState.phase='INSTALLED_AND_HTTP_VERIFIED_NATIVE_NOT_LOADED';$offlineState.status='OFFLINE_BED8_INSTALLATION_HTTP_PASS_NATIVE_NOT_LOADED';Save-OfflineReceipt
}catch{$offlineState.status='OFFLINE_BED8_PARTIAL_OR_UNCERTAIN_STOP_NO_RETRY';$offlineState.errorType=$_.Exception.GetType().FullName;Save-OfflineReceipt;throw}
$offlineState|ConvertTo-Json -Depth 7 -Compress
