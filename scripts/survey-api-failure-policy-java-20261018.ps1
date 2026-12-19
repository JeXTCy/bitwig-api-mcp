$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskStatus=Join-Path $taskRoot 'docs/API_FAILURE_POLICY_JAVA_SURVEY_STATUS_20261018.json'
if(Test-Path -LiteralPath $taskStatus){throw 'Existing survey status; inspect process/result before any rerun'}
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/API_FAILURE_POLICY_JAVA_SURVEY_RUNTIME_20261018.json') -Raw | ConvertFrom-Json
$taskCommands=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/API_FAILURE_POLICY_JAVA_SURVEY_COMMANDS_20261018.json') -Raw | ConvertFrom-Json
$taskState=[ordered]@{startedAt=[DateTime]::UtcNow.ToString('o');processId=$PID;status='RUNNING';completed=0;total=$taskCommands.Count;results=@();fullBuildRepeated=$false;recompiled=$false;nativeVerified=$false}
$taskState | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath $taskStatus -Encoding utf8
Push-Location (Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010')
try{
 foreach($taskCommand in $taskCommands){
  $taskName=($taskCommand.main -split '\.')[-1]
  $taskLog=Join-Path $taskRoot ('docs/API_FAILURE_POLICY_JAVA_SURVEY_'+$taskName+'_20261018.log')
  $taskArgs=@($taskCommand.args)
  & $taskRuntime.java -classpath $taskRuntime.classpath $taskCommand.main @taskArgs *> $taskLog
  $taskExit=$LASTEXITCODE
  $taskState.results+=@{main=$taskCommand.main;exitCode=$taskExit;log=$taskLog};$taskState.completed++
  $taskState | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath $taskStatus -Encoding utf8
 }
 $taskFailures=@($taskState.results | Where-Object exitCode -ne 0)
 $taskState.status=if($taskFailures.Count){'COMPLETE_FAILURES_COLLECTED'}else{'COMPLETE_PASS'}
 $taskState.failed=$taskFailures.Count
}finally{Pop-Location;$taskState.finishedAt=[DateTime]::UtcNow.ToString('o');$taskState | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath $taskStatus -Encoding utf8}
[pscustomobject]@{status=$taskState.status;completed=$taskState.completed;failed=$taskState.failed;recompiled=$false;fullBuildRepeated=$false} | ConvertTo-Json -Compress
