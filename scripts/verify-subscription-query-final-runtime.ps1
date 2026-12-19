[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
Push-Location $taskRoot
try{
 $taskRelease=Get-Content docs/CURRENT_RELEASE.json -Raw|ConvertFrom-Json
 $taskStart=Get-Content docs/CURRENT_RELEASE_HTTP_START.json -Raw|ConvertFrom-Json
 $taskNative=Get-Content docs/SUBSCRIPTION_QUERY_NATIVE_CONTINUATION_RECHECK.json -Raw|ConvertFrom-Json
 if($taskNative.status -ne 'SUBSCRIPTION_QUERY_INDEPENDENT_FINAL_BASELINE_PASS' -or !$taskNative.ownSessionTerminated -or $taskNative.unresolvedRequests -ne 0){throw 'Independent continuation baseline incomplete'}
 & node scripts/check-current-release.mjs | Out-Null
 if($LASTEXITCODE){throw 'Current source/archive/doc pins failed'}
 $taskProcess=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskStart.pid)
 if(!$taskProcess -or $taskProcess.ExecutablePath -ne $taskStart.nodeExecutable -or $taskProcess.CreationDate.ToUniversalTime().Ticks -ne ([DateTimeOffset]$taskStart.processCreation).UtcDateTime.Ticks -or $taskProcess.CommandLine -cne '"C:\Program Files\nodejs\node.exe" src/server.mjs'){throw 'Own process identity changed'}
 $taskListeners=@(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue)
 if($taskListeners.Count -ne 1 -or $taskListeners[0].OwningProcess -ne $taskStart.pid -or $taskListeners[0].LocalAddress -ne '127.0.0.1'){throw 'Own loopback listener mismatch'}
 $taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
 $taskVersion=Invoke-RestMethod http://127.0.0.1:8875/version -Headers $taskHeaders -TimeoutSec 5
 $taskHealth=Invoke-RestMethod http://127.0.0.1:8875/health -Headers $taskHeaders -TimeoutSec 5
 if(!$taskHealth.bitwigConnected -or !$taskHealth.buildMatches -or $taskHealth.state.buildId -ne $taskRelease.buildId -or $taskVersion.buildId -ne $taskRelease.buildId -or $taskNative.buildId -ne $taskRelease.buildId -or $taskHealth.state.extensionInstanceId -ne $taskNative.extensionInstanceId -or $taskHealth.state.projectName -ne 'New 1' -or $taskHealth.state.playing -or $taskHealth.pendingCommands -ne 0 -or $taskHealth.state.pendingCommands -ne 0){throw 'Current native/runtime scope mismatch'}
 $taskHash=(Get-FileHash -LiteralPath $taskRelease.extensionDestination).Hash.ToLowerInvariant()
 if($taskHash -ne $taskRelease.archiveSha256){throw 'Installed hash mismatch'}
 $taskPreservation=Get-Content docs/NEW1_SUBSCRIPTION_QUERY_PRESERVATION.json -Raw|ConvertFrom-Json
 if((Get-FileHash -LiteralPath $taskPreservation.project).Hash.ToLowerInvariant() -ne $taskPreservation.sha256){throw 'Saved project hash changed'}
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SUBSCRIPTION_QUERY_FINAL_SOURCE_ARCHIVE_HTTP_NATIVE_AND_PRESERVATION_PASS';buildId=$taskRelease.buildId;extensionInstanceId=$taskNative.extensionInstanceId;pid=$taskStart.pid;processCreation=$taskStart.processCreation;nodeExecutable=$taskStart.nodeExecutable;commandLineVerified=$true;loopbackListenerVerified=$true;pendingCommands=0;archiveSha256=$taskHash;archiveBytes=(Get-Item -LiteralPath $taskRelease.extensionDestination).Length;projectSha256=$taskPreservation.sha256;independentContinuationBaseline='docs/SUBSCRIPTION_QUERY_NATIVE_CONTINUATION_RECHECK.json';dawMutations=0;securityChanged=$false;fullGoalComplete=$false}
 if(Test-Path docs/SUBSCRIPTION_QUERY_FINAL_RUNTIME_VERIFICATION.json){throw 'Final runtime evidence already exists; preserve before re-run'}
 $taskReport|ConvertTo-Json -Depth 6|Set-Content docs/SUBSCRIPTION_QUERY_FINAL_RUNTIME_VERIFICATION.json
 $taskReport|ConvertTo-Json -Depth 6 -Compress
}finally{Pop-Location}
