$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
function Task-Hash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()}
$taskPre=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/NATIVE_PRIORITY_PREFLIGHT_20261014.json') -Raw|ConvertFrom-Json
$taskSource=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/NATIVE_PRIORITY_PREINSTALL_SOURCE_20261014.json') -Raw|ConvertFrom-Json
$taskProject=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/NATIVE_PRIORITY_TEST_PROJECT_BASELINE_20261014.json') -Raw|ConvertFrom-Json
$taskJournal=Join-Path $taskRoot 'docs/NATIVE_PRIORITY_INSTALLATION_20261014.json'
if(Test-Path -LiteralPath $taskJournal){throw 'Installationsjournal existiert bereits; keine automatische Wiederholung'}
if($taskSource.status -ne 'PREINSTALL_SOURCE_HASH_PASS' -or $taskSource.buildId -ne $taskPre.development.buildId){throw 'Sourceprüfung fehlt'}
if($taskProject.status -ne 'TEST_PROJECT_SAVED_CLEAN_STOPPED_READBACK_PASS' -or (Task-Hash (Join-Path $taskRoot $taskProject.projectFile.path)) -ne $taskProject.projectFile.sha256){throw 'Saubere TEST-Projektsicherung fehlt'}
$taskDestination=Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension'
if([IO.Path]::GetFullPath($taskDestination) -ne [IO.Path]::GetFullPath($taskPre.selectedInstalled.path)){throw 'Windows-Dokumentenpfad abweichend'}
foreach($taskFile in $taskPre.files){if((Task-Hash $taskFile.path) -ne $taskFile.sha256){throw 'Installationsbestand verändert'}}
if((Task-Hash $taskPre.backup.path) -ne $taskPre.selectedInstalled.sha256 -or (Task-Hash $taskPre.development.archive) -ne $taskPre.development.sha256){throw 'Quelle oder Rückfallsicherung verändert'}
$taskClosed=Get-BitwigProcessPresence
if(!$taskClosed.closedVerified -or @(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in @(8875,8876)).Count){throw 'Host oder Ports aktiv; kein Austausch'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='NATIVE_TEST_INSTALL_PREFLIGHT_PASS';buildId=$taskPre.development.buildId;archive=$taskPre.development.archive;destination=$taskDestination;expectedSha256=$taskPre.development.sha256;beforeSha256=$taskPre.selectedInstalled.sha256;fallback=$taskPre.backup;closedHost=$taskClosed;testProject=$taskProject.projectFile;pathEvidence=[ordered]@{officialSource='https://www.bitwig.com/support/technical_support/how-do-i-add-a-controller-extension-or-script-17/';windowsDocumentsFolder=[Environment]::GetFolderPath('MyDocuments');observedControllerScripts='C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Controller Scripts';oldLoadedBuild=$taskPre.selectedInstalled.buildId;loadedArtifactAbsolutePathDirectlyObserved=$false;postCopyLoadedBuildReadbackRequired=$true};copyAttempts=0;installedHashVerified=$false;loadedInBitwig=$false;nativeVerified=$false;nativeToolsTested=0;processesKilled=0;foreignExtensionsChanged=$false;stableReleaseManifestChanged=$false;fullGoalComplete=$false}
function Save-TaskReport{$taskReport|ConvertTo-Json -Depth 9|Set-Content -LiteralPath $taskJournal -Encoding utf8}
Save-TaskReport
if(!(Get-BitwigProcessPresence).closedVerified -or (Task-Hash $taskDestination) -ne $taskReport.beforeSha256){throw 'Host/Ziel unmittelbar vor Kopie geändert'}
$taskReport.copyAttempts=1;$taskReport.status='ONE_COPY_SUBMISSION_STARTED';Save-TaskReport
try{Copy-Item -LiteralPath $taskReport.archive -Destination $taskDestination -Force -ErrorAction Stop}catch{$taskReport.status='COPY_FAILED_NO_RETRY';Save-TaskReport;throw}
$taskReport.actualSha256=Task-Hash $taskDestination
if($taskReport.actualSha256 -ne $taskReport.expectedSha256){$taskReport.status='COPY_HASH_UNKNOWN_NO_RETRY';Save-TaskReport;throw 'Zielhash nicht bestätigt'}
foreach($taskFile in $taskPre.files|Where-Object name -ne 'Bitwig-API-MCP.bwextension'){if((Task-Hash $taskFile.path) -ne $taskFile.sha256){throw 'Fremde Extension verändert'}}
$taskReport.installedHashVerified=$true;$taskReport.status='DEV191_INSTALLED_HASH_VERIFIED_NATIVE_PENDING';Save-TaskReport
$taskReport|ConvertTo-Json -Depth 3
