[CmdletBinding()]
param([switch]$Install,[string]$PlanSha256)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskPlanPath=Join-Path $taskRoot 'docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json'
$taskChecker=Join-Path $PSScriptRoot 'check-a1-native-plan-20261019.mjs'
if(!$Install){& 'C:/Program Files/nodejs/node.exe' $taskChecker;if($LASTEXITCODE){throw 'A1_FILE_CHECK_FAILED'};return}
# Explicit authority/held-scope gate before environment inspection or file copy.
if($PlanSha256 -cnotmatch '^[a-f0-9]{64}$' -or (Get-FileHash -LiteralPath $taskPlanPath -Algorithm SHA256).Hash.ToLowerInvariant() -cne $PlanSha256){throw 'A1_EXACT_PLAN_HASH_REQUIRED'}
& 'C:/Program Files/nodejs/node.exe' $taskChecker --require-native-ready
if($LASTEXITCODE){throw 'A1_NATIVE_READINESS_REJECTED_NO_INSTALL'}
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
. (Join-Path $PSScriptRoot 'controlled-native-install-io-20261019.ps1')
$taskSource=Join-Path $taskRoot 'builds/project-save-integration-workspace-20261019/dist/Bitwig-API-MCP.bwextension'
$taskFallback=Join-Path $taskRoot 'builds/scope-terminal-candidate-20261019-cc53b711f479/Bitwig-API-MCP.bwextension'
$taskTarget='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'
$taskExpected='3011c587b54c4333b891e76f94a0926447e22931eac38a521cb3597c06ed21a0'
$taskBefore='2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b'
$taskJournal=Join-Path $taskRoot 'docs/A1_NATIVE_INSTALL_ATTEMPT_20261019.jsonl'
function Assert-A1InstallEnvironment {
 $taskPresence=Get-BitwigProcessPresence
 if(!$taskPresence.closedVerified -or $taskPresence.inventorySource -cne 'WIN32_PROCESS_CIM_WITH_SYSTEM_PROCESS'){throw 'A1_BITWIG_NOT_CLOSED_NO_PROJECT_ACTION'}
 if(@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object {$_.LocalPort -in @(8875,8876)}).Count){throw 'A1_OWN_PORTS_BUSY_NO_PROCESS_ACTION'}
 if((Get-FileHash -LiteralPath $taskPlanPath -Algorithm SHA256).Hash.ToLowerInvariant() -cne $PlanSha256){throw 'A1_PLAN_CHANGED'}
}
if((Get-ControlledFileHash $taskTarget) -ceq $taskExpected){[ordered]@{status='A1_FILE_ALREADY_PRESENT_NOT_LOADED';copied=$false;nativeVerified=$false}|ConvertTo-Json -Compress;return}
if((Get-ControlledFileHash $taskFallback) -cne $taskBefore -or (Get-ControlledFileHash $taskSource) -cne $taskExpected -or (Get-ControlledFileHash $taskTarget) -cne $taskBefore){throw 'A1_SOURCE_OR_INSTALLED_PREVALUE_CHANGED'}
Assert-A1InstallEnvironment
$taskFile=[IO.File]::Open($taskJournal,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
function Write-A1InstallReceipt($Value){$taskBytes=[Text.Encoding]::UTF8.GetBytes(($Value|ConvertTo-Json -Depth 10 -Compress)+"`n");$taskFile.Write($taskBytes,0,$taskBytes.Length);$taskFile.Flush($true)}
try{
 Write-A1InstallReceipt ([ordered]@{at=[DateTime]::UtcNow.ToString('o');status='A1_INSTALL_RESERVED_UNKNOWN_UNTIL_FINAL';planSha256=$PlanSha256;expectedSha256=$taskExpected;beforeSha256=$taskBefore;fallbackReused=$true})
 $taskCopy=Invoke-ControlledArchiveCopy -Source $taskSource -Target $taskTarget -Fallback $taskFallback -ExpectedSourceSha256 $taskExpected -ExpectedBeforeSha256 $taskBefore -VerifyEnvironment {Assert-A1InstallEnvironment}
 Write-A1InstallReceipt ([ordered]@{at=[DateTime]::UtcNow.ToString('o');status=if($taskCopy.verified){'A1_FILE_HASH_VERIFIED_NOT_LOADED'}else{'A1_INSTALL_NOT_CONFIRMED_NO_RETRY'};result=$taskCopy;processesStopped=0;nativeCalls=0})
}finally{$taskFile.Dispose()}
if(!$taskCopy.verified){throw 'A1_INSTALL_NOT_CONFIRMED_NO_RETRY_OR_ROLLBACK'}
$taskLines=[IO.File]::ReadAllLines($taskJournal);if($taskLines.Length -ne 2 -or ($taskLines[1]|ConvertFrom-Json).status -cne 'A1_FILE_HASH_VERIFIED_NOT_LOADED' -or (Get-ControlledFileHash $taskTarget) -cne $taskExpected){throw 'A1_INSTALL_RECEIPT_READBACK_FAILED'}
[ordered]@{status='A1_FILE_INSTALLED_HASH_VERIFIED_NOT_LOADED';installedSha256=$taskExpected;fallbackReused=$true;processesStopped=0;bitwigStarts=0;nativeVerified=$false}|ConvertTo-Json -Compress
