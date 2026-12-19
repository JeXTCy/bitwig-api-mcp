[CmdletBinding()]
param([string]$ProjectRoot='C:\Users\JeXTCy-Razer\source\bitwig-api-mcp')
$ErrorActionPreference='Stop'
$taskWorking=Join-Path $ProjectRoot 'release-candidates\note-preflight-evidence-20261010'
$taskReportPath=Join-Path $ProjectRoot 'docs\BATCHED_ARRANGER_NOTES_ARCHIVE_VERIFICATION.json'
if(Test-Path -LiteralPath $taskReportPath){throw 'Preserve existing checkpoint report'}
$taskInfo=Get-Content -LiteralPath (Join-Path $taskWorking 'build-info.json') -Raw | ConvertFrom-Json
$taskArchive=Join-Path $taskWorking 'dist\Bitwig-API-MCP.bwextension'
$taskClasses=(Get-ChildItem -LiteralPath (Join-Path $taskWorking 'build') -Directory | Where-Object Name -like 'classes-*' | Sort-Object CreationTimeUtc -Descending | Select-Object -First 1).FullName
$taskTests=(Get-ChildItem -LiteralPath (Join-Path $taskWorking 'build') -Directory | Where-Object Name -like 'test-*' | Sort-Object CreationTimeUtc -Descending | Select-Object -First 1).FullName
$taskLog=Get-Content -LiteralPath (Join-Path $taskWorking 'logs\batched-arranger-notes-build-verified.log') -Raw
$taskRegression=Get-Content -LiteralPath (Join-Path $taskWorking 'logs\batched-arranger-notes-build-verified.log') -Raw
if($taskRegression -notmatch 'tests 558' -or $taskRegression -notmatch 'pass 558' -or $taskRegression -notmatch 'fail 0'){throw 'Full Node regression not confirmed'}
$taskJavaNames=@([regex]::Matches($taskLog,'(?m)^([A-Za-z][A-Za-z0-9]*Test) PASS') | ForEach-Object {$_.Groups[1].Value} | Sort-Object -Unique)
$taskBuildScript=Get-Content -LiteralPath (Join-Path $taskWorking 'build.ps1') -Raw
$taskFixtureMap=[regex]::Match($taskBuildScript,'\$taskFixtureFiles=@\{([^}]+)\}').Groups[1].Value
$taskRequiredNames=@(@([regex]::Matches($taskBuildScript,'de\.jextcy\.bitwigmcp\.([A-Za-z][A-Za-z0-9]*Test)') | ForEach-Object {$_.Groups[1].Value})+@([regex]::Matches($taskFixtureMap,'([A-Za-z][A-Za-z0-9]*Test)=') | ForEach-Object {$_.Groups[1].Value}) | Sort-Object -Unique)
if($taskRequiredNames.Count -ne 39 -or @($taskRequiredNames | Where-Object {$_ -notin $taskJavaNames}).Count){throw 'Required Java classes not all confirmed; integration tests may add further PASS lines'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip=[System.IO.Compression.ZipFile]::OpenRead($taskArchive)
$taskCompared=0
try{
 foreach($taskEntry in @($taskZip.Entries | Where-Object FullName -like '*.class')){
  $taskCompiled=Join-Path $taskClasses $taskEntry.FullName.Replace('/',[IO.Path]::DirectorySeparatorChar)
  if(!(Test-Path -LiteralPath $taskCompiled)){throw ('Compiled class missing: '+$taskEntry.FullName)}
  $taskStream=$taskEntry.Open();$taskHasher=[Security.Cryptography.SHA256]::Create()
  try{$taskEntryHash=[Convert]::ToHexString($taskHasher.ComputeHash($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose();$taskHasher.Dispose()}
  if((Get-FileHash -LiteralPath $taskCompiled -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskEntryHash){throw ('Packaged class mismatch: '+$taskEntry.FullName)}
  $taskCompared++
 }
 $taskSourceClasses=@(Get-ChildItem -LiteralPath $taskClasses -Recurse -File -Filter '*.class')
 if($taskCompared -ne $taskSourceClasses.Count){throw 'Archive omits compiled classes'}
 foreach($taskResource in @('build-info.json','api-inventory.json','binding-plan.json','GSON_LICENSE.txt')){
  $taskEntry=$taskZip.GetEntry($taskResource);if(!$taskEntry){throw ('Resource missing: '+$taskResource)}
  $taskStream=$taskEntry.Open();$taskHasher=[Security.Cryptography.SHA256]::Create()
  try{$taskEntryHash=[Convert]::ToHexString($taskHasher.ComputeHash($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose();$taskHasher.Dispose()}
  if((Get-FileHash -LiteralPath (Join-Path $taskClasses $taskResource) -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskEntryHash){throw ('Resource mismatch: '+$taskResource)}
 }
}finally{$taskZip.Dispose()}
$taskCheck=Join-Path $ProjectRoot ('checks\batched-arranger-notes-archive-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskCheck -Force | Out-Null
$taskCp=@($taskTests,$taskArchive,'C:\Program Files\Bitwig Studio\bin\bitwig.jar','C:\Program Files\Bitwig Studio\bin\libs.jar','C:\Program Files\Bitwig Studio\bin') -join ';'
foreach($taskTest in @('NoteGridScopesTest','NoteCellsTest','NotePreflightEvidenceTest','NoteGainTransitionTest','MidiBindingsTest','GraphTest','TransactionGuardsTest','ScopedEventsTest','CommandEvidenceTest','NativeEventEnvelopeTest')){
 $taskOutput=Join-Path $taskCheck ($taskTest+'.log')
 & 'C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin\java.exe' -classpath $taskCp ('de.jextcy.bitwigmcp.'+$taskTest) *> $taskOutput
 if($LASTEXITCODE){throw ('Packaged production regression failed: '+$taskTest)}
}
$taskSha=(Get-FileHash -LiteralPath $taskArchive -Algorithm SHA256).Hash.ToLowerInvariant()
$taskCheckpointDir=Join-Path $taskWorking ('logs\checkpoints\'+$taskInfo.buildId)
New-Item -ItemType Directory -Path $taskCheckpointDir -Force | Out-Null
$taskCheckpoint=Join-Path $taskCheckpointDir 'Bitwig-API-MCP.bwextension'
if(Test-Path -LiteralPath $taskCheckpoint){if((Get-FileHash -LiteralPath $taskCheckpoint -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskSha){throw 'Immutable checkpoint collision'}}else{Copy-Item -LiteralPath $taskArchive -Destination $taskCheckpoint}
$taskInstalled=Get-FileHash -LiteralPath 'C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension' -Algorithm SHA256
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='BATCHED_ARRANGER_NOTES_PACKAGED_REGRESSION_PASS';buildId=$taskInfo.buildId;archive=$taskArchive;archiveSha256=$taskSha;archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;immutableCheckpoint=$taskCheckpoint;compiledClassesCompared=$taskCompared;resourcesCompared=4;javaClassesPassed=$taskRequiredNames.Count;additionalIntegrationJavaClasses=$taskJavaNames.Count-$taskRequiredNames.Count;nodeTestsPassed=558;initialFullBuildPassed=$false;targetedInitialFailures='Initial arranger build: Java test duplicate variable names; renamed arrangerFailed/arrangerChanged. HTTP fixture now uses supported session mounts and actual ephemeral HTTP server instead of unsupported startServer options. Next native test failed because fixture Graph.register intentionally preserves existing object; explicit test root replacement/revision now models actual switch. Targeted Java and7 Node passed. Next full Node557/558: predecessor schema test needed exact intentional arranger read-enum allowance while preserving all other fields; targeted contract regression then final full build required.';failedFullBuildLog='logs/batched-arranger-notes-build.log';failedNativeFixtureLog='logs/batched-arranger-notes-build-regression.log';failedSchemaBaselineLog='logs/batched-arranger-notes-build-final.log';arrangerReadOnly=$true;arrangerStableClipIdentityVerified=$false;predecessorFailedFullBuildLog='logs/batched-browser-events-build.log';transactionTargetedTestsPassed=47;auditPreviewDebugTargetedTestsPassed=58;auditPreviewHttpTargetedTestsPassed=26;auditTraceTargetedTestsPassed=9;cacheRegressionTestsPassed=18;eventScopeTargetedTestsPassed=39;browserNavigationTargetedTestsPassed=41;trackContentTargetedTestsPassed=24;exampleContractRegressionTestsPassed=14;trackMoveHttpTestsPassed=2;failedTargetedLog='logs/batched-events-targeted.log';trackScopeTargetedTestsPassed=41;trackWritesRegressionTestsPassed=19 ;checkDirectory=$taskCheck;midiDeclaredInputPorts=1;midiDeclaredOutputPorts=1;physicalMidiDeliveryVerified=$false;navigationTargetedTestsPassed=28;installedArchiveSha256=$taskInstalled.Hash.ToLowerInvariant();installedFallbackUnchanged=($taskInstalled.Hash.ToLowerInvariant() -eq 'cecf3aeddc8075d49080f02326a1d329e76769469f17bf6c2e6bb12d7f1c87a1');candidateInstalled=$false;nativeVerified=$false;fullGoalComplete=$false}
$taskReport | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $taskReportPath -Encoding utf8
$taskReport | ConvertTo-Json -Depth 12



