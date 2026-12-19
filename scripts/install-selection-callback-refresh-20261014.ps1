$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
function Task-Hash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()}
$taskSnapshot=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/SELECTION_CALLBACK_REFRESH_DEVELOPMENT_SNAPSHOT_20261014.json') -Raw|ConvertFrom-Json
$taskBaseline=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/SELECTION_CALLBACK_REFRESH_BASELINE_20261014.json') -Raw|ConvertFrom-Json
$taskPre=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/NATIVE_PRIORITY_PREFLIGHT_20261014.json') -Raw|ConvertFrom-Json
$taskNative=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/NATIVE_SELECTION_INVALIDATION_TEST_PRESERVATION_20261014.json') -Raw|ConvertFrom-Json
if($taskNative.status -ne 'OWNED_TEST_FILES_PRESERVED_INVALIDATION_CAUSE_CYCLE_CLOSED' -or !$taskNative.nativeSequenceKnown -or !$taskNative.ownSessionTerminated -or $taskNative.unresolvedRequests -ne 0 -or $taskNative.historicalUnknownReceiptsReclassified){throw 'Vorheriger Diagnosezyklus nicht vollständig bekannt beendet'}
$taskJournal=Join-Path $taskRoot 'docs/SELECTION_CALLBACK_REFRESH_INSTALLATION_20261014.json'
if(Test-Path -LiteralPath $taskJournal){throw 'Journal existiert; kein automatischer zweiter Versuch'}
if($taskSnapshot.status -ne 'SELECTION_CALLBACK_REFRESH_SOURCE_ARCHIVE_SDK_OFFLINE_READBACK_PASS' -or !$taskSnapshot.fullBuildPassed -or $taskSnapshot.nodeTests -ne 3224 -or $taskSnapshot.javaTestClasses -ne 134){throw 'Vollständige unabhängige Buildprüfung fehlt'}
$taskDestination=Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension'
$taskBeforeHash='14532901c774f827cac30f56c3f55b2a04c99c97bb06704ce742f6668ec2a472'
$taskFallback=Join-Path $taskBaseline.destination 'dist\Bitwig-API-MCP.bwextension'
if((Task-Hash $taskDestination) -ne $taskBeforeHash -or (Task-Hash $taskFallback) -ne $taskBeforeHash -or (Task-Hash $taskSnapshot.archive) -ne $taskSnapshot.archiveSha256){throw 'Ziel/Quelle/59bd-Rückfall abweichend'}
foreach($taskFile in $taskPre.files|Where-Object name -ne 'Bitwig-API-MCP.bwextension'){if((Task-Hash $taskFile.path) -ne $taskFile.sha256){throw 'Fremde Extension verändert'}}
foreach($taskProject in $taskNative.projects){if((Task-Hash $taskProject.path) -ne $taskProject.sha256){throw 'Gesicherte TEST-Datei verändert'}}
$taskClosed=Get-BitwigProcessPresence
if(!$taskClosed.closedVerified -or @(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in @(8875,8876)).Count){throw 'Host oder Ports nicht sicher frei'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SELECTION_CALLBACK_REFRESH_DEV_INSTALL_PREFLIGHT_PASS';buildId=$taskSnapshot.buildId;archive=$taskSnapshot.archive;destination=$taskDestination;expectedSha256=$taskSnapshot.archiveSha256;beforeSha256=$taskBeforeHash;fallback=[ordered]@{path=$taskFallback;sha256=$taskBeforeHash};old93Fallback=$taskPre.backup;closedHost=$taskClosed;copyAttempts=0;installedHashVerified=$false;loadedInBitwig=$false;nativeVerified=$false;fullGoalComplete=$false;foreignExtensionsChanged=$false;stableReleaseManifestChanged=$false;unknownFirstReceiptRetained=$true;automaticDawRollback=$false;vaultWritten=$false}
function Save-TaskReport{$taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $taskJournal -Encoding utf8}
Save-TaskReport
if(!(Get-BitwigProcessPresence).closedVerified -or (Task-Hash $taskDestination) -ne $taskBeforeHash){throw 'Host/Ziel unmittelbar vor Austausch geändert'}
$taskReport.copyAttempts=1;$taskReport.status='ONE_FIXED_COPY_SUBMISSION_STARTED';Save-TaskReport
try{Copy-Item -LiteralPath $taskSnapshot.archive -Destination $taskDestination -Force -ErrorAction Stop}catch{$taskReport.status='COPY_FAILED_NO_RETRY';Save-TaskReport;throw}
$taskReport.actualSha256=Task-Hash $taskDestination
if($taskReport.actualSha256 -ne $taskReport.expectedSha256){$taskReport.status='COPY_HASH_UNKNOWN_NO_RETRY';Save-TaskReport;throw 'Zielhash nicht bestätigt'}
foreach($taskFile in $taskPre.files|Where-Object name -ne 'Bitwig-API-MCP.bwextension'){if((Task-Hash $taskFile.path) -ne $taskFile.sha256){throw 'Fremde Extension verändert'}}
$taskReport.installedHashVerified=$true;$taskReport.status='SELECTION_CALLBACK_REFRESH_DEV191_INSTALLED_HASH_VERIFIED_NATIVE_PENDING';Save-TaskReport
$taskReport|ConvertTo-Json -Depth 3

