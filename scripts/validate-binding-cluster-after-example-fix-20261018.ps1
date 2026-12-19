param([switch]$ReviewedContractFollowup)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskOriginal=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/BINDING_CLUSTER_FULL_BUILD_STATUS_20261018.json') -Raw | ConvertFrom-Json
$taskLogText=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/BINDING_CLUSTER_FULL_BUILD_20261018.log') -Raw
if(!$taskOriginal.finishedAt -or $taskOriginal.exitCode -ne 1){throw 'Inspect original full build terminal result before any follow-up'}
if($taskLogText -notmatch 'ℹ fail 2(?:\r?\n)' -or $taskLogText -notmatch 'all248 current documented calls' -or $taskLogText -notmatch '249 !== 248' -or $taskLogText -notmatch 'real SDK preserves audited historical151-tool compatibility'){throw 'Original failure set is not the two reviewed test contract expectations'}
$taskSuffix=if($ReviewedContractFollowup){'_FINAL'}else{''}
$taskStatusPath=Join-Path $taskRoot ('docs/BINDING_CLUSTER_POST_FIX_VALIDATION'+$taskSuffix+'_STATUS_20261018.json')
if(Test-Path -LiteralPath $taskStatusPath){throw 'Exclusive follow-up evidence already exists; inspect its actual handle'}
$taskState=[ordered]@{startedAt=[DateTime]::UtcNow.ToString('o');status='TEST_CONTRACT_EXPECTATION_FIX_AND_NODE_VALIDATION_RUNNING';processId=$PID;originalBuildExitCode=1;originalFailures=@('obsolete documented example count: 248 expected, 249 actual','historical151-tool projection omitted the explicitly optional strict-default launcher reader selector');newFullJavaBuildRun=$false;targetedTestExitCode=$null;fullNodeExitCode=$null;sourceVerifyExitCode=$null;finishedAt=$null;exitCode=$null;installed=$false;nativeVerified=$false;fullGoalComplete=$false;secondBrainSynced=$false}
function Save-TaskPostFixState {$taskState | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $taskStatusPath -Encoding utf8}
Save-TaskPostFixState
try {
 Push-Location $taskRoot
 try{if(!$ReviewedContractFollowup){& node scripts/fix-binding-cluster-example-expectation-20261018.mjs;if($LASTEXITCODE){throw 'Exact test-only expectation correction failed'}}else{$taskState.previousTargetedFailure='Original narrow launcher-only projection still rejected the three separately reviewed duration-neighbor disclosure changes; first follow-up exit1 and source preserved.';Save-TaskPostFixState}}finally{Pop-Location}
 Push-Location $taskDev
 try{
  & node --test test/error-contract-http.test.mjs test/track-bank-window-foundation.test.mjs test/launcher-reader-contract-compatibility.test.mjs *>&1 | Tee-Object -FilePath (Join-Path $taskRoot ('docs/BINDING_CLUSTER_EXAMPLE_TARGETED_TESTS'+$taskSuffix+'_20261018.log'))
  $taskState.targetedTestExitCode=$LASTEXITCODE;Save-TaskPostFixState
  if($LASTEXITCODE){throw 'Documented example targeted regression failed'}
  & node --check test/error-contract-http.test.mjs
  if($LASTEXITCODE){throw 'Changed test syntax failed'}
  & npm.cmd test *>&1 | Tee-Object -FilePath (Join-Path $taskRoot ('docs/BINDING_CLUSTER_POST_FIX_FULL_NODE'+$taskSuffix+'_20261018.log'))
  $taskState.fullNodeExitCode=$LASTEXITCODE;Save-TaskPostFixState
  if($LASTEXITCODE){throw 'Fresh full Node suite failed'}
  & node scripts/verify-source.mjs *>&1 | Tee-Object -FilePath (Join-Path $taskRoot ('docs/BINDING_CLUSTER_POST_FIX_SOURCE_VERIFY'+$taskSuffix+'_20261018.log'))
  $taskState.sourceVerifyExitCode=$LASTEXITCODE;Save-TaskPostFixState
  if($LASTEXITCODE){throw 'Source changed after candidate compilation'}
 }finally{Pop-Location}
 $taskState.status='ALL_REQUIRED_CHECKS_PASSED_ORIGINAL_FULL_BUILD_FAILURE_PRESERVED_REQUIRES_ARTIFACT_AUDIT'
 $taskState.exitCode=0
}catch{
 $taskState.status='POST_FIX_VALIDATION_FAILED_REQUIRES_DIAGNOSIS'
 $taskState.exitCode=1
 $taskState.error=[string]$_.Exception.Message
 throw
}finally{$taskState.finishedAt=[DateTime]::UtcNow.ToString('o');Save-TaskPostFixState}
