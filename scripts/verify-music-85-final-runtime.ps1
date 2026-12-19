$ErrorActionPreference='Stop'
$taskRoot='C:\Users\JeXTCy-Razer\source\bitwig-api-mcp'
Set-Location -LiteralPath $taskRoot
$taskRelease=Get-Content -Raw -LiteralPath docs/CURRENT_RELEASE.json | ConvertFrom-Json
$taskJournal=Get-Content -Raw -LiteralPath docs/MUSIC_85_NATIVE_ACCEPTANCE.json | ConvertFrom-Json
if($taskJournal.status -ne 'MUSIC_85_NATIVE_VALUES_AND_BASELINE_PASS' -or -not $taskJournal.finalIndependentBaselineVerified -or -not $taskJournal.ownSessionTerminated -or $taskJournal.unresolvedRequests -ne 0){throw 'Native Endbaseline nicht bestätigt'}
$taskOutput=Join-Path $taskRoot 'docs\MUSIC_85_FINAL_RUNTIME_VERIFICATION.json'
if(Test-Path -LiteralPath $taskOutput){throw 'Bestehender Endbeleg darf nicht überschrieben werden'}
$taskProcess=Get-CimInstance Win32_Process -Filter 'ProcessId = 58124'
if($null -eq $taskProcess -or $taskProcess.ExecutablePath -ne 'C:\Program Files\nodejs\node.exe' -or $taskProcess.CommandLine -ne '"C:\Program Files\nodejs\node.exe" src/server.mjs' -or $taskProcess.CreationDate.ToUniversalTime().ToString('O') -ne '2026-10-09T19:01:59.7153420Z'){throw 'Eigener Server stimmt nicht überein'}
$taskListeners=@(Get-NetTCPConnection -LocalPort 8875 -State Listen -ErrorAction Stop)
if($taskListeners.Count -ne 1 -or $taskListeners[0].OwningProcess -ne $taskProcess.ProcessId -or $taskListeners[0].LocalAddress -ne '127.0.0.1'){throw 'Eigener Loopbacklistener nicht bestätigt'}
$taskHealth=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/health' -TimeoutSec 5
$taskVersion=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/version' -TimeoutSec 5
if(-not $taskHealth.bitwigConnected -or -not $taskHealth.buildMatches -or $taskHealth.state.buildId -ne $taskRelease.buildId -or $taskVersion.buildId -ne $taskRelease.buildId -or $taskHealth.state.extensionInstanceId -ne $taskJournal.extensionInstanceId -or $taskHealth.state.projectName -ne 'New 1' -or $taskHealth.pendingCommands -ne 0 -or $taskHealth.state.pendingCommands -ne 0){throw 'Build/Instanz/Pending nicht bestätigt'}
$taskHash=(Get-FileHash -LiteralPath $taskRelease.extensionDestination -Algorithm SHA256).Hash.ToLowerInvariant()
if($taskHash -ne $taskRelease.archiveSha256){throw 'Installiertes Archiv abweichend'}
$taskProject='C:\Users\JeXTCy-Razer\source\bitwig-api-mcp\logs\preserved-projects\snapshot-clip-content-20261009\New 1\New 1.bwproject'
$taskProjectHash=(Get-FileHash -LiteralPath $taskProject -Algorithm SHA256).Hash.ToLowerInvariant()
if($taskProjectHash -ne 'beec0d8f1351bb4872e2e7ac24df21493d5ab86ef8f16e8573a20b9e9a655986'){throw 'Gespeicherte Datei unerwartet verändert'}
$taskReport=[ordered]@{timestamp=[datetime]::UtcNow.ToString('O');status='MUSIC_85_FINAL_HTTP_NATIVE_ARCHIVE_AND_SAVED_FILE_PASS';buildId=$taskRelease.buildId;extensionInstanceId=$taskJournal.extensionInstanceId;process=[ordered]@{id=$taskProcess.ProcessId;utcCreation=$taskProcess.CreationDate.ToUniversalTime().ToString('O');executable=$taskProcess.ExecutablePath;commandLine=$taskProcess.CommandLine;listener='127.0.0.1:8875'};pendingCommands=0;nativePendingCommands=0;installedSha256=$taskHash;savedProject=$taskProject;savedProjectSha256=$taskProjectHash;savedFileUnchanged=$true;unsavedDirtyAndUndoStateVerified=$false;nativeBaselineEvidence='docs/MUSIC_85_NATIVE_ACCEPTANCE.json';nativeBaselineEvidenceSha256=(Get-FileHash -LiteralPath docs/MUSIC_85_NATIVE_ACCEPTANCE.json -Algorithm SHA256).Hash.ToLowerInvariant();fullGoalComplete=$false}
[IO.File]::WriteAllText($taskOutput,($taskReport | ConvertTo-Json -Depth 8)+[Environment]::NewLine,[Text.UTF8Encoding]::new($false))
[pscustomobject]@{status=$taskReport.status;processId=$taskProcess.ProcessId;pending=0;nativePending=0;savedFileUnchanged=$true;fullGoalComplete=$false} | ConvertTo-Json -Compress
