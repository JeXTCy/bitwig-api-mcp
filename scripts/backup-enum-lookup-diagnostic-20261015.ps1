$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskDev=Join-Path $taskRoot 'release-candidates\note-preflight-evidence-20261010'
$taskParent=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/LAUNCHER_GETTER_DEVELOPMENT_SNAPSHOT_20261015.json') -Raw|ConvertFrom-Json
$taskProgress=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/CLIP_PLAYBACK_PROGRESS_20261015.json') -Raw|ConvertFrom-Json
$taskDest=Join-Path $taskRoot 'builds/enum-lookup-diagnostic-baseline-1ed912e2e7c7-20261015'
if(Test-Path -LiteralPath $taskDest){if(@(Get-ChildItem -LiteralPath $taskDest -Force).Count){throw 'Nichtleere Sicherung existiert bereits'}}else{New-Item -ItemType Directory -Path $taskDest|Out-Null}
$taskFiles=@(foreach($taskDir in @('src','extension','test','scripts','docs','dist')){Get-ChildItem -LiteralPath (Join-Path $taskDev $taskDir) -Recurse -File};foreach($taskName in @('package.json','package-lock.json','build-info.json','build.ps1')){Get-Item -LiteralPath (Join-Path $taskDev $taskName)})
$taskRows=@(foreach($taskFile in $taskFiles){$taskRel=[IO.Path]::GetRelativePath($taskDev,$taskFile.FullName);$taskBackup=Join-Path $taskDest $taskRel;New-Item -ItemType Directory -Path (Split-Path $taskBackup -Parent) -Force|Out-Null;Copy-Item -LiteralPath $taskFile.FullName -Destination $taskBackup;$taskHash=(Get-FileHash -LiteralPath $taskFile.FullName -Algorithm SHA256).Hash.ToLowerInvariant();if((Get-FileHash -LiteralPath $taskBackup -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskHash){throw 'Backuphash weicht ab'};[ordered]@{path=$taskFile.FullName;relative=$taskRel;backup=$taskBackup;sha256=$taskHash}})
$taskDocuments=@(foreach($taskDoc in $taskProgress.documents){$taskBackup=Join-Path $taskDest ('root-documents/'+[IO.Path]::GetRelativePath($taskRoot,$taskDoc.path));New-Item -ItemType Directory -Path (Split-Path $taskBackup -Parent) -Force|Out-Null;Copy-Item -LiteralPath $taskDoc.path -Destination $taskBackup;$taskHash=(Get-FileHash -LiteralPath $taskDoc.path -Algorithm SHA256).Hash.ToLowerInvariant();if((Get-FileHash -LiteralPath $taskBackup -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskHash){throw 'Dokumentbackup weicht ab'};[ordered]@{path=$taskDoc.path;backup=$taskBackup;sha256=$taskHash}})
[ordered]@{status='ENUM_LOOKUP_DIAGNOSTIC_BASELINE_BACKUP_PASS';timestamp=[DateTime]::UtcNow.ToString('o');destination=$taskDest;sourceBuildId=$taskParent.buildId;archiveSha256=$taskParent.archiveSha256;files=$taskRows;documents=$taskDocuments;nativeVerified=$false;installed=$false}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskRoot 'docs/ENUM_LOOKUP_DIAGNOSTIC_BASELINE_20261015.json') -Encoding utf8
Write-Output ('ENUM_LOOKUP_DIAGNOSTIC_BACKUP_PASS files='+$taskRows.Count+' documents='+$taskDocuments.Count)





