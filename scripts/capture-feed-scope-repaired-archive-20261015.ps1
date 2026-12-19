$ErrorActionPreference='Stop'
$scopeRoot=Split-Path $PSScriptRoot -Parent
$scopeDev=Join-Path $scopeRoot 'release-candidates/note-preflight-evidence-20261010'
$scopeBackup=Get-Content -LiteralPath (Join-Path $scopeRoot 'docs/FEED_SCOPE_FIX_BASELINE_20261015.json') -Raw|ConvertFrom-Json
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-FeedScopeArchive([string]$scopePath){
 $scopeZip=[IO.Compression.ZipFile]::OpenRead($scopePath)
 try{$scopeEntries=[ordered]@{};$scopeBuildInfo=$null
  foreach($scopeEntry in $scopeZip.Entries){if($scopeEntry.FullName.EndsWith('/')){continue};$scopeStream=$scopeEntry.Open();$scopeMemory=[IO.MemoryStream]::new();try{$scopeStream.CopyTo($scopeMemory);$scopeBytes=$scopeMemory.ToArray()}finally{$scopeStream.Dispose();$scopeMemory.Dispose()};$scopeEntries[$scopeEntry.FullName]=@{sha256=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($scopeBytes)).ToLowerInvariant();bytes=$scopeBytes.Length};if($scopeEntry.FullName -eq 'build-info.json'){$scopeBuildInfo=[Text.Encoding]::UTF8.GetString($scopeBytes)|ConvertFrom-Json}}
  return @{path=$scopePath;sha256=(Get-FileHash -LiteralPath $scopePath -Algorithm SHA256).Hash.ToLowerInvariant();build=$scopeBuildInfo;entries=$scopeEntries}
 }finally{$scopeZip.Dispose()}
}
$scopeOld=Read-FeedScopeArchive (Join-Path $scopeBackup.destination 'dist/Bitwig-API-MCP.bwextension')
$scopeNew=Read-FeedScopeArchive (Join-Path $scopeDev 'dist/Bitwig-API-MCP.bwextension')
$scopeAdded=@($scopeNew.entries.Keys|Where-Object {!$scopeOld.entries.Contains($_)})
$scopeRemoved=@($scopeOld.entries.Keys|Where-Object {!$scopeNew.entries.Contains($_)})
$scopeChanged=@($scopeOld.entries.Keys|Where-Object {$scopeNew.entries.Contains($_) -and $scopeOld.entries[$_].sha256 -ne $scopeNew.entries[$_].sha256})
if(@($scopeChanged|Where-Object {$_.EndsWith('.class')}).Count -or @($scopeAdded+$scopeRemoved|Where-Object {$_.EndsWith('.class')}).Count){throw 'Node-only Welle hat unerwartete Java-Klassenänderung'}
$scopeReport=@{timestamp=[DateTime]::UtcNow.ToString('o');status='FEED_SCOPE_CANDIDATE_ARCHIVE_CAPTURED_SEPARATE_FROM_BUILD_TERMINAL';original=$scopeOld;rebuilt=$scopeNew;added=$scopeAdded;removed=$scopeRemoved;changed=$scopeChanged;javaClassesByteIdentical=$true;nativeFixVerified=$false;fullGoalComplete=$false}
$scopeOut=Join-Path $scopeRoot 'docs/FEED_SCOPE_FIX_REPAIRED_ARCHIVE_ENTRIES_20261015.json'
if(Test-Path -LiteralPath $scopeOut){throw 'Immutable Archivbeleg existiert bereits'}
$scopeReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $scopeOut -Encoding utf8
Write-Output ('FEED_SCOPE_ARCHIVE_CAPTURED changed='+$scopeChanged.Count+' added='+$scopeAdded.Count+' removed='+$scopeRemoved.Count+' allJavaClassesByteIdentical=true')
