$ErrorActionPreference='Stop'
$sceneProof=Get-Content -Raw -LiteralPath 'docs/SCENE_READ_FIX_BUILD_ARCHIVE_READBACK_20261016.json'|ConvertFrom-Json
$sceneCheckpoint=Get-Content -Raw -LiteralPath 'docs/SCENE_READ_FIX_READY_CURRENT_CHECKPOINT_20261016.json'|ConvertFrom-Json
$sceneProtected=Get-Content -Raw -LiteralPath 'docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json'|ConvertFrom-Json
$sceneClosed=Get-Content -Raw -LiteralPath 'docs/B89_INDEPENDENT_SURVEY_HOST_CLOSED_20261016.json'|ConvertFrom-Json
$sceneTerminal=Get-Content -Raw -LiteralPath 'docs/SCENE_READ_FIX_FULL_BUILD_TERMINAL_20261016.json'|ConvertFrom-Json
if($sceneClosed.before.connected -or $sceneClosed.before.pending -ne 0 -or !$sceneClosed.metrics.closed){throw 'Alter Host nicht sauber geschlossen'}
if($sceneCheckpoint.fullBuildTerminalExitCode -ne 0 -or $sceneCheckpoint.nodeTests -ne 3470 -or $sceneCheckpoint.javaTestClasses -ne 147 -or !$sceneCheckpoint.sourceHashVerified){throw 'Buildbeleg fehlt'}
if($sceneProof.candidateBuildId -ne 'ec8ef0f2645e1fb30e6f5722bdfcab02af195c047c88e1faf8ea8737a8c91c8c'){throw 'Kandidatenidentität falsch'}
$sceneOut='docs/SCENE_READ_FIX_INSTALLATION_20261016.json'
if(Test-Path -LiteralPath $sceneOut){throw 'Installationsreceipt existiert; kein Retry'}
function Assert-SceneHash($path,$hash){if((Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLowerInvariant() -ne $hash){throw "Hashabweichung $path"}}
foreach($sceneFile in @($sceneCheckpoint.changedFiles)+@($sceneCheckpoint.receipts)+@($sceneProtected.protectedFiles)){Assert-SceneHash $sceneFile.path $sceneFile.sha256}
Assert-SceneHash $sceneProof.archive $sceneProof.archiveSha256
Assert-SceneHash $sceneProof.installedPath $sceneProof.installedSha256
Assert-SceneHash $sceneProof.fallbackArchive $sceneProof.fallbackArchiveSha256
Assert-SceneHash 'logs/native-priority-TEST-20261014/post-b89-midi-import-saved-20261015.bwproject' '9dc07c670479c4f4e06e3ed7de289d82f8ed948afa8e18b765adc09c8cd6d012'
if(@(Get-CimInstance Win32_Process|Where-Object{$_.Name -match '^Bitwig' -or $_.ExecutablePath -like 'C:\Program Files\Bitwig Studio\*'}).Count){throw 'Bitwig aktiv'}
if(@(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue|Where-Object{$_.LocalPort -in @(8875,8876)}).Count){throw 'Ports belegt'}
$sceneAudit=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SCENE_READ_FIX_INSTALLATION_STARTED';buildId=$sceneProof.candidateBuildId;source=$sceneProof.archive;target=$sceneProof.installedPath;archiveSha256=$sceneProof.archiveSha256;previousArchiveSha256=$sceneProof.installedSha256;previousArchiveBackup=$sceneProof.fallbackArchive;bitwigProcessCount=0;portsFree=$true;copyAttempts=0;installedHashVerified=$false;nativeLoadedVerified=$false;fullGoalComplete=$false;secondBrainSynced=$false}
$sceneBytes=[Text.UTF8Encoding]::new($false).GetBytes(($sceneAudit|ConvertTo-Json -Depth 10));$sceneStream=[IO.File]::Open([IO.Path]::GetFullPath($sceneOut),[IO.FileMode]::CreateNew);try{$sceneStream.Write($sceneBytes,0,$sceneBytes.Length)}finally{$sceneStream.Dispose()}
try{$sceneAudit.copyAttempts=1;[IO.File]::WriteAllText($sceneOut,($sceneAudit|ConvertTo-Json -Depth 10),[Text.UTF8Encoding]::new($false));[IO.File]::Copy($sceneProof.archive,$sceneProof.installedPath,$true);Assert-SceneHash $sceneProof.installedPath $sceneProof.archiveSha256;foreach($sceneFile in $sceneProtected.protectedFiles){Assert-SceneHash $sceneFile.path $sceneFile.sha256};$sceneAudit.installedHashVerified=$true;$sceneAudit.status='SCENE_READ_FIX_INSTALLED_HASH_VERIFIED_NOT_NATIVE_LOADED'}catch{$sceneAudit.status='SCENE_READ_FIX_INSTALLATION_STOP_NO_RETRY';$sceneAudit.failure=$_.Exception.Message;throw}finally{$sceneAudit.finishedAt=[DateTime]::UtcNow.ToString('o');[IO.File]::WriteAllText($sceneOut,($sceneAudit|ConvertTo-Json -Depth 10),[Text.UTF8Encoding]::new($false))}
Write-Output ($sceneAudit|ConvertTo-Json -Compress)
