[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskExpectedBuild='91e6f45f20c24423e651ee43737e636f8e7ce1adbd458b9e38d09827a1cb10df'
$taskExpectedHash='AEDCBF6811DEF2018BCE600B07A0636BD1C4263B79C5ECD8814379494ED1F630'
if(Get-CimInstance Win32_Process -Filter 'ProcessId = 262196'){throw 'Der frühere Prozesshandle ist wieder vorhanden; kein Start.'}
if(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue){throw '8875 ist belegt; kein Start und kein Prozess wird beendet.'}
& (Join-Path $PSScriptRoot 'probe-scene-name-runtime.ps1') | Out-Null
$taskNative=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\SCENE_NAME_CURRENT_RUNTIME.json') -Raw|ConvertFrom-Json
if($taskNative.httpAvailable -or !$taskNative.nativeBridgeReadback -or $taskNative.nativeBuildId -ne $taskExpectedBuild -or $taskNative.projectName -ne 'New 1' -or $taskNative.playing -ne $false -or $taskNative.nativePending -ne 0){throw 'Frischer Native-/Projekt-/Pending-Abgleich verweigert Start.'}
foreach($taskArchive in @((Join-Path $taskRoot 'dist\Bitwig-API-MCP.bwextension'),'C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension')){if((Get-FileHash -LiteralPath $taskArchive -Algorithm SHA256).Hash -ne $taskExpectedHash){throw 'Konkrete91e6-Installation verändert; kein Start.'}}
$taskBuild=Get-Content -LiteralPath (Join-Path $taskRoot 'build-info.json') -Raw|ConvertFrom-Json
if($taskBuild.buildId -ne $taskExpectedBuild){throw 'Source-Build geändert; kein Start.'}
Push-Location $taskRoot
try{& node scripts/verify-source.mjs;if($LASTEXITCODE){throw 'SourceHash abweichend; kein Start.'}}finally{Pop-Location}
if(Get-CimInstance Win32_Process -Filter 'ProcessId = 262196'){throw 'Prozesszustand wechselte; kein Start.'}
if(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue){throw 'Listener erschien; kein Start.'}
$taskStamp=[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ')
$taskReportPath=Join-Path $taskRoot ('docs\HTTP_START_AFTER_TERMINAL_'+$taskStamp+'.json')
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PREPARED_AFTER_OLD_HANDLE_MISSING';userAuthorized=$true;oldPid=262196;oldProcessPresent=$false;newPid=$null;processesStopped=0;bitwigRestarted=$false;securityChanged=$false;buildId=$taskExpectedBuild}
$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskReportPath -Encoding utf8
$env:BITWIG_MCP_PORT='8875'
$taskProcess=Start-Process -FilePath 'C:\Program Files\nodejs\node.exe' -ArgumentList 'src/server.mjs' -WorkingDirectory $taskRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskRoot ('logs\server-91e6-'+$taskStamp+'.out.log')) -RedirectStandardError (Join-Path $taskRoot ('logs\server-91e6-'+$taskStamp+'.err.log'))
$taskReport.newPid=$taskProcess.Id;$taskReport.status='STARTED_NOT_VERIFIED';$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskReportPath -Encoding utf8
$taskProcess.Id|Set-Content -LiteralPath (Join-Path $taskRoot 'logs\server.pid')
$taskUntil=[DateTime]::UtcNow.AddSeconds(12);$taskHealth=$null
do{try{$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -TimeoutSec 1}catch{$taskHealth=$null};if($taskHealth -and $taskHealth.bitwigConnected -and $taskHealth.buildMatches){break};Start-Sleep -Milliseconds 200}while([DateTime]::UtcNow -lt $taskUntil)
if(!$taskHealth -or !$taskHealth.bitwigConnected -or !$taskHealth.buildMatches -or $taskHealth.state.buildId -ne $taskExpectedBuild){throw ('Server gestartet; Abgleich offen. Nicht erneut starten. Bericht: '+$taskReportPath)}
$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version'
$taskListener=@(Get-NetTCPConnection -State Listen -LocalPort 8875)
if($taskVersion.buildId -ne $taskExpectedBuild -or $taskListener.Count -ne 1 -or $taskListener[0].OwningProcess -ne $taskProcess.Id -or $taskListener[0].LocalAddress -ne '127.0.0.1'){throw 'Eigene Server-/Listeneridentität nicht bestätigt; keine weitere Prozessaktion.'}
$taskReport.status='OWN_HTTP_NATIVE_BUILD_AND_LISTENER_VERIFIED';$taskReport.verifiedAt=[DateTime]::UtcNow.ToString('o');$taskReport.httpBuildId=$taskVersion.buildId;$taskReport.nativeBuildId=$taskHealth.state.buildId;$taskReport.projectName=$taskHealth.state.projectName;$taskReport.pendingHttp=$taskHealth.pendingCommands;$taskReport.pendingNative=$taskHealth.state.pendingCommands;$taskReport|ConvertTo-Json|Set-Content -LiteralPath $taskReportPath -Encoding utf8
$taskReport|ConvertTo-Json
