$ErrorActionPreference='Stop'
$readyPre=Get-Content -Raw -LiteralPath 'docs/LAUNCHER_SURVEY_CLUSTER_BUILD_PRESTART_20261016.json'|ConvertFrom-Json
$readyCheckpoint=Get-Content -Raw -LiteralPath 'docs/EC8_SCENE_REGRESSION_CURRENT_CHECKPOINT_20261016.json'|ConvertFrom-Json
$readyHealth=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/health'
if($readyHealth.pendingCommands -ne 0){throw 'Ausstehender Auftrag; keine Abschlussfreigabe'}
if($readyHealth.bitwigConnected -and ($readyHealth.state.extensionInstanceId -ne $readyCheckpoint.extensionInstanceId -or $readyHealth.state.buildId -ne $readyCheckpoint.buildId)){throw 'Andere native Instanz als dokumentiert'}
$readyProcesses=@(Get-CimInstance Win32_Process|Where-Object{$_.Name -match '^Bitwig' -or ($_.Name -eq 'node.exe' -and $_.CommandLine -match 'start-ec8-scene-regression-host-20261016.mjs')}|Select-Object ProcessId,ParentProcessId,Name,CreationDate)
function Get-ReadySharedHash($path){$readyRead=[IO.File]::Open([IO.Path]::GetFullPath($path),[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::ReadWrite);try{[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($readyRead)).ToLowerInvariant()}finally{$readyRead.Dispose()}}
if((Get-ReadySharedHash $readyCheckpoint.bridgeLog.path) -ne $readyCheckpoint.bridgeLog.snapshotSha256){throw 'Native Bridge nach Stop verändert'}
$readyFiles=@($readyCheckpoint.file,$readyCheckpoint.savedBackup)|ForEach-Object{[ordered]@{path=$_.path;expectedSha256=$_.sha256;sha256=Get-ReadySharedHash $_.path;bytes=(Get-Item -LiteralPath $_.path).Length}}
foreach($readyFile in $readyPre.protectedFiles){if((Get-ReadySharedHash $readyFile.path) -ne $readyFile.sha256){throw 'Geschützte Datei verändert'}}
if((Get-ReadySharedHash $readyPre.installedPath) -ne $readyPre.installedArchiveSha256){throw 'Installation verändert'}
$readyData=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PASSIVE_FINAL_SCOPE_FILE_AND_INSTALLATION_GUARD_CAPTURED';passiveHealth=$readyHealth;processes=$readyProcesses;bitwigRunning=@($readyProcesses|Where-Object{$_.Name -match '^Bitwig'}).Count -gt 0;hostRunning=@($readyProcesses|Where-Object{$_.ProcessId -eq 665320 -and $_.Name -eq 'node.exe'}).Count -eq 1;files=$readyFiles;installedBuildId=$readyCheckpoint.buildId;installedArchiveSha256=$readyPre.installedArchiveSha256;bridgeLogUnchanged=$true;nativeScopeHeld=$true;newNativeCalls=0;agentSaveClose=$false;fullGoalComplete=$false;secondBrainSynced=$false}
$readyOut='docs/LAUNCHER_SURVEY_CLUSTER_READY_PASSIVE_GUARD_20261016.json';$readyBytes=[Text.UTF8Encoding]::new($false).GetBytes(($readyData|ConvertTo-Json -Depth 14));$readyStream=[IO.File]::Open((Join-Path (Get-Location) $readyOut),[IO.FileMode]::CreateNew);try{$readyStream.Write($readyBytes,0,$readyBytes.Length)}finally{$readyStream.Dispose()}
[pscustomobject]$readyData|Select-Object timestamp,status,bitwigRunning,hostRunning,files,newNativeCalls|ConvertTo-Json -Depth 5
