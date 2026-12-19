param([Parameter(Mandatory=$true)][string]$Original,[Parameter(Mandatory=$true)][string]$Rebuilt,[Parameter(Mandatory=$true)][string]$Output)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-RebuildArchive($ArchivePath){
 $taskZip=[IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $ArchivePath).Path)
 try {
  $taskEntries=[ordered]@{}
  foreach($taskEntry in ($taskZip.Entries | Where-Object {$_.Name} | Sort-Object FullName)){
   $taskStream=$taskEntry.Open();$taskSha=[Security.Cryptography.SHA256]::Create()
   try {$taskDigest=[Convert]::ToHexString($taskSha.ComputeHash($taskStream)).ToLowerInvariant()} finally {$taskStream.Dispose();$taskSha.Dispose()}
   $taskEntries[$taskEntry.FullName]=[ordered]@{sha256=$taskDigest;bytes=$taskEntry.Length}
  }
  $taskBuildReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open())
  try {$taskBuild=$taskBuildReader.ReadToEnd()|ConvertFrom-Json} finally {$taskBuildReader.Dispose()}
  return [ordered]@{archive=$ArchivePath;entries=$taskEntries;build=$taskBuild}
 } finally {$taskZip.Dispose()}
}
$taskOriginal=Read-RebuildArchive $Original
$taskRebuilt=Read-RebuildArchive $Rebuilt
$taskAdded=@($taskRebuilt.entries.Keys | Where-Object {!$taskOriginal.entries.Contains($_)})
$taskRemoved=@($taskOriginal.entries.Keys | Where-Object {!$taskRebuilt.entries.Contains($_)})
$taskChanged=@($taskOriginal.entries.Keys | Where-Object {$taskRebuilt.entries.Contains($_) -and $taskOriginal.entries[$_].sha256 -ne $taskRebuilt.entries[$_].sha256})
$taskReport=[ordered]@{status='ARCHIVE_ENTRY_COMPARISON_COMPLETED';timestamp=[DateTime]::UtcNow.ToString('o');original=$taskOriginal;rebuilt=$taskRebuilt;added=$taskAdded;removed=$taskRemoved;changed=$taskChanged;equalEntryNames=$taskAdded.Count -eq 0 -and $taskRemoved.Count -eq 0;nativeBitwigVerified=$false;installed=$false}
$taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $Output -Encoding utf8
[ordered]@{status=$taskReport.status;originalEntries=$taskOriginal.entries.Count;rebuiltEntries=$taskRebuilt.entries.Count;added=$taskAdded;removed=$taskRemoved;changed=$taskChanged;originalBuildId=$taskOriginal.build.buildId;rebuiltBuildId=$taskRebuilt.build.buildId}|ConvertTo-Json -Depth 4 -Compress
