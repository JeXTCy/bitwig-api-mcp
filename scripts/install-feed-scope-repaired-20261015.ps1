$ErrorActionPreference='Stop'
$scopeRoot=Split-Path $PSScriptRoot -Parent
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
function Scope-Hash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant()}
function Scope-Path([string]$Path){if([IO.Path]::IsPathRooted($Path)){return $Path};return Join-Path $scopeRoot $Path}
$scopeProof=Get-Content -LiteralPath (Join-Path $scopeRoot 'docs/FEED_SCOPE_REPAIRED_BUILD_READBACK_20261015.json') -Raw|ConvertFrom-Json
$scopeClosed=Get-Content -LiteralPath (Join-Path $scopeRoot 'docs/FEED_SCOPE_NATIVE_CLOSED_PROCESS_20261015.json') -Raw|ConvertFrom-Json
$scopeEntries=Get-Content -LiteralPath (Join-Path $scopeRoot 'docs/FEED_SCOPE_FIX_REPAIRED_ARCHIVE_ENTRIES_20261015.json') -Raw|ConvertFrom-Json
$scopeJournal=Join-Path $scopeRoot 'docs/FEED_SCOPE_NATIVE_INSTALLATION_20261015.json'
if(Test-Path -LiteralPath $scopeJournal){throw 'Installationsjournal existiert; kein automatischer Wiederholungsversuch'}
if(!$scopeProof.fullBuildPassed -or $scopeProof.terminal.exitCode -ne 0 -or $scopeProof.nodeTests -ne 3455 -or $scopeProof.javaTestClasses -ne 143 -or !$scopeClosed.processGuard.closedVerified -or !$scopeClosed.portsFree){throw 'Vollbuild-/Prozessfreigabe fehlt'}
foreach($scopeFile in $scopeProof.protectedFiles){if((Scope-Hash (Scope-Path $scopeFile.path)) -ne $scopeFile.sha256){throw 'Geschützte Datei abweichend'}}
foreach($scopeFile in @($scopeProof.project,$scopeProof.startup)){if((Scope-Hash (Scope-Path $scopeFile.path)) -ne $scopeFile.sha256){throw 'TEST-Datei abweichend'}}
$scopeDestination=$scopeProof.installed.path
if((Scope-Hash $scopeDestination) -ne $scopeProof.installed.sha256 -or (Scope-Hash $scopeEntries.original.path) -ne $scopeProof.installed.sha256 -or (Scope-Hash $scopeProof.archive) -ne $scopeProof.archiveSha256){throw 'Quelle/Ziel/Rückfall abweichend'}
$scopeGuard=Get-BitwigProcessPresence
if(!$scopeGuard.closedVerified -or @(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in 8875,8876).Count){throw 'Bitwig oder Ports nicht vollständig geschlossen'}
$scopeReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='FEED_SCOPE_REPAIRED_ONE_COPY_PREFLIGHT_PASS';buildId=$scopeProof.buildId;archive=$scopeProof.archive;expectedSha256=$scopeProof.archiveSha256;destination=$scopeDestination;beforeSha256=$scopeProof.installed.sha256;fallback=$scopeEntries.original.path;closedHost=$scopeGuard;copyAttempts=0;installedHashVerified=$false;loadedInBitwig=$false;nativeVerified=$false;fullGoalComplete=$false;foreignExtensionsChanged=$false;stableReleaseManifestChanged=$false;automaticRollback=$false;vaultWritten=$false}
function Save-ScopeReport{$scopeReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $scopeJournal -Encoding utf8}
Save-ScopeReport
if(!(Get-BitwigProcessPresence).closedVerified -or (Scope-Hash $scopeDestination) -ne $scopeReport.beforeSha256){throw 'Host/Ziel unmittelbar vor Austausch abweichend'}
$scopeReport.copyAttempts=1;$scopeReport.status='ONE_FIXED_COPY_SUBMISSION_STARTED';Save-ScopeReport
try{Copy-Item -LiteralPath $scopeProof.archive -Destination $scopeDestination -Force -ErrorAction Stop}catch{$scopeReport.status='COPY_FAILED_NO_RETRY';Save-ScopeReport;throw}
$scopeReport.actualSha256=Scope-Hash $scopeDestination
if($scopeReport.actualSha256 -ne $scopeReport.expectedSha256){$scopeReport.status='COPY_HASH_UNKNOWN_NO_RETRY';Save-ScopeReport;throw 'Zielhash nicht bestätigt'}
foreach($scopeFile in $scopeProof.protectedFiles){if((Scope-Hash (Scope-Path $scopeFile.path)) -ne $scopeFile.sha256){throw 'Geschützte Datei nach Installation abweichend'}}
$scopeReport.installedHashVerified=$true;$scopeReport.status='FEED_SCOPE_REPAIRED_CANDIDATE_INSTALLED_HASH_VERIFIED_NATIVE_PENDING';Save-ScopeReport
Write-Output ('INSTALLED_HASH_VERIFIED build='+$scopeProof.buildId+' sha256='+$scopeReport.actualSha256+' copies=1 nativeVerified=false')
