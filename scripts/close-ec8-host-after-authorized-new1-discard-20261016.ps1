$ErrorActionPreference='Stop'
$closeCheckpoint=Get-Content -Raw -LiteralPath 'docs/EC8_AUTHORIZED_TEST_CLOSE_CURRENT_CHECKPOINT_20261016.json'|ConvertFrom-Json
$closeNative=@(Get-CimInstance Win32_Process|Where-Object{$_.Name -match '^Bitwig' -or $_.ExecutablePath -like 'C:\Program Files\Bitwig Studio\*'})
if($closeNative.Count){throw 'Bitwig noch aktiv'}
$closeHealth=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/health'
if($closeHealth.bitwigConnected -or $closeHealth.pendingCommands -ne 0){throw 'Alter Host nicht getrennt/idle'}
function Read-CloseHash($path){$closeRead=[IO.File]::Open([IO.Path]::GetFullPath($path),[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::ReadWrite);try{[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($closeRead)).ToLowerInvariant()}finally{$closeRead.Dispose()}}
$closeFiles=@($closeCheckpoint.file,$closeCheckpoint.savedBackup)|ForEach-Object{$actual=Read-CloseHash $_.path;if($actual -ne $_.sha256){throw 'TEST-Datei/Sicherung verändert; vor Close exklusiv sichern'};@{path=$_.path;sha256=$actual;bytes=(Get-Item -LiteralPath $_.path).Length}}
if((Read-CloseHash $closeCheckpoint.bridgeLog.path) -ne $closeCheckpoint.bridgeLog.snapshotSha256){throw 'Bridgejournal nach Stopp verändert'}
$closeData=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='NEW1_DISCARD_EXPLICITLY_AUTHORIZED_GUI_CONFIRMED_BITWIG_ABSENT';humanAuthorization='New 1 ohne Speichern verwerfen, dann Bitwig beenden.';quitSubmitted=1;new1SavePromptObserved=$true;new1PromptNoClicked=1;agentSaveSubmitted=0;bitwigProcessCount=0;passiveHealth=$closeHealth;files=$closeFiles;bridgeLogUnchanged=$true;newNativeRpc=0;oldScopeHeld=$true;guiMetricsThisTurn=@{computerUseToolCalls=3;skyApiAttempts=8;appQuitSubmissions=1;discardConfirmations=1;saveSubmissions=0};fullGoalComplete=$false;secondBrainSynced=$false}
function Write-CloseNew($path,$data){$closeBytes=[Text.UTF8Encoding]::new($false).GetBytes(($data|ConvertTo-Json -Depth 12));$closeStream=[IO.File]::Open([IO.Path]::GetFullPath($path),[IO.FileMode]::CreateNew);try{$closeStream.Write($closeBytes,0,$closeBytes.Length)}finally{$closeStream.Dispose()}}
Write-CloseNew 'docs/EC8_AUTHORIZED_NEW1_DISCARD_PROCESS_BOUNDARY_20261016.json' $closeData
Write-CloseNew 'docs/EC8_SCENE_REGRESSION_HOST_CLOSE_REQUEST_20261016.json' @{buildId=$closeCheckpoint.buildId;expectedExtensionInstanceId=$null;expectedLastKnownInstanceId=$closeCheckpoint.extensionInstanceId}
Write-Output 'AUTHORIZED_NEW1_DISCARD_AND_BITWIG_ABSENCE_VERIFIED_OWN_HOST_CLOSE_REQUESTED'
