$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskOldPid=43860
$taskBuildId='91e6f45f20c24423e651ee43737e636f8e7ce1adbd458b9e38d09827a1cb10df'
$taskArchiveHash='AEDCBF6811DEF2018BCE600B07A0636BD1C4263B79C5ECD8814379494ED1F630'
if(Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskOldPid)){throw 'Eigener bisheriger Handle noch vorhanden; kein zweiter Server.'}
if(Get-NetTCPConnection -LocalPort 8875 -State Listen -ErrorAction SilentlyContinue){throw '8875 belegt; kein Start und kein Stop.'}
if(Get-CimInstance Win32_Process -Filter "Name='node.exe'"|Where-Object {$_.CommandLine -match 'src[\\/]server\.mjs'}){throw 'Weiterer möglicher Serverprozess vorhanden; kein Start.'}
& (Join-Path $PSScriptRoot 'probe-scene-name-runtime.ps1')|Out-Null
$taskNative=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\SCENE_NAME_CURRENT_RUNTIME.json') -Raw|ConvertFrom-Json
if($taskNative.httpAvailable -or !$taskNative.nativeBridgeReadback -or $taskNative.nativeBuildId -ne $taskBuildId -or $taskNative.projectName -ne 'New 1' -or $taskNative.playing -ne $false -or $taskNative.nativePending -ne 0){throw 'Native-/Projekt-/Pending-Prüfung verweigert Start.'}
foreach($taskPath in @((Join-Path $taskRoot 'dist\Bitwig-API-MCP.bwextension'),'C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension')){if((Get-FileHash -LiteralPath $taskPath -Algorithm SHA256).Hash -ne $taskArchiveHash){throw '91e6-Archiv oder Installation geändert; kein Start.'}}
Set-Location -LiteralPath $taskRoot
& 'C:\Program Files\nodejs\node.exe' scripts/verify-source.mjs
if($LASTEXITCODE){throw 'Quellhashprüfung nicht bestanden.'}
if(Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskOldPid)){throw 'Prozess erschien während Vorbereitung; kein Start.'}
if(Get-NetTCPConnection -LocalPort 8875 -State Listen -ErrorAction SilentlyContinue){throw 'Listener erschien während Vorbereitung; kein Start.'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='TRACKED_FOREGROUND_START_GUARDS_PASSED';oldPid=$taskOldPid;oldProcessPresent=$false;buildId=$taskBuildId;projectName=$taskNative.projectName;nativePending=$taskNative.nativePending;processesStopped=0;bitwigRestarted=$false;securityChanged=$false;previousProcessTerminationCause='UNKNOWN';previousErrorLogBytes=0;requiresIndependentListenerAndBuildReadback=$true}
$taskReport|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\OWN_TRACKED_HTTP_START_PREPARATION.json') -Encoding utf8
$env:BITWIG_MCP_PORT='8875'
Write-Output 'Start nur nach fehlendem eigenen Handle und freiem Port; Server läuft im nachverfolgbaren Exec-Handle.'
& 'C:\Program Files\nodejs\node.exe' src/server.mjs
exit $LASTEXITCODE
