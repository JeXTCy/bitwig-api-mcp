$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$g5Root=Split-Path $PSScriptRoot -Parent
$g5Dev=Join-Path $g5Root 'release-candidates/note-preflight-evidence-20261010'
$g5Terminal=Get-Content -LiteralPath (Join-Path $g5Root 'docs/G5_SEND_GUARD_FULL_BUILD_WRAPPER_TERMINAL_20261015.json') -Raw | ConvertFrom-Json
if($g5Terminal.exitCode -ne 0){throw 'Nur einen vollständig erfolgreichen Build als Archivkandidaten prüfen'}
$g5Pre=Get-Content -LiteralPath (Join-Path $g5Root 'docs/G5_SEND_GUARD_FULL_BUILD_PRESTART_20261015.json') -Raw | ConvertFrom-Json
$g5Info=Get-Content -LiteralPath (Join-Path $g5Dev 'build-info.json') -Raw | ConvertFrom-Json
if($g5Info.buildId -ne $g5Pre.expectedCandidateSourceDigest){throw 'Unerwarteter Kandidaten-Quellhash'}
function Get-ArchiveEvidence([string]$g5ArchivePath){
 $g5Zip=[IO.Compression.ZipFile]::OpenRead($g5ArchivePath)
 try{
  $g5Entries=@{}
  $g5Metadata=$null
  $g5ApiInventory=$null
  $g5GuardPresent=$false
  foreach($g5Entry in $g5Zip.Entries){
   if($g5Entry.FullName.EndsWith('/')){continue}
   if($g5Entries.ContainsKey($g5Entry.FullName)){throw 'Doppelter Archiveintrag'}
   $g5Stream=$g5Entry.Open()
   $g5Memory=[IO.MemoryStream]::new()
   try{$g5Stream.CopyTo($g5Memory);$g5EntryBytes=$g5Memory.ToArray()}finally{$g5Stream.Dispose();$g5Memory.Dispose()}
   $g5Entries[$g5Entry.FullName]=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($g5EntryBytes)).ToLowerInvariant()
   if($g5Entry.FullName -eq 'build-info.json'){$g5Metadata=[Text.Encoding]::UTF8.GetString($g5EntryBytes)|ConvertFrom-Json}
   if($g5Entry.FullName -eq 'api-inventory.json'){$g5ApiInventory=[Text.Encoding]::UTF8.GetString($g5EntryBytes)|ConvertFrom-Json -Depth 100}
   if($g5Entry.FullName -eq 'de/jextcy/bitwigmcp/SendValueState$Operation.class'){$g5GuardPresent=[Text.Encoding]::Latin1.GetString($g5EntryBytes).Contains('SEND_DISABLED_REQUIRES_EXPLICIT_ENABLE')}
  }
  return @{path=$g5ArchivePath;sha256=(Get-FileHash -LiteralPath $g5ArchivePath -Algorithm SHA256).Hash.ToLowerInvariant();entries=$g5Entries;metadata=$g5Metadata;apiInventory=$g5ApiInventory;sendDisabledGuardConstantPresent=$g5GuardPresent}
 }finally{$g5Zip.Dispose()}
}
$g5Old=Get-ArchiveEvidence (Join-Path $g5Root $g5Pre.previousArchiveBackup)
if($g5Old.sha256 -ne $g5Pre.previousArchiveSha256){throw 'Archivbackup änderte sich'}
$g5Candidate=Get-ArchiveEvidence (Join-Path $g5Dev 'dist/Bitwig-API-MCP.bwextension')
if($g5Candidate.metadata.buildId -ne $g5Info.buildId){throw 'Archiv-Metadaten stimmen nicht'}
if(!$g5Candidate.sendDisabledGuardConstantPresent){throw 'Send-Guard fehlt im kompilierten Archiv'}
$g5Changed=@()
foreach($g5Name in ($g5Old.entries.Keys|Sort-Object)){
 if(!$g5Candidate.entries.ContainsKey($g5Name)){throw ('Fehlender Archiveintrag: '+$g5Name)}
 if($g5Old.entries[$g5Name] -ne $g5Candidate.entries[$g5Name]){$g5Changed+=@{entry=$g5Name;beforeSha256=$g5Old.entries[$g5Name];afterSha256=$g5Candidate.entries[$g5Name]}}
}
if($g5Old.entries.Count -ne $g5Candidate.entries.Count){throw 'Unerwartete zusätzliche Archiveinträge'}
$g5Allowed=@('api-inventory.json','build-info.json','de/jextcy/bitwigmcp/SendValueState$Operation.class')
if($g5Changed.Count -ne 3 -or @($g5Changed|Where-Object{$_.entry -notin $g5Allowed}).Count){throw 'Unerwartete Archivdifferenzen; vor Freigabe untersuchen'}
$g5NormalizedInventory=$g5Candidate.apiInventory.PSObject.Copy()
$g5NormalizedInventory.generatedAt=$g5Old.apiInventory.generatedAt
if(($g5NormalizedInventory|ConvertTo-Json -Depth 100 -Compress) -ne ($g5Old.apiInventory|ConvertTo-Json -Depth 100 -Compress)){throw 'API-Inventur enthält mehr als einen neuen Generierungszeitpunkt'}
if((Get-FileHash -LiteralPath (Join-Path $g5Dev 'docs/api-inventory.json') -Algorithm SHA256).Hash.ToLowerInvariant() -ne $g5Candidate.entries['api-inventory.json']){throw 'Archiv-API-Inventur stimmt nicht mit aktueller Builddatei überein'}
$g5TargetClass=Join-Path $g5Root 'builds/g5-java-targeted-send-enabled-guard-20261015/classes/de/jextcy/bitwigmcp/SendValueState$Operation.class'
if((Get-FileHash -LiteralPath $g5TargetClass -Algorithm SHA256).Hash.ToLowerInvariant() -ne $g5Candidate.entries['de/jextcy/bitwigmcp/SendValueState$Operation.class']){throw 'Archivklasse weicht von gezielt geprüfter Java-Klasse ab'}
$g5Installed='C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension'
if((Get-FileHash -LiteralPath $g5Installed -Algorithm SHA256).Hash.ToLowerInvariant() -ne $g5Pre.previousArchiveSha256){throw 'Installierte Extension änderte sich während Build'}
$g5Result=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SEND_GUARD_ARCHIVE_EXACT_THREE_ENTRY_DIFF_AND_TESTED_CLASS_HASH_VERIFIED';buildId=$g5Info.buildId;candidate=@{path=$g5Candidate.path;sha256=$g5Candidate.sha256;build=$g5Candidate.metadata};previousArchive=@{path=$g5Old.path;sha256=$g5Old.sha256};entryCount=$g5Candidate.entries.Count;changedEntries=$g5Changed;unexpectedEntries=0;apiInventoryOnlyGeneratedAtChanged=$true;sendGuardClassMatchesTargetedCompiledClass=$true;sendDisabledGuardConstantPresent=$true;installedStillPrevious=$true;nativeVerified=$false;fullGoalComplete=$false}
$g5Out=Join-Path $g5Root 'docs/G5_SEND_GUARD_ARCHIVE_READBACK_20261015.json'
$g5Bytes=[Text.UTF8Encoding]::new($false).GetBytes(($g5Result|ConvertTo-Json -Depth 12))
$g5OutStream=[IO.File]::Open($g5Out,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try{$g5OutStream.Write($g5Bytes,0,$g5Bytes.Length)}finally{$g5OutStream.Dispose()}
Write-Output ($g5Result|ConvertTo-Json -Compress -Depth 12)
