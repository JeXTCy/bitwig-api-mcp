$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDirectory=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskBuild=Get-Content -LiteralPath (Join-Path $taskDirectory 'build-info.json') -Raw | ConvertFrom-Json
$taskOld=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/CURRENT_RELEASE.json') -Raw | ConvertFrom-Json
if($taskOld.buildId -ne '1a4d49689c8d82fc9799c38a14d5a366eb01ea6599e9eaab343ece6ec10bcaa9'){throw 'Predecessor changed'}
$taskArchive=Join-Path $taskDirectory 'dist/Bitwig-API-MCP.bwextension'
$taskCheck=Join-Path $taskRoot ('checks/batched-foundations-archive-'+[guid]::NewGuid())
New-Item -ItemType Directory -Path $taskCheck | Out-Null
$taskJdk='C:/Users/JeXTCy-Razer/.jdks/dragonwell-ex-21.0.10/bin'
$taskApi='C:/Program Files/Bitwig Studio/bin/bitwig.jar;C:/Program Files/Bitwig Studio/bin/libs.jar;C:/Program Files/Bitwig Studio/bin'
$taskSources=@(Get-ChildItem -LiteralPath (Join-Path $taskDirectory 'extension/src/test') -Recurse -File -Filter '*.java' | ForEach-Object FullName)
& (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath ($taskArchive+';'+$taskApi) -d $taskCheck $taskSources
if($LASTEXITCODE){throw 'Packaged test compilation failed'}
$taskFixture=Join-Path $taskCheck 'packaged-note-receipts.json'
$taskOutput=& (Join-Path $taskJdk 'java.exe') -classpath ($taskCheck+';'+$taskArchive+';'+$taskApi) de.jextcy.bitwigmcp.NotePreflightEvidenceTest $taskFixture
if($LASTEXITCODE -or [string]$taskOutput -notmatch 'PASS checks=289 receipts=49'){throw 'Packaged dispatcher failed'}
# Archive precedes compiled tests: production classes must come from old JAR.
$taskBaseline=Join-Path $taskCheck 'predecessor-stale-receipt.json'
& (Join-Path $taskJdk 'java.exe') -classpath ($taskOld.archive+';'+$taskCheck+';'+$taskApi) de.jextcy.bitwigmcp.NotePreflightEvidenceTest --baseline $taskBaseline
if($LASTEXITCODE){throw 'Predecessor reproduction failed'}
$taskBefore=Get-Content -LiteralPath $taskBaseline -Raw | ConvertFrom-Json
if($taskBefore.PSObject.Properties.Name -contains 'executed' -or $taskBefore.error.code -ne 'STALE_TARGET'){throw 'Original missing-execution-metadata failure not reproduced'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Get-TaskHash($p){(Get-FileHash -LiteralPath $p).Hash.ToLowerInvariant()}
function Get-TaskEntryHash($e){$taskStream=$e.Open();try{[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose()}}
$taskBuildHash=Get-TaskHash (Join-Path $taskDirectory 'build-info.json')
$taskClasses=@(Get-ChildItem -LiteralPath (Join-Path $taskDirectory 'build') -Directory -Filter 'classes-*' | Where-Object {(Test-Path -LiteralPath (Join-Path $_.FullName 'build-info.json')) -and (Get-TaskHash (Join-Path $_.FullName 'build-info.json')) -eq $taskBuildHash})
if($taskClasses.Count -ne 1){throw 'Compiled output not unique'}
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive);$taskOldZip=[IO.Compression.ZipFile]::OpenRead($taskOld.archive)
try{
 $taskCount=0;$taskDeltas=@();$taskNames=@($taskZip.Entries.FullName);$taskOldNames=@($taskOldZip.Entries.FullName)
 if(@(Compare-Object ($taskNames|Sort-Object) ($taskOldNames|Sort-Object)).Count){throw 'Archive entries added/removed'}
 foreach($taskEntry in $taskZip.Entries){
  if($taskEntry.FullName.EndsWith('.class')){
   if($taskEntry.FullName -match '^com/bitwig/|Test[^/]*\.class$'){throw 'Foreign/test class packaged'}
   if((Get-TaskEntryHash $taskEntry) -ne (Get-TaskHash (Join-Path $taskClasses[0].FullName $taskEntry.FullName))){throw 'Class byte mismatch'};$taskCount++
  }
  if($taskEntry.Length -and (Get-TaskEntryHash $taskEntry) -ne (Get-TaskEntryHash $taskOldZip.GetEntry($taskEntry.FullName))){$taskDeltas+=$taskEntry.FullName}
 }
 $taskAllowed=@('api-inventory.json','build-info.json','de/jextcy/bitwigmcp/CommandEvidence.class','de/jextcy/bitwigmcp/CommandEvidence$Frame.class','de/jextcy/bitwigmcp/Extension.class','de/jextcy/bitwigmcp/NoteCursorScope.class','de/jextcy/bitwigmcp/Notes.class','de/jextcy/bitwigmcp/Notes$EditSequence.class','de/jextcy/bitwigmcp/Notes$Readback.class')
 foreach($taskDelta in $taskDeltas){if($taskDelta -notin $taskAllowed){throw ('Unexpected archive delta '+$taskDelta)}}
 foreach($taskName in @('api-inventory.json','build-info.json','binding-plan.json','GSON_LICENSE.txt')){
  $taskPath=switch($taskName){'api-inventory.json'{Join-Path $taskDirectory 'docs/api-inventory.json'};'build-info.json'{Join-Path $taskDirectory 'build-info.json'};'binding-plan.json'{Join-Path $taskDirectory 'extension/binding-plan.json'};'GSON_LICENSE.txt'{Join-Path $taskDirectory 'docs/GSON_LICENSE.txt'}}
  if((Get-TaskEntryHash $taskZip.GetEntry($taskName)) -ne (Get-TaskHash $taskPath)){throw 'Resource mismatch'}
 }
}finally{$taskZip.Dispose();$taskOldZip.Dispose()}
if((Get-TaskHash $taskOld.extensionDestination) -ne $taskOld.archiveSha256){throw 'Installed predecessor changed'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='BATCHED_FOUNDATIONS_PACKAGED_DISPATCH_PARITY_PASS';buildId=$taskBuild.buildId;archive=$taskArchive;archiveSha256=(Get-TaskHash $taskArchive);archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;compiledClassesCompared=$taskCount;resourcesCompared=4;archiveDeltas=$taskDeltas;testSourcesCompiled=$taskSources.Count;packagedDispatcherChecks=289;packagedDispatcherReceipts=49;fixturePath=$taskFixture;fixtureSha256=(Get-TaskHash $taskFixture);predecessorReproduction=$taskBaseline;predecessorReproductionSha256=(Get-TaskHash $taskBaseline);predecessorMissingExecutionMetadataReproduced=$true;installedPredecessorUnchanged=$true;candidateInstalled=$false;nativeVerified=$false;fullGoalComplete=$false}
$taskReport | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $taskRoot 'docs/BATCHED_FOUNDATIONS_ARCHIVE_VERIFICATION.json') -Encoding utf8
$taskReport | ConvertTo-Json -Depth 5 -Compress
