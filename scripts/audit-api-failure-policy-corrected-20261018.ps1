$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskStatus=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/API_FAILURE_POLICY_CORRECTED_BUILD_STATUS_20261018.json') -Raw | ConvertFrom-Json
if($taskStatus.status -ne 'COMPLETE_PASS' -or !$taskStatus.finishedAt -or $taskStatus.exitCode -ne 0){throw 'Existing full build is not authoritatively green and terminal'}
$taskSource=Get-Content -LiteralPath (Join-Path $taskDev 'docs/SOURCE_VERIFICATION.json') -Raw | ConvertFrom-Json
if($taskSource.status -ne 'SOURCE_HASH_PASS'){throw 'Independent build source verification missing'}
$taskArchive=Join-Path $taskDev 'dist/Bitwig-API-MCP.bwextension'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
function Read-TaskZipBytes([string]$Entry){
 $taskEntry=$taskZip.GetEntry($Entry);if(!$taskEntry){throw "Archive entry missing: $Entry"}
 $taskInput=$taskEntry.Open();$taskMemory=[IO.MemoryStream]::new()
 try{$taskInput.CopyTo($taskMemory);return ,$taskMemory.ToArray()}finally{$taskInput.Dispose();$taskMemory.Dispose()}
}
function Get-TaskSha([byte[]]$Bytes){[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($Bytes)).ToLower()}
try{
 $taskInfo=[Text.Encoding]::UTF8.GetString((Read-TaskZipBytes 'build-info.json')) | ConvertFrom-Json
 if($taskInfo.buildId -ne $taskSource.sourceHash){throw 'Packaged build/source identity mismatch'}
 $taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/meter-binding-runtime.json') -Raw | ConvertFrom-Json
 $taskClassRoot=($taskRuntime.classpath -split ';' | Where-Object {$_ -match '\\classes-[^\\]+$'} | Select-Object -First 1)
 if(!$taskClassRoot){throw 'Actual full-build class directory missing'}
 $taskClasses=@(
  @{entry='de/jextcy/bitwigmcp/ApiFailurePolicy.class';markers=@('GUARD_READ_UNKNOWN','LOCAL_ORIGINS','safeCode')},
  @{entry='de/jextcy/bitwigmcp/ApiFailurePolicy$External.class';markers=@('RuntimeException')},
  @{entry='de/jextcy/bitwigmcp/ApiFailurePolicy$Failure.class';markers=@('guardUnknown')},
  @{entry='de/jextcy/bitwigmcp/CommandEvidence$Frame.class';markers=@('ApiFailurePolicy','safeCode')},
  @{entry='de/jextcy/bitwigmcp/Extension.class';markers=@('jextcy-mcp-note-owner-v1','jextcy-mcp-note-clip-v1')},
  @{entry='de/jextcy/bitwigmcp/NoteOwnerScope.class';markers=@('noteOwner')},
  @{entry='de/jextcy/bitwigmcp/NoteOwnerScope$Binding.class';markers=@('requested_mutable_name_receiver_retained')},
  @{entry='de/jextcy/bitwigmcp/NoteOwnerScope$Selection.class';markers=@('independent_named_parent','matchingParentFrames')},
  @{entry='de/jextcy/bitwigmcp/NoteBinding.class';markers=@('parentBinding','matchingClipFrames')},
  @{entry='de/jextcy/bitwigmcp/NoteBindingNavigation.class';markers=@('NoteOwnerScope')},
  @{entry='de/jextcy/bitwigmcp/NoteCursorScope.class';markers=@('NoteOwnerScope')},
  @{entry='de/jextcy/bitwigmcp/Graph.class';markers=@('meterSourceContext','noteOwnerInitAttempted')},
  @{entry='de/jextcy/bitwigmcp/ChannelMeterBinding$Scope.class';markers=@('sourceContext')},
  @{entry='de/jextcy/bitwigmcp/ChannelMeterBinding$Binding.class';markers=@('meterSourceContext')},
  @{entry='de/jextcy/bitwigmcp/TrackMonitoringState$Operation.class';markers=@('exactDefinition','monitorModeEnumComparison')},
  @{entry='de/jextcy/bitwigmcp/LauncherActivity.class';markers=@('stableGetters','callbacksNotAfterFence')},
  @{entry='de/jextcy/bitwigmcp/LauncherActivity$Operation.class';markers=@('valueFreshness')},
  @{entry='de/jextcy/bitwigmcp/LauncherDefaults$Operation.class';markers=@('freshnessFailure','stableGetters')}
 )
 $taskClassProof=@()
 foreach($taskClass in $taskClasses){
  $taskBytes=Read-TaskZipBytes $taskClass.entry;$taskText=[Text.Encoding]::UTF8.GetString($taskBytes)
  foreach($taskMarker in $taskClass.markers){if(!$taskText.Contains($taskMarker)){throw "Class marker missing: $($taskClass.entry) / $taskMarker"}}
  $taskHash=Get-TaskSha $taskBytes
  if($taskHash -ne (Get-FileHash -LiteralPath (Join-Path $taskClassRoot $taskClass.entry)).Hash.ToLower()){throw "Packaged/compiled class mismatch: $($taskClass.entry)"}
  $taskClassProof+=@{entry=$taskClass.entry;sha256=$taskHash;compiledClassIdentical=$true;markers=$taskClass.markers}
 }
 $taskService=[Text.Encoding]::UTF8.GetString((Read-TaskZipBytes 'META-INF/services/com.bitwig.extension.ExtensionDefinition')).Trim()
 if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Controller service definition mismatch'}
 $taskApi=[Text.Encoding]::UTF8.GetString((Read-TaskZipBytes 'api-inventory.json')) | ConvertFrom-Json
 if($taskApi.methods.Count -ne 1583){throw 'Unexpected documented API inventory'}
 if(@($taskZip.Entries | Where-Object {$_.FullName -like '*Test.class'}).Count){throw 'Test fixture class packaged unexpectedly'}
 $taskInstalled='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'
 $taskFallback=Join-Path $taskRoot 'builds/connection-stability-candidate-20261016-13a0428bfbd2/Bitwig-API-MCP.bwextension'
 $taskOldHash='f4263adfe10ca03fe97d7a202b2cf1c4bd26b7e30309f1fec0efd1d4ddadc9d2'
 foreach($taskOldPath in @($taskInstalled,$taskFallback)){if((Get-FileHash -LiteralPath $taskOldPath).Hash.ToLower() -ne $taskOldHash){throw 'Installed/frozen 13a archive differs from preserved baseline'}}
 $taskOutput=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='FULL_BUILD_ARCHIVE_SOURCE_IDENTITY_AND_COMPILED_CLASSES_VERIFIED';candidateBuildId=$taskInfo.buildId;archive=$taskArchive;archiveSha256=(Get-FileHash -LiteralPath $taskArchive).Hash.ToLower();archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;entries=$taskZip.Entries.Count;documentedMethodRows=$taskApi.methods.Count;controllerDefinition=$taskService;changedClasses=$taskClassProof;fullBuildExitCode=0;installed=$false;nativeVerified=$false;installed13aArchiveUnchanged=$true;installedArchiveSha256=$taskOldHash;fallbackHashVerified=$true;personalProjectWritesPerformed=$false;userDecision='KEEP_OPEN_OFFLINE_ONLY';fullGoalComplete=$false;secondBrainSynced=$false}
 $taskOutputPath=Join-Path $taskRoot 'docs/API_FAILURE_POLICY_CORRECTED_ARCHIVE_VERIFIED_20261018.json'
 if(Test-Path -LiteralPath $taskOutputPath){throw 'Exclusive archive audit already exists'}
 $taskOutput | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $taskOutputPath -Encoding utf8
 [pscustomobject]@{status=$taskOutput.status;candidateBuildId=$taskInfo.buildId;archiveSha256=$taskOutput.archiveSha256;classes=$taskClassProof.Count;nativeVerified=$false} | ConvertTo-Json -Compress
}finally{$taskZip.Dispose()}
