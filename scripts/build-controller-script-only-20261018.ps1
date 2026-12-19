$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskStatusPath=Join-Path $taskRoot 'docs/CONTROLLER_SCRIPT_ONLY_BUILD_STATUS_20261018.json'
if(Test-Path -LiteralPath $taskStatusPath){throw 'Build status exists; inspect its live process or terminal result before a new build'}
$taskState=[ordered]@{startedAt=[DateTime]::UtcNow.ToString('o');status='RUNNING';processId=$PID;log='docs/CONTROLLER_SCRIPT_ONLY_FULL_BUILD_20261018.log';exitCode=$null;installed=$false;bitwigRestarted=$false;nativeVerified=$false;secondBrainSynced=$false;fullGoalComplete=$false;userDecision='KEEP_OPEN_OFFLINE_ONLY'}
$taskState | ConvertTo-Json | Set-Content -LiteralPath $taskStatusPath -Encoding utf8
try{
 & (Join-Path $taskDev 'build.ps1') *> (Join-Path $taskRoot $taskState.log)
 $taskState.exitCode=$LASTEXITCODE
 if($LASTEXITCODE){throw 'Bundled build returned nonzero'}
 $taskState.status='COMPLETE_PASS'
}catch{$taskState.status='COMPLETE_FAIL_REQUIRES_DIAGNOSIS';$taskState.exitCode=1;$taskState.error=$_.Exception.Message}
finally{$taskState.finishedAt=[DateTime]::UtcNow.ToString('o');$taskState | ConvertTo-Json | Set-Content -LiteralPath $taskStatusPath -Encoding utf8}
Write-Output ($taskState | ConvertTo-Json -Compress)
exit $taskState.exitCode
