[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskPrep=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\SEND_BANK_PROMOTION_PREPARATION.json')|ConvertFrom-Json
$taskManifestPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'
$taskOld=Get-Content -Raw -LiteralPath $taskManifestPath|ConvertFrom-Json
$taskStart=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json')|ConvertFrom-Json
$taskHash={param($p)(Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLowerInvariant()}
if((& $taskHash $taskManifestPath) -ne $taskPrep.manifestBeforeSha256 -or (& $taskHash $taskPrep.stagedManifest) -ne $taskPrep.stagedManifestSha256){throw 'Release-Vorwert oder geprüfter Kandidat verändert; kein Austausch'}
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs') $taskPrep.stagedManifest
if($LASTEXITCODE){throw 'Kandidatenmanifest nicht validiert'}
if((& $taskHash $taskOld.extensionDestination) -ne $taskOld.archiveSha256){throw 'Installationsvorwert verändert'}
if(@(Get-CimInstance Win32_Process -Filter "Name='BitwigStudioApp.exe' OR Name='BitwigStudio.exe'").Count){throw 'Bitwig läuft; kein Austausch'}
if(Get-NetTCPConnection -LocalPort 8876 -State Listen -ErrorAction SilentlyContinue){throw 'Native Brücke aktiv; kein Austausch'}
if($taskStart.pid -ne 105804 -or $taskStart.httpBuildId -ne $taskOld.buildId -or $taskStart.releaseDirectory -ne $taskOld.releaseDirectory){throw 'Eigener historischer Server nicht eindeutig belegt'}
$taskProcess=Get-CimInstance Win32_Process -Filter 'ProcessId=105804'
$taskRecorded=if($taskStart.processCreation -is [DateTime]){$taskStart.processCreation.ToUniversalTime()}else{[DateTime]::Parse($taskStart.processCreation).ToUniversalTime()}
$taskListeners=@(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue)
if(!$taskProcess -or $taskProcess.ExecutablePath -ne $taskStart.nodeExecutable -or $taskProcess.CreationDate.ToUniversalTime().Ticks -ne $taskRecorded.Ticks -or $taskProcess.CommandLine -notmatch 'src[\\/]server\.mjs' -or $taskListeners.Count -ne 1 -or $taskListeners[0].OwningProcess -ne 105804 -or $taskListeners[0].LocalAddress -ne '127.0.0.1'){throw 'PID/Erstellungszeit/Exe/Listener stimmen nicht exakt mit eigenem Startnachweis überein'}
if(!(Test-Path -LiteralPath (Join-Path $taskStart.logDirectory 'stdout.log'))){throw 'Eigener Startlog fehlt'}
$taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 3
$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 3
if($taskVersion.buildId -ne $taskOld.buildId -or $taskHealth.pendingCommands -ne 0 -or $taskHealth.bitwigConnected){throw 'Eigener HTTP-Build, leere Queue oder getrennte DAW nicht bestätigt'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SEND_BANK_PROMOTION_PREFLIGHT_PASS';previousBuildId=$taskOld.buildId;buildId=$taskPrep.buildId;previousPid=105804;previousProcessCreation=$taskProcess.CreationDate.ToUniversalTime().ToString('o');exactOwnProcessVerified=$true;previousPendingCommands=0;previousBitwigConnected=$false;backupDirectory=$taskPrep.backupDirectory;processesStopped=0;selected=$false;bitwigStarted=$false;securityChanged=$false;fullGoalComplete=$false}
$taskReportPath=Join-Path $taskRoot 'docs\SEND_BANK_PROMOTION_EXECUTION.json'
$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskReportPath -Encoding utf8
if($CheckOnly){$taskReport|ConvertTo-Json -Compress;return}
# Stop only the exact process created by this task; no process-name or port based kill.
$taskHandle=[Diagnostics.Process]::GetProcessById(105804)
# CIM datetime stores microseconds; .NET FILETIME also contains 100 ns digits.
# Remove only the sub-microsecond digit, matching CIM's documented representation.
$taskHandleTicks=$taskHandle.StartTime.ToUniversalTime().Ticks
if(($taskHandleTicks-($taskHandleTicks%10)) -ne $taskRecorded.Ticks){throw 'Prozessidentität unmittelbar vor Stop geändert'}
$taskHandle.Kill();if(!$taskHandle.WaitForExit(5000)){throw 'Eigener Prozess hat Stop nicht bestätigt; kein zweiter Stop oder Start'}
if(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue){throw 'Port nach eigenem Stop nicht frei; kein weiterer Prozessstop'}
$taskReport.processesStopped=1;$taskReport.status='OWN_HTTP_STOP_VERIFIED'
$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskReportPath -Encoding utf8
if((& $taskHash $taskManifestPath) -ne $taskPrep.manifestBeforeSha256){throw 'Manifest nach Preflight verändert'}
Copy-Item -LiteralPath $taskPrep.stagedManifest -Destination $taskManifestPath -ErrorAction Stop
if((& $taskHash $taskManifestPath) -ne $taskPrep.stagedManifestSha256){throw 'Manifestkopie nicht bestätigt'}
$taskReport.selected=$true;$taskReport.status='SEND_BANK_RELEASE_SELECTED'
$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskReportPath -Encoding utf8
& (Join-Path $taskRoot 'install-current-release.ps1') -CheckOnly
& (Join-Path $taskRoot 'install-current-release.ps1')
& (Join-Path $taskRoot 'start-current-release.ps1')
$taskReport.status='SEND_BANK_PROMOTION_INSTALLED_HTTP_STARTED_NATIVE_NOT_CONNECTED'
$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskReportPath -Encoding utf8
$taskReport|ConvertTo-Json -Compress
