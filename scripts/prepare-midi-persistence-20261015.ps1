$ErrorActionPreference='Stop'
. "$PSScriptRoot/bitwig-process-guard.ps1"
$state=Get-BitwigProcessPresence
if(!$state.closedVerified){throw 'Bitwig ist nicht nachweislich geschlossen'}
$listeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object {$_.LocalPort -in 8875,8876})
if($listeners.Count){throw 'Native Testports belegt'}
$root=Split-Path $PSScriptRoot -Parent
$previous=Get-Content -LiteralPath "$root/docs/NATIVE_LAUNCHER_GETTER_TEST_PRESERVATION_20261015.json" -Raw | ConvertFrom-Json
$release=Get-Content -LiteralPath "$root/docs/LAUNCHER_GETTER_DEVELOPMENT_SNAPSHOT_20261015.json" -Raw | ConvertFrom-Json
$installation=Get-Content -LiteralPath "$root/docs/LAUNCHER_GETTER_INSTALLATION_20261015.json" -Raw | ConvertFrom-Json
foreach($path in @($release.archive,$installation.destination)){if((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLower() -ne $release.archiveSha256){throw 'Build/Installation verändert'}}
$source=$previous.projects[0].path
if((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLower() -ne $previous.projects[0].sha256){throw 'Main-TEST verändert'}
$backup="$root/logs/native-priority-TEST-20261014/pre-midi-persistence-state-20261015.bwproject"
if(Test-Path -LiteralPath $backup){throw 'Backup bereits vorhanden'}
Copy-Item -LiteralPath $source -Destination $backup -ErrorAction Stop
if((Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash.ToLower() -ne $previous.projects[0].sha256){throw 'Backuphash stimmt nicht'}
$receipt=@{timestamp=[DateTime]::UtcNow.ToString('o');status='NEW_INDEPENDENT_MIDI_PERSISTENCE_PREFLIGHT_HASH_PASS';processGuard=$state;portsFree=$true;source=$source;backup=$backup;sha256=$previous.projects[0].sha256;bytes=$previous.projects[0].bytes;buildId=$release.buildId;archiveSha256=$release.archiveSha256;previousUnknownInstance='8fecb7cb-66b6-4152-b54d-1e325eecf025';oldUnknownRetained=$true;userProjectsTouched=$false;extensionReplaced=$false;nativeCalls=0}
$out="$root/docs/MIDI_PERSISTENCE_PREFLIGHT_20261015.json"
if(Test-Path -LiteralPath $out){throw 'Preflightreceipt bereits vorhanden'}
$receipt|ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $out -Encoding utf8
$receipt|ConvertTo-Json -Depth 10
