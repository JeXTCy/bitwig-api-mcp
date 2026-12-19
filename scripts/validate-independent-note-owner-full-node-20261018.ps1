$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskStatusFile=Join-Path $taskRoot 'docs/INDEPENDENT_NOTE_OWNER_FULL_NODE_STATUS_20261018.json'
if(Test-Path -LiteralPath $taskStatusFile){throw 'Full validation already recorded; inspect its live handle or terminal result before any rerun'}
$taskStatus=[ordered]@{startedAt=[DateTime]::UtcNow.ToString('o');status='RUNNING';processId=$PID;log='docs/INDEPENDENT_NOTE_OWNER_FULL_NODE_20261018.log';exitCode=$null;nativeBitwigVerified=$false;bitwigActions=0;extensionBuilt=$false;installed=$false}
$taskStatus | ConvertTo-Json | Set-Content -LiteralPath $taskStatusFile -Encoding utf8
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskPreviousClasspath=$env:BITWIG_CLIP_TEST_CLASSPATH
try{
 $env:BITWIG_CLIP_TEST_CLASSPATH=(Join-Path $taskRoot 'builds/independent-note-owner-overlay-20261018')+';'+$taskRuntime.classpath
 Push-Location $taskDev
 try{& npm.cmd test *> (Join-Path $taskRoot $taskStatus.log);$taskCode=$LASTEXITCODE}finally{Pop-Location}
 $taskStatus.exitCode=$taskCode;$taskStatus.status=if($taskCode -eq 0){'COMPLETE_PASS'}else{'COMPLETE_FAIL_REQUIRES_DIAGNOSIS'}
}catch{$taskStatus.status='VALIDATION_WRAPPER_FAILED';$taskStatus.exitCode=1;throw}
finally{
 $env:BITWIG_CLIP_TEST_CLASSPATH=$taskPreviousClasspath
 $taskStatus.finishedAt=[DateTime]::UtcNow.ToString('o');$taskStatus | ConvertTo-Json | Set-Content -LiteralPath $taskStatusFile -Encoding utf8
}
Write-Output ($taskStatus | ConvertTo-Json -Compress)
exit $taskStatus.exitCode
