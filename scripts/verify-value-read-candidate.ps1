[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskNew=Join-Path $taskRoot 'release-candidates/value-read-evidence-20261009'
$taskParent=Join-Path $taskRoot 'release-candidates/note-cell-readback-20261009'
$taskRelease=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs/CURRENT_RELEASE.json')|ConvertFrom-Json
$taskInfo=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'build-info.json')|ConvertFrom-Json
$taskLog=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'logs/value-read-build-final.log')
foreach($taskNeedle in @('tests 418','pass 418','fail 0','ValueReadEvidenceTest PASS checks=60 receipts=8','"modules":123','"filesPlusDependencyLock":129','"status":"SOURCE_HASH_PASS"')){if(!$taskLog.Contains($taskNeedle)){throw ('Missing final validation: '+$taskNeedle)}}
$taskBuildScript=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'build.ps1')
$taskClasses=@([regex]::Matches($taskBuildScript,'de\.jextcy\.bitwigmcp\.([A-Za-z0-9]+Test)').Groups|Where-Object Name -eq '1'|ForEach-Object Value)+@([regex]::Matches($taskBuildScript,"([A-Za-z0-9]+Test)='").Groups|Where-Object Name -eq '1'|ForEach-Object Value)|Sort-Object -Unique
if(@($taskClasses).Count -ne 30){throw 'Expected30 required Java test classes'}
foreach($taskClass in $taskClasses){if($taskLog -notmatch ('(?m)^'+[regex]::Escape($taskClass)+' PASS')){throw ('Missing Java class PASS: '+$taskClass)}}
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-TaskArchive([string]$taskPath){$taskZip=[IO.Compression.ZipFile]::OpenRead($taskPath);$taskValues=[ordered]@{};try{foreach($taskEntry in $taskZip.Entries){if($taskEntry.FullName.EndsWith('/')){continue};$taskStream=$taskEntry.Open();try{$taskValues[$taskEntry.FullName]=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose()}}}finally{$taskZip.Dispose()};return ,$taskValues}
$taskSha={param($taskPath)(Get-FileHash -LiteralPath $taskPath -Algorithm SHA256).Hash.ToLowerInvariant()}
$taskParentArchive=Join-Path $taskParent 'dist/Bitwig-API-MCP.bwextension'
if((& $taskSha $taskParentArchive) -ne 'fd604c4bec823e995a6c2de0368bb6aaac35e63a5d117e46513aafc7b31b7a19'){throw 'Prepared predecessor archive changed'}
$taskBefore=Read-TaskArchive $taskParentArchive;$taskArchive=Join-Path $taskNew 'dist/Bitwig-API-MCP.bwextension';$taskAfter=Read-TaskArchive $taskArchive
$taskAllowed=@('build-info.json','api-inventory.json','de/jextcy/bitwigmcp/Extension.class','de/jextcy/bitwigmcp/Graph.class','de/jextcy/bitwigmcp/CommandEvidence.class','de/jextcy/bitwigmcp/CommandEvidence$Frame.class','de/jextcy/bitwigmcp/PlayingNotes.class')
$taskChanges=@();$taskSame=0
foreach($taskName in @(@($taskBefore.Keys)+@($taskAfter.Keys)|Sort-Object -Unique)){if($taskBefore[$taskName] -eq $taskAfter[$taskName]){$taskSame++;continue};if($taskName -notin $taskAllowed){throw ('Unexpected archive delta: '+$taskName)};$taskChanges+=@{name=$taskName;beforeSha256=$taskBefore[$taskName];afterSha256=$taskAfter[$taskName]}}
if(@($taskChanges).Count -ne 7){throw 'Expected seven explicit archive deltas'}
if($taskRelease.buildId -ne '95354bf1b799b47ca73999f1552d7daab9ecf541a44d2d13505920a25f3addb6' -or (& $taskSha $taskRelease.archive) -ne $taskRelease.archiveSha256 -or (& $taskSha $taskRelease.extensionDestination) -ne $taskRelease.archiveSha256){throw 'Production archive changed'}
$taskHealth=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/health' -TimeoutSec 5
if(!$taskHealth.bitwigConnected -or !$taskHealth.buildMatches -or $taskHealth.state.buildId -ne $taskRelease.buildId -or $taskHealth.state.projectName -ne 'New 1'){throw 'Production runtime differs'}
$taskTargeted=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'logs/value-read-targeted-final.log');foreach($taskNeedle in @('tests 16','pass 16','fail 0')){if(!$taskTargeted.Contains($taskNeedle)){throw 'Targeted checks missing'}}
$taskSource=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'docs/SOURCE_VERIFICATION.json')|ConvertFrom-Json;if($taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskSource.sourceHash -ne $taskInfo.buildId){throw 'Source mismatch'}
$taskReceipt=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='VALUE_READ_CANDIDATE_BUILD_ARCHIVE_AND_UNCHANGED_PRODUCTION_PASS';candidateBuildId=$taskInfo.buildId;predecessorBuildId='87ca56daff439d4917ac28376f63e9b1c90a80cd65eb6a703250b08485c9cf12';archive=$taskArchive;archiveSha256=(& $taskSha $taskArchive);archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;nodeTests=418;javaTestClasses=@($taskClasses).Count;javaClasses=$taskClasses;newJavaChecks=60;nativeFixtureReceipts=8;syntaxModules=123;sourceFilesPlusLock=129;identicalArchiveEntries=$taskSame;archiveDeltas=$taskChanges;fullBuildLogSha256=(& $taskSha (Join-Path $taskNew 'logs/value-read-build-final.log'));targetedLogSha256=(& $taskSha (Join-Path $taskNew 'logs/value-read-targeted-final.log'));targetedNodeTests=16;fixtureSha256=(& $taskSha (Join-Path $taskNew 'docs/value-read-evidence-fixtures.json'));productionBuildId=$taskRelease.buildId;productionExtensionInstanceId=$taskHealth.state.extensionInstanceId;installedArchiveUnchanged=$true;candidateInstalled=$false;candidateStarted=$false;nativeReadErrorFixVerified=$false;fullGoalComplete=$false}
$taskOutput=Join-Path $taskRoot 'docs/VALUE_READ_CANDIDATE_VERIFICATION.json';if(Test-Path -LiteralPath $taskOutput){throw 'Evidence output exists; do not overwrite'}
$taskReceipt|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $taskOutput -Encoding utf8
Write-Output ($taskReceipt|ConvertTo-Json -Depth 8 -Compress)
