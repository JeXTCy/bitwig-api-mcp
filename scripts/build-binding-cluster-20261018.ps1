$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskStatusPath=Join-Path $taskRoot 'docs/BINDING_CLUSTER_FULL_BUILD_STATUS_20261018.json'
$taskLogPath=Join-Path $taskRoot 'docs/BINDING_CLUSTER_FULL_BUILD_20261018.log'
if((Test-Path -LiteralPath $taskStatusPath) -or (Test-Path -LiteralPath $taskLogPath)){throw 'Exclusive build evidence exists; inspect original run, do not restart blindly'}
$taskProof=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/BINDING_CLUSTER_PREBUILD_VERIFIED_20261018.json') -Raw | ConvertFrom-Json
$taskFallback=Join-Path $taskRoot 'builds/connection-stability-candidate-20261016-13a0428bfbd2/Bitwig-API-MCP.bwextension'
if((Get-FileHash -LiteralPath $taskFallback).Hash.ToLower() -ne $taskProof.installedArchiveSha256){throw 'Frozen fallback hash mismatch'}
$taskState=[ordered]@{startedAt=[DateTime]::UtcNow.ToString('o');status='FULL_BUILD_RUNNING';processId=$PID;expectedBuildId=$taskProof.expectedBuildId;log=$taskLogPath;exitCode=$null;finishedAt=$null;extensionInstalled=$false;bitwigRestarted=$false;secondBrainSynced=$false;fullGoalComplete=$false}
function Save-TaskBuildState {$taskState | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $taskStatusPath -Encoding utf8}
Save-TaskBuildState
try {
 & (Join-Path $taskDev 'build.ps1') *>&1 | Tee-Object -FilePath $taskLogPath
 if($LASTEXITCODE){throw 'Full build or test command failed'}
 $taskInfo=Get-Content -LiteralPath (Join-Path $taskDev 'build-info.json') -Raw | ConvertFrom-Json
 if($taskInfo.buildId -ne $taskProof.expectedBuildId){throw 'Built source identity differs from prebuild proof'}
 $taskState.status='FULL_BUILD_COMPLETED_CHECKS_PASSED_REQUIRES_ARTIFACT_AUDIT'
 $taskState.exitCode=0
} catch {
 $taskState.status='FULL_BUILD_FAILED_REQUIRES_DIAGNOSIS'
 $taskState.exitCode=1
 $taskState.error=[string]$_.Exception.Message
 throw
} finally {
 $taskState.finishedAt=[DateTime]::UtcNow.ToString('o')
 Save-TaskBuildState
}
