[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $taskRoot 'scripts\current-release-common.ps1')
$taskRelease=Get-CheckedCurrentRelease
if((Get-CurrentReleaseInstalledHash $taskRelease.extensionDestination) -ne $taskRelease.archiveSha256){throw 'Installiertes Archiv entspricht nicht aktuellem Release'}
$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -TimeoutSec 3
$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -TimeoutSec 3
if($taskVersion.buildId -ne $taskRelease.buildId -or $taskHealth.pendingCommands -ne 0){throw 'Vorheriger HTTP-Build oder Queue nicht bestätigt'}
$taskCheck=Join-Path $taskRoot ('checks\native-network-sockets-'+[Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $taskCheck|Out-Null
$taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin'
$taskCp=@($taskRelease.extensionDestination,'C:\Program Files\Bitwig Studio\bin\bitwig.jar','C:\Program Files\Bitwig Studio\bin\libs.jar','C:\Program Files\Bitwig Studio\bin') -join ';'
$taskSource=Join-Path $taskRoot 'checks\native-network-src\de\jextcy\bitwigmcp\NativeNetworkSocketTest.java'
& (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskCp -d $taskCheck $taskSource
if($LASTEXITCODE){throw 'Native Socket-Abnahme nicht kompiliert'}
$taskResult=Join-Path $taskCheck 'socket-results.json'
$taskLog=Join-Path $taskCheck 'socket-run.log'
& (Join-Path $taskJdk 'java.exe') -Xmx256m -classpath ($taskCheck+';'+$taskCp) de.jextcy.bitwigmcp.NativeNetworkSocketTest $taskRelease.extensionDestination $taskResult *> $taskLog
$taskExit=$LASTEXITCODE
Get-Content -LiteralPath $taskLog -Tail 15
if($taskExit){throw ('Native Socket-Abnahme fehlgeschlagen; unveränderten tatsächlichen Befund unter '+$taskLog+' lesen')}
$taskResults=Get-Content -Raw -LiteralPath $taskResult|ConvertFrom-Json
if($taskResults.status -ne 'INSTALLED_NATIVE_NETWORK_REAL_SOCKET_PASS' -or $taskResults.cases.Count -ne 6){throw 'Socket-Ergebnis nicht bestätigt'}
if((Get-CurrentReleaseInstalledHash $taskRelease.extensionDestination) -ne $taskRelease.archiveSha256){throw 'Installierte Extension während Test verändert'}
$taskAfterVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -TimeoutSec 3
$taskAfterHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -TimeoutSec 3
if($taskAfterVersion.buildId -ne $taskVersion.buildId -or $taskAfterHealth.pendingCommands -ne 0 -or $taskAfterHealth.bitwigConnected -ne $taskHealth.bitwigConnected){throw 'Eigene bestehende Runtime während Socket-Abnahme verändert'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='INSTALLED_NATIVE_NETWORK_REAL_SOCKET_PASS';buildId=$taskRelease.buildId;installedArchive=$taskRelease.extensionDestination;archiveSha256=$taskRelease.archiveSha256;testCompilationAgainstInstalledArchive=$true;productionFilesChanged=0;javaChecks=$taskResults.checks;realSocketCases=$taskResults.cases.Count;resultPath=$taskResult;resultSha256=(Get-FileHash -LiteralPath $taskResult).Hash.ToLowerInvariant();logPath=$taskLog;logSha256=(Get-FileHash -LiteralPath $taskLog).Hash.ToLowerInvariant();testSource=$taskSource;testSourceSha256=(Get-FileHash -LiteralPath $taskSource).Hash.ToLowerInvariant();realSockets=$true;serviceMocked=$false;controllerDispatchCalls=0;nativeBitwigWrites=0;existingHttpUnchanged=$true;ephemeralListenersClosedAndRebound=$true;networkThreadsTerminated=$true;nativeFrameLimitUnit='UTF16_CHARACTERS';commandQueueCapacity=64;outputQueueCapacity=256;bitwigConnected=[bool]$taskAfterHealth.bitwigConnected;audioImpactVerified=$false;fullGoalComplete=$false;scope='Actual installed native Network class on isolated real ephemeral loopback sockets; FIFO/UTF8/framing/overflow/slow reader/disconnect/reconnect/thread cleanup. No ControllerHost or Extension.execute, native DAW state, audio impact, end-to-end timing or full section45 proof.'}
$taskReport|ConvertTo-Json -Depth 6|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\NATIVE_NETWORK_REAL_SOCKET_VERIFICATION.json') -Encoding utf8
$taskReport|ConvertTo-Json -Depth 6 -Compress
