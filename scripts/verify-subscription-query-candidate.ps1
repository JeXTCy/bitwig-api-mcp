[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskNew=Join-Path $taskRoot 'release-candidates/subscription-query-20261009'
$taskParent=Join-Path $taskRoot 'release-candidates/snapshot-clip-content-20261009'
$taskOutput=Join-Path $taskRoot 'docs/SUBSCRIPTION_QUERY_CANDIDATE_VERIFICATION.json'
if(Test-Path -LiteralPath $taskOutput){throw 'Evidence output exists; do not overwrite'}
$taskSha={param($taskPath)(Get-FileHash -LiteralPath $taskPath -Algorithm SHA256).Hash.ToLowerInvariant()}
$taskRelease=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs/CURRENT_RELEASE.json')|ConvertFrom-Json
$taskInfo=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'build-info.json')|ConvertFrom-Json
$taskLog=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'logs/subscription-query-build.log')
foreach($taskNeedle in @('tests 421','pass 421','fail 0','SubscriptionQueriesTest PASS checks=114','"modules":124','"filesPlusDependencyLock":132','"status":"SOURCE_HASH_PASS"')){if(!$taskLog.Contains($taskNeedle)){throw ('Missing final validation: '+$taskNeedle)}}
$taskBuildScript=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'build.ps1')
$taskClasses=@([regex]::Matches($taskBuildScript,'de\.jextcy\.bitwigmcp\.([A-Za-z0-9]+Test)').Groups|Where-Object Name -eq '1'|ForEach-Object Value)+@([regex]::Matches($taskBuildScript,"([A-Za-z0-9]+Test)='").Groups|Where-Object Name -eq '1'|ForEach-Object Value)|Sort-Object -Unique
if(@($taskClasses).Count -ne 33){throw 'Expected33 required Java test classes'}
foreach($taskClass in $taskClasses){if($taskLog -notmatch ('(?m)^'+[regex]::Escape($taskClass)+' PASS')){throw ('Missing Java class PASS: '+$taskClass)}}
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-TaskArchive([string]$taskPath){$taskZip=[IO.Compression.ZipFile]::OpenRead($taskPath);$taskValues=[ordered]@{};try{foreach($taskEntry in $taskZip.Entries){if($taskEntry.FullName.EndsWith('/')){continue};$taskStream=$taskEntry.Open();try{$taskValues[$taskEntry.FullName]=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose()}}}finally{$taskZip.Dispose()};return ,$taskValues}
$taskParentArchive=Join-Path $taskParent 'dist/Bitwig-API-MCP.bwextension'
if((& $taskSha $taskParentArchive) -ne 'cb4dcb0d43a8ff88eb62bdc976d7e3765071f38c98b5939ed77b442993c5579b'){throw 'Predecessor archive changed'}
$taskBefore=Read-TaskArchive $taskParentArchive;$taskArchive=Join-Path $taskNew 'dist/Bitwig-API-MCP.bwextension';$taskAfter=Read-TaskArchive $taskArchive
$taskAllowed=@('build-info.json','api-inventory.json','de/jextcy/bitwigmcp/Graph.class')
$taskChanges=@();$taskSame=0
foreach($taskName in @(@($taskBefore.Keys)+@($taskAfter.Keys)|Sort-Object -Unique)){if($taskBefore[$taskName] -eq $taskAfter[$taskName]){$taskSame++;continue};if($taskName -notin $taskAllowed){throw ('Unexpected archive delta: '+$taskName)};$taskChanges+=@{name=$taskName;beforeSha256=$taskBefore[$taskName];afterSha256=$taskAfter[$taskName]}}
if(@($taskChanges).Count -ne 3){throw 'Expected three explicit archive deltas'}
foreach($taskName in @('build-info.json','api-inventory.json')){$taskFile=if($taskName -eq 'api-inventory.json'){Join-Path $taskNew 'docs/api-inventory.json'}else{Join-Path $taskNew $taskName};if($taskAfter[$taskName] -ne (& $taskSha $taskFile)){throw 'Packaged metadata mismatch'}}
foreach($taskFile in Get-ChildItem -LiteralPath (Join-Path $taskParent 'src') -Recurse -File){$taskRelative=[IO.Path]::GetRelativePath($taskParent,$taskFile.FullName);if((& $taskSha $taskFile.FullName) -ne (& $taskSha (Join-Path $taskNew $taskRelative))){throw ('Unexpected Node source delta: '+$taskRelative)}}
if((& $taskSha (Join-Path $taskParent 'extension/binding-plan.json')) -ne (& $taskSha (Join-Path $taskNew 'extension/binding-plan.json'))){throw 'Binding plan changed'}
if($taskRelease.buildId -ne '61abd550f064eb545ca9b5704dda2408081e5b2f99ea1dd02836d3a7d25f804f' -or (& $taskSha $taskRelease.archive) -ne $taskRelease.archiveSha256 -or (& $taskSha $taskRelease.extensionDestination) -ne $taskRelease.archiveSha256){throw 'Production archive changed'}
$taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
$taskHealth=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 5
if(!$taskHealth.bitwigConnected -or !$taskHealth.buildMatches -or $taskHealth.state.buildId -ne $taskRelease.buildId -or $taskHealth.state.projectName -ne 'New 1'){throw 'Production runtime differs'}
$taskSource=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'docs/SOURCE_VERIFICATION.json')|ConvertFrom-Json
if($taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskSource.sourceHash -ne $taskInfo.buildId -or $taskSource.filesPlusDependencyLock -ne 132){throw 'Source mismatch'}
$taskReceipt=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SUBSCRIPTION_QUERY_CANDIDATE_BUILD_ARCHIVE_AND_UNCHANGED_PRODUCTION_PASS';candidateBuildId=$taskInfo.buildId;predecessorBuildId=$taskRelease.buildId;archive=$taskArchive;archiveSha256=(& $taskSha $taskArchive);archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;nodeTests=421;javaTestClasses=@($taskClasses).Count;javaClasses=$taskClasses;newJavaChecks=114;nativeFixtureReceipts=10;subscriptionSdkHttpModes=@('stateful','stateless');syntaxModules=124;sourceFilesPlusLock=132;identicalArchiveEntries=$taskSame;archiveDeltas=$taskChanges;nodeSourcesUnchanged=$true;bindingPlanUnchanged=$true;fullBuildLogSha256=(& $taskSha (Join-Path $taskNew 'logs/subscription-query-build.log'));fixtureSha256=(& $taskSha (Join-Path $taskNew 'docs/subscription-query-fixtures.json'));subscribableJavadocSha256=(& $taskSha 'C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api/Subscribable.html');productionBuildId=$taskRelease.buildId;productionExtensionInstanceId=$taskHealth.state.extensionInstanceId;installedArchiveUnchanged=$true;candidateInstalled=$false;candidateStarted=$false;nativeSubscriptionQueryVerified=$false;fullGoalComplete=$false}
$taskReceipt|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $taskOutput -Encoding utf8
Write-Output ($taskReceipt|ConvertTo-Json -Depth 8 -Compress)
