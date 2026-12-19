[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
if(!(Get-BitwigProcessPresence).closedVerified){throw 'Bitwig nicht geschlossen; eigener Server bleibt aktiv'}
$taskSaved=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\OWN_PROJECT_SAVE_QUIT_BEFORE_SSE_DRAIN.json') -Raw|ConvertFrom-Json
if(!$taskSaved.quit.executed -or $taskSaved.modifiedAfter -ne $false -or $taskSaved.unknownExecution -or $taskSaved.session.unresolvedRequests -ne 0){throw 'Eigene Projekt-Sicherung/Quit nicht bestätigt'}
$taskStart=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Raw|ConvertFrom-Json
$taskRelease=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE.json') -Raw|ConvertFrom-Json
if($taskStart.buildId -ne $taskRelease.buildId){throw 'Serverstart und alte Auswahl verschieden'}
$taskProcess=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskStart.pid) -ErrorAction Stop
$taskWrapper=Join-Path $taskRoot 'scripts\start-current-release.mjs'
if(!$taskProcess -or $taskProcess.ExecutablePath -ne 'C:\Program Files\nodejs\node.exe' -or $taskProcess.CommandLine -notmatch [regex]::Escape($taskWrapper) -or $taskProcess.CommandLine -match '(?i)token|password|secret'){throw 'Eigener Server nicht eindeutig identifiziert'}
$taskPorts=@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in @(8875,8876))
if($taskPorts.Count -ne 1 -or $taskPorts[0].LocalPort -ne 8875 -or $taskPorts[0].OwningProcess -ne $taskStart.pid -or $taskPorts[0].LocalAddress -ne '127.0.0.1'){throw 'Listeneridentität abweichend'}
$taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 5
$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 5
if(!$taskHealth.ok -or $taskHealth.bitwigConnected -or $taskHealth.pendingCommands -ne 0 -or $taskVersion.buildId -ne $taskRelease.buildId){throw 'Eigener Server nicht ruhig/passend'}
$taskJournal=Join-Path $taskRoot 'docs\OWN_HTTP_STOP_BEFORE_SSE_DRAIN.json';if(Test-Path -LiteralPath $taskJournal){throw 'Stopbeleg existiert bereits; keine Wiederholung'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OWN_HTTP_IDENTITY_AND_IDLE_PREFLIGHT_PASS';pid=$taskStart.pid;creationDate=$taskProcess.CreationDate;buildId=$taskRelease.buildId;bitwigClosedVerified=$true;pendingCommands=0;processesStopped=0;securityChanged=$false}
$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskJournal -Encoding utf8
$taskAgain=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskStart.pid) -ErrorAction Stop
if(!$taskAgain -or $taskAgain.CreationDate -ne $taskProcess.CreationDate -or $taskAgain.ExecutablePath -ne $taskProcess.ExecutablePath -or $taskAgain.CommandLine -ne $taskProcess.CommandLine -or !(Get-BitwigProcessPresence).closedVerified){throw 'Prozess unmittelbar vor Stop geändert'}
Stop-Process -Id $taskStart.pid -ErrorAction Stop
Wait-Process -Id $taskStart.pid -Timeout 10 -ErrorAction SilentlyContinue
if(Get-Process -Id $taskStart.pid -ErrorAction SilentlyContinue){throw 'Eigener Server nicht beendet'}
if(@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in @(8875,8876)).Count){throw 'Ports nach Stop nicht frei'}
$taskReport.status='ONLY_IDENTIFIED_OWN_HTTP_STOPPED_PORTS_FREE';$taskReport.processesStopped=1;$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskJournal -Encoding utf8
$taskReport|ConvertTo-Json -Compress
