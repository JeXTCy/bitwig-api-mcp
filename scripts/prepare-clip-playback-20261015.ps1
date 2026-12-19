$ErrorActionPreference='Stop'
. "$PSScriptRoot/bitwig-process-guard.ps1"
$presence=Get-BitwigProcessPresence
if(!$presence.closedVerified){throw 'Bitwig-Prozessabwesenheit nicht bestätigt'}
$listeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object {$_.LocalPort -in 8875,8876})
if($listeners.Count){throw 'Testports belegt'}
$root=Split-Path $PSScriptRoot -Parent
$prior=Get-Content -LiteralPath "$root/docs/NATIVE_MIDI_PERSISTENCE_TEST_PRESERVATION_20261015.json" -Raw|ConvertFrom-Json
$snapshot=Get-Content -LiteralPath "$root/docs/LAUNCHER_GETTER_DEVELOPMENT_SNAPSHOT_20261015.json" -Raw|ConvertFrom-Json
$installation=Get-Content -LiteralPath "$root/docs/LAUNCHER_GETTER_INSTALLATION_20261015.json" -Raw|ConvertFrom-Json
foreach($path in @($snapshot.archive,$installation.destination)){if((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLower() -ne $snapshot.archiveSha256){throw 'Build/Installation verändert'}}
foreach($sourceFile in $snapshot.sourceFiles){if((Get-FileHash -LiteralPath $sourceFile.path -Algorithm SHA256).Hash.ToLower() -ne $sourceFile.sha256){throw "DEV-Quelle verändert: $($sourceFile.path)"}}
$source=$prior.projects[0].path
if((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLower() -ne $prior.finalMainHash){throw 'Eigene Main-TEST-Datei verändert'}
$backup="$root/logs/native-priority-TEST-20261014/pre-clip-playback-state-20261015.bwproject"
$out="$root/docs/CLIP_PLAYBACK_PREFLIGHT_20261015.json"
if((Test-Path -LiteralPath $backup) -or (Test-Path -LiteralPath $out)){throw 'Preflight bereits vorhanden'}
Copy-Item -LiteralPath $source -Destination $backup -ErrorAction Stop
if((Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash.ToLower() -ne $prior.finalMainHash){throw 'Backupsicherung nicht bestätigt'}
$receipt=@{timestamp=[DateTime]::UtcNow.ToString('o');status='OWNED_CLIP_PLAYBACK_PREFLIGHT_SOURCE_ARCHIVE_TEST_HASH_PASS';processGuard=$presence;portsFree=$true;source=$source;backup=$backup;sha256=$prior.finalMainHash;bytes=$prior.mainBytes;buildId=$snapshot.buildId;archiveSha256=$snapshot.archiveSha256;sourceFilesVerified=$snapshot.sourceFiles.Count;extensionReplaced=$false;userProjectsTouched=$false;nativeCalls=0}
$receipt|ConvertTo-Json -Depth 10|Set-Content -LiteralPath $out -Encoding utf8
$receipt|ConvertTo-Json -Depth 10
