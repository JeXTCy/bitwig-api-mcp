[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskNew=Join-Path $taskRoot 'release-candidates/snapshot-clip-content-20261009'
$taskParent=Join-Path $taskRoot 'release-candidates/snapshot-alias-absence-20261009'
$taskOutput=Join-Path $taskRoot 'docs/SNAPSHOT_CLIP_CONTENT_CANDIDATE_VERIFICATION.json'
if(Test-Path -LiteralPath $taskOutput){throw 'Evidence output exists; do not overwrite'}
$taskSha={param($taskPath)(Get-FileHash -LiteralPath $taskPath -Algorithm SHA256).Hash.ToLowerInvariant()}
$taskRelease=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs/CURRENT_RELEASE.json')|ConvertFrom-Json
$taskInfo=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'build-info.json')|ConvertFrom-Json
$taskLog=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'logs/snapshot-clip-content-build-attempt-1.log')
foreach($taskNeedle in @('tests 418','pass 418','fail 0','SessionSnapshotClipContentTest PASS checks=90 receipts=6','"modules":123','"filesPlusDependencyLock":131','"status":"SOURCE_HASH_PASS"')){if(!$taskLog.Contains($taskNeedle)){throw ('Missing final validation: '+$taskNeedle)}}
$taskBuildScript=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'build.ps1')
$taskClasses=@([regex]::Matches($taskBuildScript,'de\.jextcy\.bitwigmcp\.([A-Za-z0-9]+Test)').Groups|Where-Object Name -eq '1'|ForEach-Object Value)+@([regex]::Matches($taskBuildScript,"([A-Za-z0-9]+Test)='").Groups|Where-Object Name -eq '1'|ForEach-Object Value)|Sort-Object -Unique
if(@($taskClasses).Count -ne 32){throw 'Expected32 required Java test classes'}
foreach($taskClass in $taskClasses){if($taskLog -notmatch ('(?m)^'+[regex]::Escape($taskClass)+' PASS')){throw ('Missing Java class PASS: '+$taskClass)}}
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-TaskArchive([string]$taskPath){$taskZip=[IO.Compression.ZipFile]::OpenRead($taskPath);$taskValues=[ordered]@{};try{foreach($taskEntry in $taskZip.Entries){if($taskEntry.FullName.EndsWith('/')){continue};$taskStream=$taskEntry.Open();try{$taskValues[$taskEntry.FullName]=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose()}}}finally{$taskZip.Dispose()};return ,$taskValues}
$taskParentArchive=Join-Path $taskParent 'dist/Bitwig-API-MCP.bwextension'
if((& $taskSha $taskParentArchive) -ne '10ea5f55c84cc173901ac25c0fb3230c2cd1cb4a513f6a142b3e6c9e2eccd76f'){throw 'Predecessor archive changed'}
$taskBefore=Read-TaskArchive $taskParentArchive;$taskArchive=Join-Path $taskNew 'dist/Bitwig-API-MCP.bwextension';$taskAfter=Read-TaskArchive $taskArchive
$taskAllowed=@('build-info.json','api-inventory.json','de/jextcy/bitwigmcp/SessionSnapshot.class','de/jextcy/bitwigmcp/SessionSnapshot$ObservedExistence.class','de/jextcy/bitwigmcp/SessionSnapshot$ObservedSlotContent.class','de/jextcy/bitwigmcp/SessionSnapshot$ObservedEmptyColor.class')
$taskChanges=@();$taskSame=0
foreach($taskName in @(@($taskBefore.Keys)+@($taskAfter.Keys)|Sort-Object -Unique)){if($taskBefore[$taskName] -eq $taskAfter[$taskName]){$taskSame++;continue};if($taskName -notin $taskAllowed){throw ('Unexpected archive delta: '+$taskName)};$taskChanges+=@{name=$taskName;beforeSha256=$taskBefore[$taskName];afterSha256=$taskAfter[$taskName]}}
if(@($taskChanges).Count -ne 6){throw 'Expected six explicit archive deltas'}
$taskJavap='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin\javap.exe'
$taskOldBytecode=@(& $taskJavap -p -c -v -classpath $taskParentArchive 'de.jextcy.bitwigmcp.SessionSnapshot$ObservedExistence' | Where-Object {$_ -notmatch '^Classfile |^  SHA-256 checksum |^\s*line \d+:\s*\d+\s*$'});if($LASTEXITCODE){throw 'Predecessor bytecode inspection failed'}
$taskNewBytecode=@(& $taskJavap -p -c -v -classpath $taskArchive 'de.jextcy.bitwigmcp.SessionSnapshot$ObservedExistence' | Where-Object {$_ -notmatch '^Classfile |^  SHA-256 checksum |^\s*line \d+:\s*\d+\s*$'});if($LASTEXITCODE){throw 'Candidate bytecode inspection failed'}
if(($taskOldBytecode -join "`n") -cne ($taskNewBytecode -join "`n")){throw 'Existing absence witness bytecode changed beyond source line metadata'}
foreach($taskName in @('build-info.json','api-inventory.json')){$taskFile=if($taskName -eq 'api-inventory.json'){Join-Path $taskNew 'docs/api-inventory.json'}else{Join-Path $taskNew $taskName};if($taskAfter[$taskName] -ne (& $taskSha $taskFile)){throw 'Packaged metadata mismatch'}}
foreach($taskFile in Get-ChildItem -LiteralPath (Join-Path $taskParent 'src') -Recurse -File){$taskRelative=[IO.Path]::GetRelativePath($taskParent,$taskFile.FullName);if((& $taskSha $taskFile.FullName) -ne (& $taskSha (Join-Path $taskNew $taskRelative))){throw ('Unexpected Node source delta: '+$taskRelative)}}
if((& $taskSha (Join-Path $taskParent 'extension/binding-plan.json')) -ne (& $taskSha (Join-Path $taskNew 'extension/binding-plan.json'))){throw 'Binding plan changed'}
if($taskRelease.buildId -ne '222ff46bdabffa64456d55fde852bfad78f229037b7ba684b44c0d4b0660db89' -or (& $taskSha $taskRelease.archive) -ne $taskRelease.archiveSha256 -or (& $taskSha $taskRelease.extensionDestination) -ne $taskRelease.archiveSha256){throw 'Production archive changed'}
$taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
$taskHealth=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 5
if(!$taskHealth.bitwigConnected -or !$taskHealth.buildMatches -or $taskHealth.state.buildId -ne $taskRelease.buildId -or $taskHealth.state.projectName -ne 'New 1'){throw 'Production runtime differs'}
$taskSource=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'docs/SOURCE_VERIFICATION.json')|ConvertFrom-Json
if($taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskSource.sourceHash -ne $taskInfo.buildId -or $taskSource.filesPlusDependencyLock -ne 131){throw 'Source mismatch'}
$taskReceipt=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SNAPSHOT_CLIP_CONTENT_CANDIDATE_BUILD_ARCHIVE_AND_UNCHANGED_PRODUCTION_PASS';candidateBuildId=$taskInfo.buildId;predecessorBuildId=$taskRelease.buildId;archive=$taskArchive;archiveSha256=(& $taskSha $taskArchive);archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;nodeTests=418;javaTestClasses=@($taskClasses).Count;javaClasses=$taskClasses;newJavaChecks=90;nativeFixtureReceipts=6;snapshotSdkHttpModes=@('stateful','stateless');syntaxModules=123;sourceFilesPlusLock=131;identicalArchiveEntries=$taskSame;archiveDeltas=$taskChanges;existingAbsenceWitnessBytecodeUnchangedExceptLineNumbers=$true;nodeSourcesUnchanged=$true;bindingPlanUnchanged=$true;fullBuildLogSha256=(& $taskSha (Join-Path $taskNew 'logs/snapshot-clip-content-build-attempt-1.log'));fixtureSha256=(& $taskSha (Join-Path $taskNew 'docs/session-snapshot-clip-content-fixtures.json'));clipLauncherSlotJavadocSha256=(& $taskSha 'C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api/ClipLauncherSlot.html');productionBuildId=$taskRelease.buildId;productionExtensionInstanceId=$taskHealth.state.extensionInstanceId;installedArchiveUnchanged=$true;candidateInstalled=$false;candidateStarted=$false;nativeEmptyClipColorFixVerified=$false;fullGoalComplete=$false}
$taskReceipt|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $taskOutput -Encoding utf8
Write-Output ($taskReceipt|ConvertTo-Json -Depth 8 -Compress)
