[CmdletBinding()]
param([switch]$Collect)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskNode='C:/Program Files/nodejs/node.exe'
$taskChecker=Join-Path $PSScriptRoot 'check-controlled-g0-entry-sources-20261019.mjs'
if((Get-FileHash -LiteralPath $taskChecker -Algorithm SHA256).Hash.ToLowerInvariant() -cne '383736deda82bb9740c5a8b5f2d6656ad845cf899b8f83f6ec58e30c91899b1d'){throw 'G0_ENTRY_CHECKER_CHANGED'}
$taskAudit=& $taskNode $taskChecker
if($LASTEXITCODE -ne 0){throw 'G0_ENTRY_SOURCE_AUDIT_FAILED'}
$taskAudit=$taskAudit|ConvertFrom-Json
if(!$Collect){$taskAudit|ConvertTo-Json -Compress;return}
$taskEntry=Join-Path $PSScriptRoot 'run-controlled-g0-20261019.mjs'
# This is a read-only human-open witness check before any OS/HTTP/file effect.
$taskOpen=& $taskNode $taskEntry --check-open
if($LASTEXITCODE -ne 0){throw 'G0_OWN_TEST_OPEN_WITNESS_REQUIRED_OR_INVALID_NO_NATIVE_ACTION'}
$taskOpen=$taskOpen|ConvertFrom-Json
if($taskOpen.status -cne 'G0_OPEN_WITNESS_BOUND_NOT_NATIVE_VERIFIED'){throw 'G0_OPEN_CHECK_UNCONFIRMED'}
$taskReceiptPath=Join-Path $taskRoot 'docs/CONTROLLED_NATIVE_CC53B7_G0_OS_PREFLIGHT_20261019.json'
$taskAttempt=Join-Path $taskRoot 'logs/controlled-native-cc53b7-20261019/controlled-g0-attempt.jsonl'
if((Test-Path -LiteralPath $taskReceiptPath) -or (Test-Path -LiteralPath $taskAttempt)){throw 'G0_PRIOR_ATTEMPT_NO_REPLAY'}
# Check the pre-existing host tooling before loading its receipt policy.
$taskHarness=& $taskNode (Join-Path $PSScriptRoot 'check-controlled-host-harness-20261019.mjs')
if($LASTEXITCODE -ne 0){throw 'G0_HOST_HARNESS_CHANGED'}
$taskCandidate=& $taskNode (Join-Path $PSScriptRoot 'check-controlled-native-candidate-20261019.mjs')
if($LASTEXITCODE -ne 0){throw 'G0_CURRENT_CORE_CANDIDATE_CHANGED'}
$taskCandidate=$taskCandidate|ConvertFrom-Json
if($taskCandidate.buildId -cne 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824'){throw 'G0_CURRENT_CORE_BUILD_MISMATCH'}
. (Join-Path $PSScriptRoot 'controlled-native-install-io-20261019.ps1')
if((Get-ControlledFileHash 'C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension') -cne $taskCandidate.archiveSha256){throw 'G0_INSTALLED_EXTENSION_CHANGED'}
. (Join-Path $PSScriptRoot 'controlled-host-start-policy-20261019.ps1')
$taskProcess=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskOpen.hostPid) -ErrorAction Stop
$taskHostEntry=Join-Path $PSScriptRoot 'run-controlled-native-host-20261019.mjs'
$taskListeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object {$_.LocalPort -eq 8875})
if($null -eq $taskProcess -or $taskProcess.ProcessId -ne $taskOpen.hostPid -or
   !(Test-ControlledHostPath $taskProcess.ExecutablePath $taskNode) -or
   !(Test-ControlledHostCommandLine $taskProcess.CommandLine $taskNode $taskHostEntry $taskOpen.planSha256) -or
   $taskProcess.CreationDate -isnot [datetime] -or
   [Math]::Abs(($taskProcess.CreationDate.ToUniversalTime()-([datetime]$taskOpen.hostStartedAt).ToUniversalTime()).TotalSeconds) -gt 2 -or
   $taskListeners.Count -ne 1 -or $taskListeners[0].LocalAddress -cne '127.0.0.1' -or $taskListeners[0].OwningProcess -ne $taskOpen.hostPid){throw 'G0_CURRENT_HOST_OWNER_UNCONFIRMED_NO_HTTP'}
$taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 3
Assert-ControlledHostReceipt -Process $taskProcess -Listeners $taskListeners -Version $taskVersion -ExpectedPid $taskOpen.hostPid -Node $taskNode -Entry $taskHostEntry -StartedAt ([datetime]$taskOpen.hostStartedAt) -ReadinessPlanSha256 $taskOpen.planSha256
$taskReceipt=[ordered]@{observedAt=[datetime]::UtcNow.ToString('o');hostPid=$taskOpen.hostPid;planSha256=$taskOpen.planSha256;identityAndListenerVerified=$true;httpVersionBuildVerified=$true;noNativeRequestSent=$true;nativeG0Passed=$false}
$taskHandle=[IO.File]::Open($taskReceiptPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
try{$taskBytes=[Text.Encoding]::UTF8.GetBytes(($taskReceipt|ConvertTo-Json -Compress)+"`n");$taskHandle.Write($taskBytes,0,$taskBytes.Length);$taskHandle.Flush($true)}finally{$taskHandle.Dispose()}
& $taskNode $taskEntry --collect
if($LASTEXITCODE -ne 0){throw 'G0_COLLECTION_HELD_PRESERVE_EVIDENCE_NO_RETRY_OR_CLEANUP'}
