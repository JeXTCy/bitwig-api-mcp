$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskStatus=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/BINDING_CLUSTER_FULL_BUILD_STATUS_20261018.json') -Raw | ConvertFrom-Json
$taskProof=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/BINDING_CLUSTER_PREBUILD_VERIFIED_20261018.json') -Raw | ConvertFrom-Json
if(!$taskStatus.finishedAt){throw 'Original full build not authoritatively terminal'}
$taskComposite=$null
if($taskStatus.exitCode -ne 0){
 $taskCompositePath=Join-Path $taskRoot 'docs/BINDING_CLUSTER_POST_FIX_VALIDATION_FINAL_STATUS_20261018.json'
 if(!(Test-Path -LiteralPath $taskCompositePath)){throw 'Original build failed; no independently completed follow-up validation'}
 $taskComposite=Get-Content -LiteralPath $taskCompositePath -Raw | ConvertFrom-Json
 if(!$taskComposite.finishedAt -or $taskComposite.exitCode -ne 0 -or $taskComposite.targetedTestExitCode -ne 0 -or $taskComposite.fullNodeExitCode -ne 0 -or $taskComposite.sourceVerifyExitCode -ne 0 -or $taskComposite.newFullJavaBuildRun){throw 'Composite follow-up checks are not complete/verified'}
}
$taskArchive=Join-Path $taskDev 'dist/Bitwig-API-MCP.bwextension'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
function Read-TaskZipBytes([string]$Entry){
 $taskEntry=$taskZip.GetEntry($Entry)
 if(!$taskEntry){throw "Archive entry missing: $Entry"}
 $taskInput=$taskEntry.Open();$taskMemory=[IO.MemoryStream]::new()
 try{$taskInput.CopyTo($taskMemory);return ,$taskMemory.ToArray()}finally{$taskInput.Dispose();$taskMemory.Dispose()}
}
function Get-TaskSha([byte[]]$Bytes){[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($Bytes)).ToLower()}
try {
 $taskInfo=[Text.Encoding]::UTF8.GetString((Read-TaskZipBytes 'build-info.json')) | ConvertFrom-Json
 if($taskInfo.buildId -ne $taskProof.expectedBuildId){throw 'Archive build identity mismatch'}
 $taskService=[Text.Encoding]::UTF8.GetString((Read-TaskZipBytes 'META-INF/services/com.bitwig.extension.ExtensionDefinition')).Trim()
 if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Archive controller definition mismatch'}
 $taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/meter-binding-runtime.json') -Raw | ConvertFrom-Json
 $taskClassRoot=($taskRuntime.classpath -split ';' | Where-Object {$_ -match '\\classes-[^\\]+$'} | Select-Object -First 1)
 if(!$taskClassRoot){throw 'Actual compiled main class directory missing'}
 $taskClasses=@(
  @{entry='de/jextcy/bitwigmcp/Graph.class';markers=@('meterSourceContext')},
  @{entry='de/jextcy/bitwigmcp/ChannelMeterBinding$Scope.class';markers=@('sourceContext')},
  @{entry='de/jextcy/bitwigmcp/ChannelMeterBinding$Binding.class';markers=@('meterSourceContext')},
  @{entry='de/jextcy/bitwigmcp/TrackMonitoringState$Operation.class';markers=@('exactDefinition','monitorModeEnumComparison')},
  @{entry='de/jextcy/bitwigmcp/LauncherActivity.class';markers=@('stableGetters','callbacksNotAfterFence')},
  @{entry='de/jextcy/bitwigmcp/LauncherActivity$Operation.class';markers=@('valueFreshness')},
  @{entry='de/jextcy/bitwigmcp/LauncherDefaults$Operation.class';markers=@('freshnessFailure','stableGetters')}
 )
 $taskClassProof=@()
 foreach($taskClass in $taskClasses){
  $taskBytes=Read-TaskZipBytes $taskClass.entry
  $taskText=[Text.Encoding]::UTF8.GetString($taskBytes)
  foreach($taskMarker in $taskClass.markers){if(!$taskText.Contains($taskMarker)){throw "Changed class marker missing: $($taskClass.entry) / $taskMarker"}}
  $taskClassFile=Join-Path $taskClassRoot $taskClass.entry
  $taskHash=Get-TaskSha $taskBytes
  if($taskHash -ne (Get-FileHash -LiteralPath $taskClassFile).Hash.ToLower()){throw "Packaged class differs from compiled class: $($taskClass.entry)"}
  $taskClassProof+=@{entry=$taskClass.entry;sha256=$taskHash;compiledClassIdentical=$true;markers=$taskClass.markers}
 }
 $taskApi=[Text.Encoding]::UTF8.GetString((Read-TaskZipBytes 'api-inventory.json')) | ConvertFrom-Json
 if($taskApi.methods.Count -ne 1583){throw 'Packaged documented API inventory changed unexpectedly'}
 if(@($taskZip.Entries | Where-Object {$_.FullName -like '*Test.class'}).Count -ne 0){throw 'Test fixture class unexpectedly packaged'}
 $taskInstalled='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'
 $taskInstalledHash=(Get-FileHash -LiteralPath $taskInstalled).Hash.ToLower()
 if($taskInstalledHash -ne $taskProof.installedArchiveSha256){throw 'Installed archive changed during offline build'}
 $taskFallback=Join-Path $taskRoot 'builds/connection-stability-candidate-20261016-13a0428bfbd2/Bitwig-API-MCP.bwextension'
 if((Get-FileHash -LiteralPath $taskFallback).Hash.ToLower() -ne $taskInstalledHash){throw 'Frozen fallback mismatch'}
 $taskOutput=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='BUILT_ARCHIVE_IDENTITY_AND_CHANGED_COMPILED_CLASSES_VERIFIED';candidateBuildId=$taskInfo.buildId;archive=$taskArchive;archiveSha256=(Get-FileHash -LiteralPath $taskArchive).Hash.ToLower();archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;entries=$taskZip.Entries.Count;documentedMethodRows=$taskApi.methods.Count;controllerDefinition=$taskService;changedClasses=$taskClassProof;originalFullBuildExitCode=$taskStatus.exitCode;compositeFollowupUsed=($null -ne $taskComposite);sourceCompatibilityOnly=$true;nativeVerified=$false;installed=$false;installedArchiveUnchanged=$true;installedArchiveSha256=$taskInstalledHash;fallbackHashVerified=$true;fullGoalComplete=$false;secondBrainSynced=$false}
 $taskReport=Join-Path $taskRoot 'docs/BINDING_CLUSTER_ARCHIVE_VERIFIED_20261018.json'
 if(Test-Path -LiteralPath $taskReport){throw 'Exclusive artifact audit already exists'}
 $taskOutput | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath $taskReport -Encoding utf8
 [pscustomobject]@{status=$taskOutput.status;buildId=$taskInfo.buildId;archiveSha256=$taskOutput.archiveSha256;classes=$taskClassProof.Count;nativeVerified=$false} | ConvertTo-Json -Compress
} finally {$taskZip.Dispose()}
