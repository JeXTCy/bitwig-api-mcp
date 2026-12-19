$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskCp=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\PRODUCTION_FILE_CLIPS_FINAL_OFFLINE_SOURCE_CHECKPOINT_20261011.json') -Raw|ConvertFrom-Json
if((Get-FileHash -LiteralPath $taskCp.zip).Hash.ToLowerInvariant() -ne $taskCp.zipSha256){throw 'ZIP-Hash geändert'}
$taskParent=[IO.Path]::GetFullPath((Split-Path -Parent $taskCp.sourceSnapshot))
$taskRestore=[IO.Path]::GetFullPath((Join-Path $taskParent 'offline-source-restored-20261011'))
if(!$taskRestore.StartsWith($taskParent+[IO.Path]::DirectorySeparatorChar) -or (Test-Path -LiteralPath $taskRestore)){throw 'Restoreziel außerhalb Checkpoint oder bereits vorhanden'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::ExtractToDirectory($taskCp.zip,$taskRestore)
& node (Join-Path $PSScriptRoot 'verify-production-file-clips-final-offline-runtime-20261011.mjs') $taskRestore
if($LASTEXITCODE){throw 'Wiederhergestellter SDK-Runtime nicht bestätigt'}
