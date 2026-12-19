$ErrorActionPreference='Stop'
$boundaryOut='docs/B89_INDEPENDENT_HUMAN_BOUNDARY_20261016.json'
if(Test-Path -LiteralPath $boundaryOut){throw 'Boundary existiert; nicht wiederholen'}
$boundaryCheckpoint=Get-Content -Raw -LiteralPath 'docs/SCENE_READ_FIX_READY_CURRENT_CHECKPOINT_20261016.json'|ConvertFrom-Json
$boundaryProcesses=@(Get-CimInstance Win32_Process|Where-Object{$_.Name -match '^Bitwig' -or $_.ExecutablePath -like 'C:\Program Files\Bitwig Studio\*'})
if($boundaryProcesses.Count){throw 'Bitwig noch aktiv'}
$boundaryHealth=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/health'
if($boundaryHealth.bitwigConnected -or $boundaryHealth.pendingCommands -ne 0){throw 'Host nicht getrennt/idle'}
function Assert-BoundaryHash($path,$hash){$boundaryRead=[IO.File]::Open([IO.Path]::GetFullPath($path),[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::ReadWrite);try{$boundaryActual=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($boundaryRead)).ToLowerInvariant()}finally{$boundaryRead.Dispose()};if($boundaryActual -ne $hash){throw "Hashabweichung $path"}}
$boundaryMain='logs/native-priority-TEST-20261014/MCP TEST Independent Survey 20261016/MCP TEST Independent Survey 20261016.bwproject'
$boundaryBackup='logs/native-priority-TEST-20261014/post-b89-midi-import-saved-20261015.bwproject'
$boundaryHash='9dc07c670479c4f4e06e3ed7de289d82f8ed948afa8e18b765adc09c8cd6d012'
Assert-BoundaryHash $boundaryMain $boundaryHash
Assert-BoundaryHash $boundaryBackup $boundaryHash
Assert-BoundaryHash $boundaryCheckpoint.bridgeLog.path $boundaryCheckpoint.bridgeLog.snapshotSha256
foreach($boundaryDoc in $boundaryCheckpoint.documents){Assert-BoundaryHash $boundaryDoc.path $boundaryDoc.sha256}
$boundaryData=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');bitwigProcessCount=0;passiveHealth=$boundaryHealth;main=@{path=$boundaryMain;sha256=$boundaryHash;bytes=(Get-Item -LiteralPath $boundaryMain).Length};backup=@{path=$boundaryBackup;sha256=$boundaryHash;bytes=(Get-Item -LiteralPath $boundaryBackup).Length};filesUnchanged=$true;manualDiscardVerified=$false;oldScopeHeld=$true;newNativeRpc=0;bridgeLog=$boundaryCheckpoint.bridgeLog;fullGoalComplete=$false;secondBrainSynced=$false}
function Write-BoundaryNew($path,$value){$boundaryBytes=[Text.UTF8Encoding]::new($false).GetBytes(($value|ConvertTo-Json -Depth 16));$boundaryStream=[IO.File]::Open([IO.Path]::GetFullPath($path),[IO.FileMode]::CreateNew);try{$boundaryStream.Write($boundaryBytes,0,$boundaryBytes.Length)}finally{$boundaryStream.Dispose()}}
Write-BoundaryNew $boundaryOut $boundaryData
Write-BoundaryNew 'docs/B89_INDEPENDENT_SURVEY_HOST_CLOSE_REQUEST_20261016.json' @{buildId=$boundaryCheckpoint.buildId;expectedExtensionInstanceId=$null;expectedLastKnownInstanceId=$boundaryCheckpoint.extensionInstanceId}
Write-Output 'BOUNDARY_VERIFIED_OLD_HOST_GRACEFUL_CLOSE_REQUESTED'
