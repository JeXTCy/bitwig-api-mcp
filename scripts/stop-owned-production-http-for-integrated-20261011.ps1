$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
if(!(Get-BitwigProcessPresence).closedVerified){throw 'Bitwig läuft; kein Releasewechsel'}
$taskStart=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Raw|ConvertFrom-Json
$taskOwnPid=[int]$taskStart.pid
if($taskOwnPid -ne 156788){throw 'Eigener HTTP-Prozessbeleg geändert'}
$taskExpected='"C:\Program Files\nodejs\node.exe" "C:\Users\JeXTCy-Razer\source\bitwig-api-mcp\scripts\start-current-release.mjs"'
$taskP=Get-CimInstance Win32_Process -Filter "ProcessId = $taskOwnPid" -ErrorAction Stop
if(!$taskP){throw 'Eigener Prozess fehlt; nicht neu starten ohne Zustandsprüfung'}
# ConvertFrom-Json in this PowerShell returns DateTime for ISO timestamps.
# Parsing its culture-dependent ToString again would silently lose the UTC tag.
$taskDocUtc=if($taskStart.timestamp -is [DateTime]){$taskStart.timestamp.ToUniversalTime()}else{[DateTimeOffset]::Parse([string]$taskStart.timestamp).UtcDateTime}
$taskAge=($taskP.CreationDate.ToUniversalTime()-$taskDocUtc).TotalSeconds
if($taskP.CommandLine -cne $taskExpected -or $taskP.ExecutablePath -cne 'C:\Program Files\nodejs\node.exe' -or $taskAge -lt 0 -or $taskAge -gt 10){throw 'Eigene Prozessidentität nicht bestätigt'}
$taskPorts=@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object LocalPort -in @(8875,8876))
if($taskPorts.Count -ne 1 -or $taskPorts[0].LocalPort -ne 8875 -or $taskPorts[0].OwningProcess -ne $taskOwnPid){throw 'Listenerbesitz abweichend'}
$taskH=Invoke-RestMethod 'http://127.0.0.1:8875/health' -TimeoutSec 3
$taskD=Invoke-RestMethod 'http://127.0.0.1:8875/debug/state' -TimeoutSec 3
$taskV=Invoke-RestMethod 'http://127.0.0.1:8875/version' -TimeoutSec 3
if($taskH.bitwigConnected -or $taskH.pendingCommands -ne 0 -or $taskD.queues.bridgeAwaitingResponses -ne 0 -or $taskV.buildId -ne 'cad924ed036c0c039c8534bdd53bf7dd21f67d37056a5195dc66b1a46f2fbdce'){throw 'Eigener Server nicht im bestätigten Ruhezustand'}
$taskJournal=Join-Path $taskRoot 'docs\PRODUCTION_OWN_HTTP_STOP_INTEGRATED_20261011.json'
if(Test-Path -LiteralPath $taskJournal){throw 'Stoppjournal existiert bereits; aktuellen Zustand lesen'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OWN_INTEGRATED_HTTP_STOP_PREFLIGHT_PASS';pid=$taskOwnPid;identityVerified=$true;creationUtc=$taskP.CreationDate.ToUniversalTime().ToString('o');pendingCommands=0;historicalUnknownJournalsPreserved=$true;foreignProcessesStopped=0}
$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskJournal -Encoding utf8
$taskFresh=Get-CimInstance Win32_Process -Filter "ProcessId = $taskOwnPid"
if($taskFresh.CreationDate -ne $taskP.CreationDate -or $taskFresh.CommandLine -cne $taskExpected){throw 'Prozess geändert'}
Stop-Process -Id $taskOwnPid -ErrorAction Stop
Wait-Process -Id $taskOwnPid -Timeout 10 -ErrorAction SilentlyContinue
if(Get-Process -Id $taskOwnPid -ErrorAction SilentlyContinue){throw 'Eigener Server noch aktiv'}
$taskReport.status='OWN_HTTP_STOPPED_VERIFIED';$taskReport.ownProcessesStopped=1
$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskJournal -Encoding utf8
$taskReport|ConvertTo-Json -Compress
