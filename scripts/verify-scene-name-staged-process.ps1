$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskStarted=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\HTTP_START_AFTER_TERMINAL_20261005T083446288Z.json') -Raw|ConvertFrom-Json
$taskProcess=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskStarted.newPid)
$taskExpectedCommand='"C:\Program Files\nodejs\node.exe" src/server.mjs'
if(!$taskProcess -or $taskProcess.Name -ne 'node.exe' -or $taskProcess.ExecutablePath -ne 'C:\Program Files\nodejs\node.exe' -or $taskProcess.CommandLine -cne $taskExpectedCommand){throw 'Eigener HTTP-Prozess stimmt nicht mit dem gestarteten Server überein.'}
$taskCreated=$taskProcess.CreationDate.ToUniversalTime()
$taskRecordedUtc=if($taskStarted.timestamp -is [DateTime]){$taskStarted.timestamp.ToUniversalTime()}else{[DateTimeOffset]::Parse($taskStarted.timestamp,[Globalization.CultureInfo]::InvariantCulture).UtcDateTime}
if([Math]::Abs(($taskCreated-$taskRecordedUtc).TotalSeconds) -gt 2){throw 'Prozessstartzeit passt nicht zum eigenen Startnachweis.'}
$taskListeners=@(Get-NetTCPConnection -LocalPort 8875 -State Listen)
if($taskListeners.Count -ne 1 -or $taskListeners[0].OwningProcess -ne $taskStarted.newPid -or $taskListeners[0].LocalAddress -ne '127.0.0.1'){throw 'Loopback-Listener gehört nicht ausschließlich zum eigenen HTTP-Prozess.'}
$taskTokens=$null;$taskErrors=$null
[System.Management.Automation.Language.Parser]::ParseFile((Join-Path $taskRoot 'scripts\apply-scene-name-package.ps1'),[ref]$taskTokens,[ref]$taskErrors)|Out-Null
if($taskErrors.Count){throw 'Manuelles Kopierskript hat Parserfehler.'}
$taskScriptHash=(Get-FileHash -LiteralPath (Join-Path $taskRoot 'scripts\apply-scene-name-package.ps1') -Algorithm SHA256).Hash.ToLowerInvariant()
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OWN_HTTP_PROCESS_AND_MANUAL_SCRIPT_SYNTAX_PASS';pid=$taskStarted.newPid;creationTimeUtc=$taskCreated.ToString('o');executable=$taskProcess.ExecutablePath;commandLine=$taskProcess.CommandLine;listener='127.0.0.1:8875';manualScriptSha256=$taskScriptHash;manualScriptExecuted=$false;processesStopped=0;securityChanged=$false}
$taskReport|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\SCENE_NAME_STAGED_PROCESS_VERIFICATION.json') -Encoding utf8
Write-Output 'Eigener Prozess, Startzeit, Loopback-Listener und manuelle Skriptsyntax geprüft; nichts kopiert.'
