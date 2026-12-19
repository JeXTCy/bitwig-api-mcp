[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskInstaller=Join-Path $taskRoot 'scripts/install-controlled-native-candidate-20261019.ps1'
$taskPolicy=Join-Path $taskRoot 'scripts/controlled-native-install-policy-20261019.ps1'
$taskCases=[Collections.Generic.List[object]]::new()
function Assert-Case([string]$Name,[scriptblock]$Body){& $Body;$taskCases.Add([ordered]@{name=$Name;status='PASS'})}
function Assert-Blocked([scriptblock]$Body,[string]$Code){
 $taskFailure=$null
 try{& $Body}catch{$taskFailure=$_.Exception.Message}
 if(!$taskFailure -or !$taskFailure.StartsWith($Code,[StringComparison]::Ordinal)){throw "Expected rejection $Code"}
}
foreach($taskPath in @($taskInstaller,$taskPolicy)){
 $taskTokens=$null;$taskErrors=$null
 [System.Management.Automation.Language.Parser]::ParseFile($taskPath,[ref]$taskTokens,[ref]$taskErrors)|Out-Null
 if(@($taskErrors).Count){throw 'PowerShell parse failure'}
}
. $taskPolicy
function New-ReadyFixture {
 return [pscustomobject]@{personalWorkReadyConfirmed=$true;nativeActionsAllowed=$true;userDecision='CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED';candidateBuildId='cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824';candidateArchiveSha256='2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b';protectedProjects=@('New 1','all personal projects')}
}
Assert-Case 'Pure policy accepts complete synthetic readiness without performing IO' {Assert-ControlledNativeInstallReady (New-ReadyFixture)}
foreach($taskValue in @($false,$null,'true','false',1)){
 $taskFixture=New-ReadyFixture;$taskFixture.personalWorkReadyConfirmed=$taskValue
 Assert-Case ('Reject nontrue typed readiness '+[string]$taskValue) {Assert-Blocked {Assert-ControlledNativeInstallReady $taskFixture} 'NATIVE_TEST_READY_CONFIRMATION_MISSING'}
}
Assert-Case 'Pending decision does not become consent from two true flags' {
 $taskFixture=New-ReadyFixture;$taskFixture.userDecision='CONDITIONAL_NATIVE_RELEASE_PENDING_READY_CONFIRMATION'
 Assert-Blocked {Assert-ControlledNativeInstallReady $taskFixture} 'NATIVE_TEST_READY_CONFIRMATION_MISSING'
}
Assert-Case 'Native permission must also be an actual boolean' {
 $taskFixture=New-ReadyFixture;$taskFixture.nativeActionsAllowed='true'
 Assert-Blocked {Assert-ControlledNativeInstallReady $taskFixture} 'NATIVE_TEST_READY_CONFIRMATION_MISSING'
}
Assert-Case 'Wrong candidate remains blocked after synthetic readiness' {
 $taskFixture=New-ReadyFixture;$taskFixture.candidateBuildId='a'*64
 Assert-Blocked {Assert-ControlledNativeInstallReady $taskFixture} 'CONTROLLED_INSTALL_CANDIDATE_MISMATCH'
}
Assert-Case 'All personal projects stay protected' {
 $taskFixture=New-ReadyFixture;$taskFixture.protectedProjects=@('New 1')
 Assert-Blocked {Assert-ControlledNativeInstallReady $taskFixture} 'CONTROLLED_INSTALL_PROJECT_PROTECTION_MISSING'
}

# Test the actual entry point with sentinels: a gate ordering error must fail
# locally instead of inspecting live processes, ports or copying a real file.
$script:taskForbiddenCalls=0
function Get-CimInstance {$script:taskForbiddenCalls++;throw 'FORBIDDEN_LIVE_PROCESS_QUERY'}
function Get-NetTCPConnection {$script:taskForbiddenCalls++;throw 'FORBIDDEN_LIVE_PORT_QUERY'}
function Copy-Item {$script:taskForbiddenCalls++;throw 'FORBIDDEN_TARGET_COPY'}
function Start-Process {$script:taskForbiddenCalls++;throw 'FORBIDDEN_PROCESS_START'}
function Stop-Process {$script:taskForbiddenCalls++;throw 'FORBIDDEN_PROCESS_STOP'}
$taskCurrentPlanPath=Join-Path $taskRoot 'docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json'
$taskInitialPlanHash=(Get-FileHash -LiteralPath $taskCurrentPlanPath -Algorithm SHA256).Hash
$taskCurrentPlan=Get-Content -Raw -LiteralPath $taskCurrentPlanPath|ConvertFrom-Json
if($taskCurrentPlan.personalWorkReadyConfirmed -ne $false){throw 'Current no-consent fixture changed; this regression must be re-scoped, not run Install.'}
Assert-Case 'Real Install entry rejects current pending human gate before OS/target work' {
 Assert-Blocked {& $taskInstaller -Install} 'NATIVE_TEST_READY_CONFIRMATION_MISSING'
 if($script:taskForbiddenCalls -ne 0){throw 'A forbidden adapter was entered'}
}
Assert-Case 'Default entry is file-only and reports the exact candidate without target/process work' {
 $taskResult=(& $taskInstaller)|ConvertFrom-Json
 if($taskResult.mode -cne 'FILES_ONLY_NO_INSTALL' -or $taskResult.filesWritten -ne 0 -or
    $taskResult.processOrPortInspection -ne $false -or $taskResult.installedTargetInspected -ne $false -or
    $taskResult.candidate.buildId -cne 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824'){throw 'Default mode contract failed'}
 Assert-ControlledNativeInstallCandidate $taskResult.candidate
 if($script:taskForbiddenCalls -ne 0){throw 'A forbidden adapter was entered'}
 $taskChanged=$taskResult.candidate.PSObject.Copy();$taskChanged.archiveSha256='0'*64
 Assert-Blocked {Assert-ControlledNativeInstallCandidate $taskChanged} 'CONTROLLED_INSTALL_FILE_PROOF_MISMATCH'
}
if(Test-Path -LiteralPath (Join-Path $taskRoot 'docs/CONTROLLED_NATIVE_CC53B7_INSTALL_ATTEMPT_20261019.jsonl')){throw 'No installation attempt journal should have been created by this regression.'}
if((Get-FileHash -LiteralPath $taskCurrentPlanPath -Algorithm SHA256).Hash -cne $taskInitialPlanHash){throw 'The actual readiness plan changed during the regression'}
[ordered]@{status='CONTROLLED_INSTALL_OFFLINE_GATE_REGRESSION_PASS';tests=$taskCases.Count;pass=$taskCases.Count;fail=0;cases=$taskCases;forbiddenAdapterCalls=$script:taskForbiddenCalls;currentPlanChanged=$false;actualCopyExecuted=$false;positiveInstallPathTested=$false;processOrPortInspection=$false;nativeVerified=$false}|ConvertTo-Json -Depth 6 -Compress
