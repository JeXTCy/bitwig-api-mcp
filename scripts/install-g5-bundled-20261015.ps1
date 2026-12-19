$ErrorActionPreference='Stop'
$scopeRoot=Split-Path $PSScriptRoot -Parent
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
function Scope-Hash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()}
function Scope-Path([string]$Path){if([IO.Path]::IsPathRooted($Path)){return $Path};return Join-Path $scopeRoot $Path}
$scopeProof=Get-Content -LiteralPath (Join-Path $scopeRoot 'docs/G5_BUNDLED_BUILD_READBACK_20261015.json') -Raw|ConvertFrom-Json
$scopeClosed=Get-Content -LiteralPath (Join-Path $scopeRoot 'docs/G5_NATIVE_CLOSED_PROCESS_20261015.json') -Raw|ConvertFrom-Json
$scopeEntries=Get-Content -LiteralPath (Join-Path $scopeRoot 'docs/G5_BUNDLED_REBUILT_ARCHIVE_READBACK_20261015.json') -Raw|ConvertFrom-Json
$scopeSaved=Get-Content -LiteralPath (Join-Path $scopeRoot 'docs/G5_USER_SAVED_TEST_BASELINE_20261015.json') -Raw|ConvertFrom-Json
if(!$scopeSaved.humanAuthorized -or $scopeSaved.status -ne 'USER_SAVED_OWN_MAIN_FILE_HASH_BACKUP_CLOSED_HOST_VERIFIED_REOPEN_PENDING' -or $scopeSaved.buildId -ne $scopeProof.buildId -or $scopeSaved.project.path -ne $scopeProof.project.path -or $scopeSaved.previousProject.sha256 -ne $scopeProof.project.sha256){throw 'Bestätigte neue eigene Save-Baseline fehlt'}
if((Scope-Hash (Scope-Path $scopeProof.project.postCopy)) -ne $scopeProof.project.sha256 -or (Scope-Hash (Scope-Path $scopeSaved.project.postCopy)) -ne $scopeSaved.project.sha256 -or (Scope-Hash (Scope-Path $scopeSaved.closedProcessProof)) -ne $scopeSaved.closedProcessProofSha256){throw 'Alte/neue Sicherung oder Closed-Beleg abweichend'}
$scopeJournal=Join-Path $scopeRoot 'docs/G5_NATIVE_INSTALLATION_20261015.json'
if(Test-Path -LiteralPath $scopeJournal){throw 'Installationsjournal existiert; kein automatischer Wiederholungsversuch'}
if(!$scopeProof.completeValidationPassed -or $scopeProof.validationMethod -ne "IDENTICAL_ARCHIVE_WITH_146_JAVA_PASSES_AND_FRESH_FULL_NODE_SYNTAX_SOURCE_PIPELINE" -or $scopeProof.terminal.sessionId -ne 23048 -or $scopeProof.javaFullBuildTerminal.sessionId -ne 85376 -or $scopeProof.javaFullBuildTerminal.javaClassesPassed -ne 146 -or $scopeProof.terminal.exitCode -ne 0 -or $scopeProof.nodeTests -ne 3459 -or $scopeProof.javaTestClasses -ne 146 -or !$scopeClosed.processGuard.closedVerified -or !$scopeClosed.portsFree){throw 'Vollbuild-/Prozessfreigabe fehlt'}
foreach($scopeFile in $scopeProof.protectedFiles){if((Scope-Hash (Scope-Path $scopeFile.path)) -ne $scopeFile.sha256){throw 'Geschützte Datei abweichend'}}
foreach($scopeFile in @($scopeSaved.project,$scopeProof.startup)){if((Scope-Hash (Scope-Path $scopeFile.path)) -ne $scopeFile.sha256){throw 'TEST-Datei abweichend'}}
$scopeDestination=$scopeProof.installed.path
if((Scope-Hash $scopeDestination) -ne $scopeProof.installed.sha256 -or (Scope-Hash $scopeEntries.baseline.path) -ne $scopeProof.installed.sha256 -or (Scope-Hash $scopeProof.archive) -ne $scopeProof.archiveSha256){throw 'Quelle/Ziel/Rückfall abweichend'}
$scopeGuard=Get-BitwigProcessPresence
if(!$scopeGuard.closedVerified -or @(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in 8875,8876).Count){throw 'Bitwig oder Ports nicht vollständig geschlossen'}
$scopeReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='G5_BUNDLED_ONE_COPY_PREFLIGHT_PASS';buildId=$scopeProof.buildId;archive=$scopeProof.archive;expectedSha256=$scopeProof.archiveSha256;destination=$scopeDestination;saveBaseline='docs/G5_USER_SAVED_TEST_BASELINE_20261015.json';projectSha256=$scopeSaved.project.sha256;previousProjectSha256=$scopeProof.project.sha256;beforeSha256=$scopeProof.installed.sha256;fallback=$scopeEntries.baseline.path;closedHost=$scopeGuard;copyAttempts=0;installedHashVerified=$false;loadedInBitwig=$false;nativeVerified=$false;fullGoalComplete=$false;foreignExtensionsChanged=$false;stableReleaseManifestChanged=$false;automaticRollback=$false;vaultWritten=$false}
function Save-ScopeReport{$scopeReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $scopeJournal -Encoding utf8}
Save-ScopeReport
if(!(Get-BitwigProcessPresence).closedVerified -or (Scope-Hash $scopeDestination) -ne $scopeReport.beforeSha256){throw 'Host/Ziel unmittelbar vor Austausch abweichend'}
$scopeReport.copyAttempts=1;$scopeReport.status='ONE_FIXED_COPY_SUBMISSION_STARTED';Save-ScopeReport
try{Copy-Item -LiteralPath $scopeProof.archive -Destination $scopeDestination -Force -ErrorAction Stop}catch{$scopeReport.status='COPY_FAILED_NO_RETRY';Save-ScopeReport;throw}
$scopeReport.actualSha256=Scope-Hash $scopeDestination
if($scopeReport.actualSha256 -ne $scopeReport.expectedSha256){$scopeReport.status='COPY_HASH_UNKNOWN_NO_RETRY';Save-ScopeReport;throw 'Zielhash nicht bestätigt'}
foreach($scopeFile in $scopeProof.protectedFiles){if((Scope-Hash (Scope-Path $scopeFile.path)) -ne $scopeFile.sha256){throw 'Geschützte Datei nach Installation abweichend'}}
$scopeReport.installedHashVerified=$true;$scopeReport.status='G5_BUNDLED_CANDIDATE_INSTALLED_HASH_VERIFIED_NATIVE_PENDING';Save-ScopeReport
Write-Output ('INSTALLED_HASH_VERIFIED build='+$scopeProof.buildId+' sha256='+$scopeReport.actualSha256+' copies=1 nativeVerified=false')
