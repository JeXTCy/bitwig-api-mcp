$ErrorActionPreference='Stop'
$scopeRoot=Split-Path $PSScriptRoot -Parent
$scopeBaseline=Get-Content -Raw -LiteralPath (Join-Path $scopeRoot 'docs/G5_OBSERVER_BUDGET_BASELINE_20261015.json')|ConvertFrom-Json
$scopeCheckpoint=Get-Content -Raw -LiteralPath (Join-Path $scopeRoot 'docs/G5_BUNDLED_PREBUILD_CHECKPOINT_20261015.json')|ConvertFrom-Json
$scopeOut=Join-Path $scopeRoot 'docs/G5_BUNDLED_REBUILT_ARCHIVE_READBACK_20261015.json'
if(Test-Path -LiteralPath $scopeOut){throw 'Immutable Archivbeleg existiert'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-G5Archive([string]$scopePath){$scopeZip=[IO.Compression.ZipFile]::OpenRead($scopePath);try{$scopeEntries=[ordered]@{};$scopeInfo=$null;foreach($scopeEntry in $scopeZip.Entries){if($scopeEntry.FullName.EndsWith('/')){continue};$scopeStream=$scopeEntry.Open();$scopeMemory=[IO.MemoryStream]::new();try{$scopeStream.CopyTo($scopeMemory);$scopeBytes=$scopeMemory.ToArray()}finally{$scopeStream.Dispose();$scopeMemory.Dispose()};$scopeEntries[$scopeEntry.FullName]=@{bytes=$scopeBytes.Length;sha256=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($scopeBytes)).ToLowerInvariant()};if($scopeEntry.FullName -eq 'build-info.json'){$scopeInfo=[Text.Encoding]::UTF8.GetString($scopeBytes)|ConvertFrom-Json}};return @{path=$scopePath;sha256=(Get-FileHash -LiteralPath $scopePath -Algorithm SHA256).Hash.ToLowerInvariant();entries=$scopeEntries;build=$scopeInfo}}finally{$scopeZip.Dispose()}}
$scopeOld=Read-G5Archive (Join-Path $scopeBaseline.destination 'dist/Bitwig-API-MCP.bwextension')
$scopeNew=Read-G5Archive (Join-Path $scopeRoot 'release-candidates/note-preflight-evidence-20261010/dist/Bitwig-API-MCP.bwextension')
if($scopeNew.build.buildId -ne $scopeCheckpoint.candidateSourceHash){throw 'Archiv/Quellcandidate abweichend'}
$scopeAdded=@($scopeNew.entries.Keys|Where-Object {!$scopeOld.entries.Contains($_)})
$scopeRemoved=@($scopeOld.entries.Keys|Where-Object {!$scopeNew.entries.Contains($_)})
$scopeChanged=@($scopeOld.entries.Keys|Where-Object {$scopeNew.entries.Contains($_) -and $scopeOld.entries[$_].sha256 -ne $scopeNew.entries[$_].sha256})
$scopeUnexpected=@(@($scopeChanged+$scopeAdded+$scopeRemoved)|Where-Object {$_.EndsWith('.class') -and $_ -notmatch '^de/jextcy/bitwigmcp/(Graph|GrooveProfile(?:[$][^/]+)?|RuntimeCapabilities|TrackMonitoringState(?:[$][^/]+)?|MasterRecording)[.]class$'})
if($scopeUnexpected.Count){throw ('Unerwartete Java-Klassenänderung: '+($scopeUnexpected -join ','))}
@{timestamp=[DateTime]::UtcNow.ToString('o');status='BUNDLED_G5_ARCHIVE_CAPTURED_EXPECTED_JAVA_ENTRIES_ONLY_FULL_BUILD_SEPARATE';candidate=$scopeNew;baseline=$scopeOld;added=$scopeAdded;removed=$scopeRemoved;changed=$scopeChanged;changedClassEntries=@($scopeChanged|Where-Object {$_.EndsWith('.class')});unexpectedClassChanges=$scopeUnexpected;nativeFixVerified=$false;fullGoalComplete=$false}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $scopeOut -Encoding utf8
Write-Output ('G5_ARCHIVE_READBACK_PASS sha256='+$scopeNew.sha256+' changed='+$scopeChanged.Count+' unexpectedClassChanges=0')
