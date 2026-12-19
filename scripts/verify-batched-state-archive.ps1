[CmdletBinding()]
param([string]$ProjectRoot='C:\Users\JeXTCy-Razer\source\bitwig-api-mcp')
$ErrorActionPreference='Stop'
$taskWorking=Join-Path $ProjectRoot 'release-candidates\note-preflight-evidence-20261010'
$taskReportPath=Join-Path $ProjectRoot 'docs\BATCHED_STATE_ARCHIVE_VERIFICATION.json'
if(Test-Path -LiteralPath $taskReportPath){throw 'Preserve existing checkpoint report'}
$taskInfo=Get-Content -LiteralPath (Join-Path $taskWorking 'build-info.json') -Raw | ConvertFrom-Json
$taskArchive=Join-Path $taskWorking 'dist\Bitwig-API-MCP.bwextension'
$taskClasses=(Get-ChildItem -LiteralPath (Join-Path $taskWorking 'build') -Directory | Where-Object Name -like 'classes-*' | Sort-Object CreationTimeUtc -Descending | Select-Object -First 1).FullName
$taskTests=(Get-ChildItem -LiteralPath (Join-Path $taskWorking 'build') -Directory | Where-Object Name -like 'test-*' | Sort-Object CreationTimeUtc -Descending | Select-Object -First 1).FullName
$taskLog=Get-Content -LiteralPath (Join-Path $taskWorking 'logs\batched-state-readback-build.log') -Raw
$taskRegression=Get-Content -LiteralPath (Join-Path $taskWorking 'logs\batched-state-readback-regression.log') -Raw
if($taskRegression -notmatch 'tests 488' -or $taskRegression -notmatch 'pass 488' -or $taskRegression -notmatch 'fail 0'){throw 'Full Node regression not confirmed'}
$taskJavaNames=@([regex]::Matches($taskLog,'(?m)^([A-Za-z][A-Za-z0-9]*Test) PASS') | ForEach-Object {$_.Groups[1].Value} | Sort-Object -Unique)
$taskBuildScript=Get-Content -LiteralPath (Join-Path $taskWorking 'build.ps1') -Raw
$taskFixtureMap=[regex]::Match($taskBuildScript,'\$taskFixtureFiles=@\{([^}]+)\}').Groups[1].Value
$taskRequiredNames=@(@([regex]::Matches($taskBuildScript,'de\.jextcy\.bitwigmcp\.([A-Za-z][A-Za-z0-9]*Test)') | ForEach-Object {$_.Groups[1].Value})+@([regex]::Matches($taskFixtureMap,'([A-Za-z][A-Za-z0-9]*Test)=') | ForEach-Object {$_.Groups[1].Value}) | Sort-Object -Unique)
if($taskRequiredNames.Count -ne 38 -or @($taskRequiredNames | Where-Object {$_ -notin $taskJavaNames}).Count){throw 'Required Java classes not all confirmed; integration tests may add further PASS lines'}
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
$taskCheck=Join-Path $ProjectRoot ('checks\batched-state-archive-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskCheck -Force | Out-Null
$taskCp=@($taskTests,$taskArchive,'C:\Program Files\Bitwig Studio\bin\bitwig.jar','C:\Program Files\Bitwig Studio\bin\libs.jar','C:\Program Files\Bitwig Studio\bin') -join ';'
foreach($taskTest in @('NoteGridScopesTest','NoteCellsTest','NotePreflightEvidenceTest','NoteGainTransitionTest')){
 $taskOutput=Join-Path $taskCheck ($taskTest+'.log')
 & 'C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin\java.exe' -classpath $taskCp ('de.jextcy.bitwigmcp.'+$taskTest) *> $taskOutput
 if($LASTEXITCODE){throw ('Packaged production regression failed: '+$taskTest)}
}
$taskPrevious=Join-Path $taskWorking 'logs\checkpoints\389c506beca953b38e608bcbb88688d56e90dc9dd73adbddd22ee2a4e3e3a3bb\Bitwig-API-MCP.bwextension'
$taskOldCp=@($taskTests,$taskPrevious,'C:\Program Files\Bitwig Studio\bin\bitwig.jar','C:\Program Files\Bitwig Studio\bin\libs.jar','C:\Program Files\Bitwig Studio\bin') -join ';'
$taskBaselineLog=Join-Path $taskCheck 'previous-grid-binding-reproduction.log'
& 'C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin\java.exe' -classpath $taskOldCp de.jextcy.bitwigmcp.NoteGridScopesTest *> $taskBaselineLog
if($LASTEXITCODE -eq 0 -or (Get-Content -LiteralPath $taskBaselineLog -Raw) -notmatch 'Rebound receiver leaked old confirmed cells'){throw 'Previous receiver-binding flaw not reproduced'}
$taskSha=(Get-FileHash -LiteralPath $taskArchive -Algorithm SHA256).Hash.ToLowerInvariant()
$taskCheckpointDir=Join-Path $taskWorking ('logs\checkpoints\'+$taskInfo.buildId)
New-Item -ItemType Directory -Path $taskCheckpointDir -Force | Out-Null
$taskCheckpoint=Join-Path $taskCheckpointDir 'Bitwig-API-MCP.bwextension'
if(Test-Path -LiteralPath $taskCheckpoint){if((Get-FileHash -LiteralPath $taskCheckpoint -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskSha){throw 'Immutable checkpoint collision'}}else{Copy-Item -LiteralPath $taskArchive -Destination $taskCheckpoint}
$taskInstalled=Get-FileHash -LiteralPath 'C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension' -Algorithm SHA256
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='BATCHED_STATE_PACKAGED_REGRESSION_PASS';buildId=$taskInfo.buildId;archive=$taskArchive;archiveSha256=$taskSha;archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;immutableCheckpoint=$taskCheckpoint;compiledClassesCompared=$taskCompared;resourcesCompared=4;javaClassesPassed=$taskRequiredNames.Count;additionalIntegrationJavaClasses=$taskJavaNames.Count-$taskRequiredNames.Count;nodeTestsPassed=488;initialFullTestFailure='Historical description hash rejected four intentional description changes; explicit unchanged schemas and metadata checks added, baseline hash retained';checkDirectory=$taskCheck;previousGridReceiverFlawReproduced=$true;installedArchiveSha256=$taskInstalled.Hash.ToLowerInvariant();installedFallbackUnchanged=($taskInstalled.Hash.ToLowerInvariant() -eq 'cecf3aeddc8075d49080f02326a1d329e76769469f17bf6c2e6bb12d7f1c87a1');candidateInstalled=$false;nativeVerified=$false;fullGoalComplete=$false}
$taskReport | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $taskReportPath -Encoding utf8
$taskReport | ConvertTo-Json -Depth 12
