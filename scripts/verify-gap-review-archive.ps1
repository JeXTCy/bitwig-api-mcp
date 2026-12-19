param([Parameter(Mandatory=$true)][string]$CandidateManifest)
$ErrorActionPreference='Stop'
$manifest=Get-Content -LiteralPath $CandidateManifest -Raw | ConvertFrom-Json
$installed='C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension'
if((Get-FileHash -LiteralPath $installed -Algorithm SHA256).Hash.ToLower() -ne $manifest.parentArchiveSha256){throw 'Installed fallback changed'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$before=[System.IO.Compression.ZipFile]::OpenRead($installed)
$after=[System.IO.Compression.ZipFile]::OpenRead($manifest.archive)
try {
 $actualNames=@($after.Entries | ForEach-Object FullName)
 if(($actualNames | Select-Object -Unique).Count -ne $actualNames.Count){throw 'Duplicate archive entry'}
 $allowed=@('build-info.json')+@($manifest.classes | ForEach-Object { 'de/jextcy/bitwigmcp/'+$_ })
 $changed=[System.Collections.Generic.List[string]]::new();$retained=0
 function Entry-Hash($entry){$stream=$entry.Open();$sha=[System.Security.Cryptography.SHA256]::Create();try{[Convert]::ToHexString($sha.ComputeHash($stream)).ToLower()}finally{$sha.Dispose();$stream.Dispose()}}
 foreach($entry in $before.Entries){if($entry.FullName.EndsWith('/')){continue};$new=$after.GetEntry($entry.FullName);if(-not $new){throw "Missing parent entry: $($entry.FullName)"};if((Entry-Hash $entry) -ne (Entry-Hash $new)){if($entry.FullName -notin $allowed){throw "Unplanned changed entry: $($entry.FullName)"};$changed.Add($entry.FullName)}else{$retained++}}
 foreach($entry in $after.Entries){if(-not $entry.FullName.EndsWith('/') -and -not $before.GetEntry($entry.FullName) -and $entry.FullName -notin $allowed){throw "Unplanned added entry: $($entry.FullName)"}}
 foreach($name in $allowed){if(-not $after.GetEntry($name)){throw "Expected entry absent: $name"};$overlay=Join-Path (Split-Path -Parent $CandidateManifest) ('archive-overlay/'+$name);if((Entry-Hash $after.GetEntry($name)) -ne (Get-FileHash -LiteralPath $overlay -Algorithm SHA256).Hash.ToLower()){throw "Compiled replacement mismatch: $name"}}
 foreach($name in @('build-info.json','de/jextcy/bitwigmcp/Graph.class','de/jextcy/bitwigmcp/Extension.class')){if($name -notin $changed){throw "Required changed entry absent: $name"}}
 $reader=[System.IO.StreamReader]::new($after.GetEntry('build-info.json').Open());try{$info=$reader.ReadToEnd() | ConvertFrom-Json}finally{$reader.Dispose()};if($info.buildId -ne $manifest.buildId){throw 'Archive build ID mismatch'}
 $proof=[ordered]@{timestamp=[datetime]::UtcNow.ToString('o');status='REVIEW_ARCHIVE_FULL_ENTRY_COMPARISON_PASSED';buildId=$manifest.buildId;archiveSha256=(Get-FileHash -LiteralPath $manifest.archive -Algorithm SHA256).Hash.ToLower();plannedEntriesChanged=@($changed);parentEntriesUnchanged=$retained;installedExtensionUnchanged=$true;installed=$false;nativeCalls=0}
 $path=Join-Path (Split-Path -Parent $CandidateManifest) 'ARCHIVE_VERIFIED.json';if(Test-Path -LiteralPath $path){throw 'Prior archive proof exists'};$proof | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $path -Encoding utf8
 $proof | ConvertTo-Json -Depth 5
} finally {$before.Dispose();$after.Dispose()}
