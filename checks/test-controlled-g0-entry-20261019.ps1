[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDriver=Join-Path $taskRoot 'scripts/collect-controlled-g0-20261019.ps1'
$taskCases=[Collections.Generic.List[object]]::new()
$taskForbidden=0
function Get-CimInstance {$script:taskForbidden++;throw 'FORBIDDEN_OS_QUERY'}
function Get-NetTCPConnection {$script:taskForbidden++;throw 'FORBIDDEN_PORT_QUERY'}
function Invoke-RestMethod {$script:taskForbidden++;throw 'FORBIDDEN_HTTP'}
function Start-Process {$script:taskForbidden++;throw 'FORBIDDEN_PROCESS_START'}
function Stop-Process {$script:taskForbidden++;throw 'FORBIDDEN_PROCESS_STOP'}
function Copy-Item {$script:taskForbidden++;throw 'FORBIDDEN_COPY'}
$taskTokens=$null;$taskErrors=$null
[Management.Automation.Language.Parser]::ParseFile($taskDriver,[ref]$taskTokens,[ref]$taskErrors)|Out-Null
if(@($taskErrors).Count){throw 'G0 driver syntax invalid'}
$taskPlan=Join-Path $taskRoot 'docs/CONTROLLED_NATIVE_CC53B7_EXECUTED_READINESS_PLAN_20261019.json'
$taskPlanHash=(Get-FileHash -LiteralPath $taskPlan -Algorithm SHA256).Hash
$taskDefault=(& $taskDriver)|ConvertFrom-Json
if($taskDefault.status -cne 'G0_EXECUTABLE_SOURCE_BYTES_BOUND_NO_NATIVE_ACTION' -or $taskDefault.nativeCalls -ne 0 -or $taskDefault.entryRuntimeSourcesVerified -ne 5 -or $taskDefault.sdkAndAssessmentSourcesVerified -ne 97){throw 'Default G0 source check contract failed'}
$taskCases.Add(@{name='Actual default driver checks source files without native adapters';status='PASS'})
$taskWitness=Join-Path $taskRoot 'docs/CONTROLLED_NATIVE_CC53B7_TEST_OPEN_CONFIRMATION_20261019.json'
if(Test-Path -LiteralPath $taskWitness){throw 'Human-open witness exists; do not execute negative Collect fixture'}
$taskFailure=$null
try{& $taskDriver -Collect}catch{$taskFailure=$_.Exception.Message}
if(!$taskFailure -or !$taskFailure.StartsWith('G0_OWN_TEST_OPEN_WITNESS_REQUIRED_OR_INVALID_NO_NATIVE_ACTION',[StringComparison]::Ordinal)){throw 'Missing opening witness did not block actual Collect entry'}
$taskCases.Add(@{name='Actual Collect driver rejects missing own-open witness before OS HTTP and journal';status='PASS'})
if($script:taskForbidden -ne 0){throw 'Forbidden live adapter entered'}
if((Get-FileHash -LiteralPath $taskPlan -Algorithm SHA256).Hash -cne $taskPlanHash){throw 'Consumed start plan changed'}
foreach($taskFile in @('docs/CONTROLLED_NATIVE_CC53B7_G0_OS_PREFLIGHT_20261019.json','logs/controlled-native-cc53b7-20261019/controlled-g0-attempt.jsonl')){if(Test-Path -LiteralPath (Join-Path $taskRoot $taskFile)){throw 'Negative G0 entry created actual attempt artifact'}}
[ordered]@{status='CONTROLLED_G0_ACTUAL_ENTRY_DEFAULT_AND_MISSING_WITNESS_GATES_PASS';tests=2;pass=2;fail=0;cases=$taskCases;forbiddenNativeAdapterCalls=$script:taskForbidden;realCollectPathExecuted=$false;nativeG0Passed=$false;hostRestarted=$false}|ConvertTo-Json -Depth 5 -Compress
