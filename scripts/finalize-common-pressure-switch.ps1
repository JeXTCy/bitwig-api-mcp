$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
$taskBackup=Join-Path $taskRoot 'docs\common-release-switch\585f44b4-dad3-41da-b814-accac18d6958'
$taskJournal=Join-Path $taskBackup 'EXECUTION.json'
$taskReport=Get-Content -LiteralPath $taskJournal -Raw|ConvertFrom-Json
$taskRelease=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE.json') -Raw|ConvertFrom-Json
if($taskReport.status -ne 'HTTP_PROCESS_STARTED_NOT_YET_VERIFIED' -or !$taskReport.installedHashVerified -or !$taskReport.manifestSelected -or $taskReport.newServerPid -ne 132528 -or $taskRelease.buildId -ne $taskReport.buildId){throw 'Unerwarteter Wechselstatus; keine Wiederholung'}
if(!(Get-BitwigProcessPresence).closedVerified){throw 'Bitwig bereits geöffnet; diesen Abschluss neu bewerten'}
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs');if($LASTEXITCODE){throw 'Release-Auswahl abweichend'}
$taskActual=(Get-FileHash -LiteralPath $taskRelease.extensionDestination).Hash.ToLowerInvariant();if($taskActual -ne $taskRelease.archiveSha256){throw 'Installierte Extension abweichend'}
$taskServer=Get-CimInstance Win32_Process -Filter 'ProcessId=132528'
if(!$taskServer -or $taskServer.ExecutablePath -ne 'C:\Program Files\nodejs\node.exe' -or $taskServer.CreationDate.ToUniversalTime().ToString('o') -ne '2026-10-10T15:45:05.8543320Z' -or $taskServer.CommandLine -cne '"C:\Program Files\nodejs\node.exe" "C:\Users\JeXTCy-Razer\source\bitwig-api-mcp\scripts\start-current-release.mjs"'){throw 'Neue Prozessidentität abweichend'}
$taskPorts=@(Get-NetTCPConnection -State Listen|Where-Object LocalPort -in @(8875,8876));if($taskPorts.Count -ne 1 -or $taskPorts[0].LocalPort -ne 8875 -or $taskPorts[0].LocalAddress -ne '127.0.0.1' -or $taskPorts[0].OwningProcess -ne 132528){throw 'Neue Portzugehörigkeit abweichend'}
$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -TimeoutSec 10;if(!$taskHealth.ok -or $taskHealth.bitwigConnected -or $taskHealth.pendingCommands -ne 0){throw 'HTTP-Zustand abweichend'}
if(!(Select-String -LiteralPath (Join-Path $taskBackup 'http-out.log') -SimpleMatch $taskRelease.buildId -Quiet)){throw 'HTTP-Build-ID fehlt'}
Copy-Item -LiteralPath $taskJournal -Destination (Join-Path $taskBackup 'EXECUTION-before-listener-validation-correction.json')
$taskReport.httpStarted=$true;$taskReport.status='COMMON_RELEASE_INSTALLED_SELECTED_HTTP_VERIFIED_NATIVE_PENDING'
$taskReport|Add-Member -NotePropertyName initialValidationFailure -NotePropertyValue 'Post-start check incorrectly expected the extension listener before Bitwig startup; source confirms Node connects to 8876, HTTP listens on 8875. No repeated copy or server restart.'
$taskReport|Add-Member -NotePropertyName resumedReadOnlyVerificationAt -NotePropertyValue ([DateTime]::UtcNow.ToString('o'))
$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath $taskJournal -Encoding utf8
$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\BATCHED_COMMON_RELEASE_SWITCH.json') -Encoding utf8
[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_HTTP_STARTED_NATIVE_PENDING';buildId=$taskRelease.buildId;pid=132528;processCreationTimeUtc=$taskServer.CreationDate.ToUniversalTime().ToString('o');entrypoint=$taskRelease.serverEntrypoint;wrapper=(Join-Path $taskRoot 'scripts\start-current-release.mjs');nativeVerified=$false;transition=$taskBackup}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Encoding utf8
[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_INSTALLED_FILE_HASH_VERIFIED';buildId=$taskRelease.buildId;target=$taskRelease.extensionDestination;expectedSha256=$taskRelease.archiveSha256;actualSha256=$taskActual;beforeSha256=$taskReport.fallbackArchiveSha256;backup=$taskReport.fallbackArchive;copied=$true;loadedInBitwig=$false;liveVerified=$false;processesStopped=1;securityChanged=$false}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_INSTALLATION.json') -Encoding utf8
[ordered]@{status=$taskReport.status;buildId=$taskRelease.buildId;installedSha256=$taskActual;serverPid=132528;nativeVerified=$false;fullGoalComplete=$false}|ConvertTo-Json -Compress
