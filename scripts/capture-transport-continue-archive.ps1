$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskDev=Join-Path $taskRoot 'release-candidates\note-preflight-evidence-20261010'
$taskBaseline=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\TRANSPORT_CONTINUE_BASELINE_20261014.json') -Raw|ConvertFrom-Json
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-TaskArchive([string]$taskPath){
 $taskZip=[IO.Compression.ZipFile]::OpenRead($taskPath)
 try{$taskEntries=[ordered]@{};$taskBuild=$null
  foreach($taskEntry in $taskZip.Entries){if($taskEntry.FullName.EndsWith('/')){continue};$taskStream=$taskEntry.Open();$taskBuffer=[IO.MemoryStream]::new();try{$taskStream.CopyTo($taskBuffer);$taskBytes=$taskBuffer.ToArray()}finally{$taskStream.Dispose();$taskBuffer.Dispose()};$taskEntries[$taskEntry.FullName]=[ordered]@{sha256=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($taskBytes)).ToLowerInvariant();bytes=$taskBytes.Length};if($taskEntry.FullName -eq 'build-info.json'){$taskBuild=[Text.Encoding]::UTF8.GetString($taskBytes)|ConvertFrom-Json}}
  return [ordered]@{archive=$taskPath;build=$taskBuild;entries=$taskEntries}
 }finally{$taskZip.Dispose()}
}
$taskBefore=Read-TaskArchive (Join-Path $taskBaseline.destination 'dist\Bitwig-API-MCP.bwextension')
$taskAfter=Read-TaskArchive (Join-Path $taskDev 'dist\Bitwig-API-MCP.bwextension')
$taskAdded=@($taskAfter.entries.Keys|Where-Object {!$taskBefore.entries.Contains($_)})
$taskRemoved=@($taskBefore.entries.Keys|Where-Object {!$taskAfter.entries.Contains($_)})
$taskChanged=@($taskBefore.entries.Keys|Where-Object {$taskAfter.entries.Contains($_) -and $taskBefore.entries[$_].sha256 -ne $taskAfter.entries[$_].sha256})
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/transport-continue-runtime.json') -Raw|ConvertFrom-Json
$taskClasses=[IO.DirectoryInfo]::new(($taskRuntime.classpath -split ';')[1])
$taskRuntimeClasses=@(foreach($taskName in @('de/jextcy/bitwigmcp/Graph.class','de/jextcy/bitwigmcp/Extension.class','de/jextcy/bitwigmcp/CommandEvidence.class','de/jextcy/bitwigmcp/CueLaunch.class','de/jextcy/bitwigmcp/CueLaunch$Operation.class','de/jextcy/bitwigmcp/TransportRestart$Operation.class','de/jextcy/bitwigmcp/TransportContinue.class','de/jextcy/bitwigmcp/TransportContinue$Operation.class','de/jextcy/bitwigmcp/TransportContinue$Sample.class','de/jextcy/bitwigmcp/TransportContinue$Binding.class')){$taskFile=Join-Path $taskClasses.FullName $taskName;[ordered]@{path=$taskFile;entry=$taskName;sha256=(Get-FileHash -LiteralPath $taskFile -Algorithm SHA256).Hash.ToLowerInvariant()}})
[ordered]@{status='TRANSPORT_CONTINUE_ARCHIVE_AND_COMPILED_CLASSES_CAPTURED';timestamp=[DateTime]::UtcNow.ToString('o');original=$taskBefore;rebuilt=$taskAfter;added=$taskAdded;removed=$taskRemoved;changed=$taskChanged;runtimeClasses=$taskRuntimeClasses;nativeVerified=$false}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\TRANSPORT_CONTINUE_ARCHIVE_ENTRIES_20261014.json') -Encoding utf8
Write-Output ('TRANSPORT_CONTINUE_ARCHIVE_CAPTURED changed='+$taskChanged.Count+' added='+$taskAdded.Count+' removed='+$taskRemoved.Count)
