$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/API_FAILURE_POLICY_CORRECTED_TARGET_RUNTIME_20261018.json') -Raw | ConvertFrom-Json
$taskSurvey=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/API_FAILURE_POLICY_JAVA_SURVEY_STATUS_20261018.json') -Raw | ConvertFrom-Json
$taskCommands=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/API_FAILURE_POLICY_JAVA_SURVEY_COMMANDS_20261018.json') -Raw | ConvertFrom-Json
$taskTargets=@(@{main='de.jextcy.bitwigmcp.ApiInventory';args=@('docs/api-inventory.json')})
foreach($taskResult in $taskSurvey.results | Where-Object exitCode -ne 0){$taskTargets+=@($taskCommands | Where-Object main -eq $taskResult.main)}
$taskTargets+=@{main='de.jextcy.bitwigmcp.ApiFailurePolicyTest';args=@('docs/api-failure-policy-fixtures.json')}
$taskLog=Join-Path $taskRoot 'docs/API_FAILURE_POLICY_CORRECTED_TARGETED_20261018.log'
$taskStatus=Join-Path $taskRoot 'docs/API_FAILURE_POLICY_CORRECTED_TARGETED_STATUS_20261018.json'
if(Test-Path -LiteralPath $taskStatus){throw 'Corrected target status exists; inspect before any restart'}
$taskState=[ordered]@{startedAt=[DateTime]::UtcNow.ToString('o');processId=$PID;status='RUNNING';completed=0;total=$taskTargets.Count;results=@();fullBuildRepeated=$false;nativeVerified=$false}
$taskState | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath $taskStatus -Encoding utf8
Push-Location (Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010')
try{
 foreach($taskTarget in $taskTargets){
  $taskArgs=@($taskTarget.args)
  & $taskRuntime.java -classpath $taskRuntime.classpath $taskTarget.main @taskArgs *>> $taskLog
  $taskExit=$LASTEXITCODE
  $taskState.results+=@{main=$taskTarget.main;exitCode=$taskExit};$taskState.completed++
  $taskState | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath $taskStatus -Encoding utf8
 }
 $taskFailed=@($taskState.results | Where-Object exitCode -ne 0).Count
 $taskState.status=if($taskFailed){'COMPLETE_FAIL'}else{'COMPLETE_PASS'};$taskState.failed=$taskFailed
}finally{Pop-Location;$taskState.finishedAt=[DateTime]::UtcNow.ToString('o');$taskState | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath $taskStatus -Encoding utf8}
[pscustomobject]@{status=$taskState.status;completed=$taskState.completed;failed=$taskState.failed;nativeVerified=$false} | ConvertTo-Json -Compress
if($taskState.failed){exit 1}
