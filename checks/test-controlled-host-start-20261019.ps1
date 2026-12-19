[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskStarter=Join-Path $taskRoot 'scripts/start-controlled-native-host-20261019.ps1'
$taskPolicy=Join-Path $taskRoot 'scripts/controlled-host-start-policy-20261019.ps1'
$taskCases=[Collections.Generic.List[object]]::new()
function Assert-Case([string]$Name,[scriptblock]$Body){& $Body;$taskCases.Add([ordered]@{name=$Name;status='PASS'})}
function Assert-Blocked([scriptblock]$Body,[string]$Code){$taskFailure=$null;try{& $Body}catch{$taskFailure=$_.Exception.Message};if(!$taskFailure -or !$taskFailure.StartsWith($Code,[StringComparison]::Ordinal)){throw "Expected rejection $Code"}}
foreach($taskPath in @($taskStarter,$taskPolicy)){
 $taskTokens=$null;$taskErrors=$null;[System.Management.Automation.Language.Parser]::ParseFile($taskPath,[ref]$taskTokens,[ref]$taskErrors)|Out-Null
 if(@($taskErrors).Count){throw 'PowerShell parse failure'}
}
. $taskPolicy
function New-ReceiptFixture {
 $taskTime=[datetime]'2026-10-19T00:00:00Z'
 return @{Process=[pscustomobject]@{ProcessId=500;ExecutablePath='C:\Program Files\nodejs\node.exe';CommandLine=('"C:\Program Files\nodejs\node.exe" --experimental-import-meta-resolve "C:\SYNTHETIC\run-owned-host.mjs" --start '+('a'*64));CreationDate=$taskTime};Listeners=@([pscustomobject]@{LocalPort=8875;LocalAddress='127.0.0.1';OwningProcess=500});Version=[pscustomobject]@{buildId='cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824'};ExpectedPid=500;Node='C:/Program Files/nodejs/node.exe';Entry='C:\SYNTHETIC\run-owned-host.mjs';StartedAt=$taskTime;ReadinessPlanSha256=('a'*64)}
}
Assert-Case 'Synthetic matching PID creation entry listener and HTTP build pass without OS inspection' {$taskFixture=New-ReceiptFixture;Assert-ControlledHostReceipt @taskFixture}
Assert-Case 'Windows slash styles are normalized for executable and entry identity' {
 $taskFixture=New-ReceiptFixture;$taskFixture.Entry='C:/SYNTHETIC/run-owned-host.mjs';Assert-ControlledHostReceipt @taskFixture
}
foreach($taskMutation in @(
 @{name='wrong PID';code='CONTROLLED_HOST_PROCESS_IDENTITY_UNVERIFIED';edit={param($f)$f.Process.ProcessId=501}},
 @{name='other executable';code='CONTROLLED_HOST_PROCESS_IDENTITY_UNVERIFIED';edit={param($f)$f.Process.ExecutablePath='C:\OTHER\node.exe'}},
 @{name='other entry';code='CONTROLLED_HOST_PROCESS_IDENTITY_UNVERIFIED';edit={param($f)$f.Process.CommandLine='node OTHER.mjs'}},
 @{name='reused PID creation time';code='CONTROLLED_HOST_PROCESS_IDENTITY_UNVERIFIED';edit={param($f)$f.Process.CreationDate=$f.StartedAt.AddMinutes(1)}},
 @{name='unobserved creation';code='CONTROLLED_HOST_PROCESS_IDENTITY_UNVERIFIED';edit={param($f)$f.Process.CreationDate=$null}},
 @{name='missing process';code='CONTROLLED_HOST_PROCESS_IDENTITY_UNVERIFIED';edit={param($f)$f.Process=$null}},
 @{name='other listener owner';code='CONTROLLED_HOST_LISTENER_OWNER_UNVERIFIED';edit={param($f)$f.Listeners[0].OwningProcess=501}},
 @{name='wildcard listener';code='CONTROLLED_HOST_LISTENER_OWNER_UNVERIFIED';edit={param($f)$f.Listeners[0].LocalAddress='0.0.0.0'}},
 @{name='duplicate listener';code='CONTROLLED_HOST_LISTENER_OWNER_UNVERIFIED';edit={param($f)$f.Listeners+= $f.Listeners[0]}},
 @{name='old HTTP build';code='CONTROLLED_HOST_HTTP_BUILD_UNVERIFIED';edit={param($f)$f.Version.buildId='0'*64}}
)){
 Assert-Case ('Reject '+$taskMutation.name) {$taskFixture=New-ReceiptFixture;& $taskMutation.edit $taskFixture;Assert-Blocked {Assert-ControlledHostReceipt @taskFixture} $taskMutation.code}
}
# Guard live adapters during tests of the actual entry point. No TEST files,
# readiness flags, ports, processes or installation are changed for the tests.
$script:taskForbiddenCalls=0
function Get-CimInstance {$script:taskForbiddenCalls++;throw 'FORBIDDEN_PROCESS_QUERY'}
function Get-NetTCPConnection {$script:taskForbiddenCalls++;throw 'FORBIDDEN_PORT_QUERY'}
function Start-Process {$script:taskForbiddenCalls++;throw 'FORBIDDEN_HOST_START'}
function Stop-Process {$script:taskForbiddenCalls++;throw 'FORBIDDEN_PROCESS_STOP'}
function Invoke-RestMethod {$script:taskForbiddenCalls++;throw 'FORBIDDEN_HTTP_READ'}
function Copy-Item {$script:taskForbiddenCalls++;throw 'FORBIDDEN_COPY'}
$taskPlanPath=Join-Path $taskRoot 'docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json'
$taskBefore=(Get-FileHash -LiteralPath $taskPlanPath -Algorithm SHA256).Hash
if((Get-Content -LiteralPath $taskPlanPath -Raw|ConvertFrom-Json).personalWorkReadyConfirmed -ne $false){throw 'Current negative readiness fixture changed; do not execute Start.'}
Assert-Case 'Actual Start entry rejects missing human readiness before every live adapter' {
 Assert-Blocked {& $taskStarter -Start} 'NATIVE_TEST_READY_CONFIRMATION_MISSING'
 if($script:taskForbiddenCalls){throw 'Forbidden adapter entered'}
}
Assert-Case 'Default entry checks files and imports only without OS target or HTTP work' {
 $taskResult=(& $taskStarter)|ConvertFrom-Json
 if($taskResult.mode -cne 'FILES_AND_GUARDED_IMPORT_ONLY_NO_HOST_START' -or $taskResult.hostStarts -ne 0 -or
    $taskResult.processOrPortInspection -ne $false -or $taskResult.installedTargetInspected -ne $false -or
    $taskResult.filesWritten -ne 0 -or $taskResult.registeredDefinitionsImported -ne 191){throw 'File-only entry contract failed'}
 if($script:taskForbiddenCalls){throw 'Forbidden adapter entered'}
}
if((Get-FileHash -LiteralPath $taskPlanPath -Algorithm SHA256).Hash -cne $taskBefore){throw 'Actual readiness plan changed'}
foreach($taskArtifact in @('docs/CONTROLLED_NATIVE_CC53B7_HOST_START_20261019.jsonl','docs/CONTROLLED_NATIVE_CC53B7_BRIDGE_20261019.ndjson','logs/controlled-native-cc53b7-20261019')){if(Test-Path -LiteralPath (Join-Path $taskRoot $taskArtifact)){throw 'No actual host artifact should exist after offline regression'}}
[ordered]@{status='CONTROLLED_HOST_START_OFFLINE_RECEIPT_AND_GATE_TESTS_PASS';tests=$taskCases.Count;pass=$taskCases.Count;fail=0;cases=$taskCases;forbiddenAdapterCalls=$script:taskForbiddenCalls;actualHostStart=$false;positiveHostStartPathTested=$false;nativeVerified=$false;readinessPlanChanged=$false}|ConvertTo-Json -Depth 6 -Compress
