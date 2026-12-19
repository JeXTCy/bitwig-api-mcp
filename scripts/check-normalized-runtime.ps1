[CmdletBinding()]
param([string]$ReportPath='docs\NORMALIZED_INVOCATIONS_RUNTIME_INVENTORY.json')
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskOld=@(Get-CimInstance Win32_Process -Filter 'ProcessId=36876')
 $taskBitwig=@(Get-CimInstance Win32_Process -Filter "Name='BitwigStudioApp.exe' OR Name='BitwigStudio.exe'")
 $taskServers=@(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {$_.CommandLine -match 'src[\\/]server\.mjs'})
 $taskListeners=@(Get-NetTCPConnection -LocalPort 8875,8876 -State Listen -ErrorAction SilentlyContinue)
 $taskHttp=$false
 try{$taskHealth=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/health' -TimeoutSec 3;$taskHttp=$true}catch{}
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status=if(!$taskOld.Count -and !$taskBitwig.Count -and !$taskServers.Count -and !$taskListeners.Count -and !$taskHttp){'BITWIG_AND_OWN_HTTP_ABSENT_VERIFIED'}else{'RUNTIME_INVENTORY_RECORDED'};previousOwnPid=36876;previousOwnPidPresent=[bool]$taskOld.Count;bitwigProcesses=@($taskBitwig|Select-Object ProcessId,Name,CreationDate);possibleOwnServers=@($taskServers|Select-Object ProcessId,CreationDate);listeners=@($taskListeners|Select-Object LocalAddress,LocalPort,OwningProcess);httpAvailable=$taskHttp;loadedBuildId=if($taskHttp){$taskHealth.state.buildId}else{$null};projectName=if($taskHttp){$taskHealth.state.projectName}else{$null};currentProjectStateVerified=$false;terminationCause='UNKNOWN';processesStarted=0;processesStopped=0;mutationsIssued=0;securityChanged=$false}
 $taskResolved=[IO.Path]::GetFullPath((Join-Path (Get-Location) $ReportPath))
 $taskWorkspace=[IO.Path]::GetFullPath((Get-Location).Path)+[IO.Path]::DirectorySeparatorChar
 if(!$taskResolved.StartsWith($taskWorkspace,[StringComparison]::OrdinalIgnoreCase)){throw 'Berichtspfad muss im Projekt liegen'}
 $taskReport | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $taskResolved -Encoding utf8
 $taskReport | ConvertTo-Json -Depth 5 -Compress
}finally{Pop-Location}
