[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\current-release-common.ps1')
$taskRelease=Get-CheckedCurrentRelease
if((Get-CurrentReleaseInstalledHash $taskRelease.extensionDestination) -ne $taskRelease.archiveSha256){throw 'Aktueller Release noch nicht per Zielhash installiert; zuerst install-current-release.ps1'}
if(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue){throw 'Port 8875 ist belegt; kein vorhandener Prozess wird beendet'}
if($CheckOnly){Write-Output 'PINNED_RELEASE_START_PREFLIGHT_PASS_NO_PROCESS';return}
$taskLogDir=Join-Path $PSScriptRoot ('logs\current-release-'+[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ'))
New-Item -ItemType Directory -Path $taskLogDir -ErrorAction Stop|Out-Null
$taskNode=(Get-Command node.exe -ErrorAction Stop).Source
$taskOldPort=$env:BITWIG_MCP_PORT
try{$env:BITWIG_MCP_PORT='8875';$taskProcess=Start-Process -FilePath $taskNode -ArgumentList @('src/server.mjs') -WorkingDirectory $taskRelease.releaseDirectory -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskLogDir 'stdout.log') -RedirectStandardError (Join-Path $taskLogDir 'stderr.log')}finally{$env:BITWIG_MCP_PORT=$taskOldPort}
$taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
$taskVersion=$null;$taskHealth=$null
for($taskAttempt=0;$taskAttempt -lt 40;$taskAttempt++){
 Start-Sleep -Milliseconds 250
 if($taskProcess.HasExited){break}
 try{$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 1;$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 1;break}catch{}
}
$taskNativeProcess=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskProcess.Id)
$taskListener=Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue
$taskIdentity=$null -ne $taskNativeProcess -and $taskNativeProcess.ExecutablePath -eq $taskNode -and $taskNativeProcess.CommandLine -match 'src[\\/]server\.mjs' -and @($taskListener|Where-Object OwningProcess -eq $taskProcess.Id).Count -eq 1
$taskVerified=$taskIdentity -and $null -ne $taskVersion -and $taskVersion.buildId -eq $taskRelease.buildId
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status=if(!$taskVerified){'CURRENT_RELEASE_HTTP_START_NOT_VERIFIED'}elseif(!$taskHealth.bitwigConnected){'CURRENT_RELEASE_HTTP_VERIFIED_EXTENSION_NOT_CONNECTED'}elseif(!$taskHealth.buildMatches){'CURRENT_RELEASE_HTTP_VERIFIED_EXTENSION_BUILD_MISMATCH'}else{'CURRENT_RELEASE_HTTP_AND_BUILD_CONNECTED'};pid=$taskProcess.Id;processCreation=if($taskNativeProcess){$taskNativeProcess.CreationDate.ToUniversalTime().ToString('o')}else{$null};nodeExecutable=$taskNode;releaseDirectory=$taskRelease.releaseDirectory;expectedBuildId=$taskRelease.buildId;httpBuildId=if($taskVersion){$taskVersion.buildId}else{$null};identityVerified=$taskIdentity;httpVerified=$taskVerified;bitwigConnected=if($taskHealth){[bool]$taskHealth.bitwigConnected}else{$false};buildMatches=if($taskHealth){[bool]$taskHealth.buildMatches}else{$false};logDirectory=$taskLogDir;endpoint=$taskRelease.endpoint;processesStopped=0;bitwigStarted=$false;liveWriteVerified=$false;securityChanged=$false}
$taskReport|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $PSScriptRoot 'docs\CURRENT_RELEASE_HTTP_START.json') -Encoding utf8
$taskReport|ConvertTo-Json -Depth 5 -Compress
if(!$taskVerified){throw 'HTTP-Start nicht bestätigt; gestarteten Prozess nicht blind erneut starten. CURRENT_RELEASE_HTTP_START.json und eigenes Log prüfen'}
