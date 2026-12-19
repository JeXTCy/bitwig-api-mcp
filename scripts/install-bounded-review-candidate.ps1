[CmdletBinding()]
param([switch]$Install)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDirectory=Join-Path $taskRoot 'drafts/bounded-observation-queue-review-20261020'
$taskPlanPath=Join-Path $taskDirectory 'TRANSITION_REVIEW_PLAN.json'
$taskPlan=Get-Content -LiteralPath $taskPlanPath -Raw | ConvertFrom-Json
$taskManifest=Get-Content -LiteralPath $taskPlan.candidateManifest -Raw | ConvertFrom-Json
$taskPlanHash=(Get-FileHash -LiteralPath $taskPlanPath -Algorithm SHA256).Hash.ToLower()
if($taskPlan.candidateManifestSha256 -and (Get-FileHash -LiteralPath $taskPlan.candidateManifest -Algorithm SHA256).Hash.ToLower() -cne $taskPlan.candidateManifestSha256){throw 'CANDIDATE_MANIFEST_CHANGED'}
if($taskManifest.buildId -cne $taskPlan.candidateBuildId -or $taskManifest.archiveSha256 -cne $taskPlan.candidateArchiveSha256){throw 'REVIEW_PLAN_CANDIDATE_MISMATCH'}
foreach($taskFile in @(@{path=$taskPlan.candidateArchive;hash=$taskPlan.candidateArchiveSha256},@{path=$taskPlan.fallback;hash=$taskPlan.fallbackSha256},@{path=$taskPlan.ownTest.file;hash=$taskPlan.ownTest.sha256})+@($taskPlan.priorHeldScopes | ForEach-Object {@{path=$_.path;hash=$_.sha256}})){
 if((Get-FileHash -LiteralPath $taskFile.path -Algorithm SHA256).Hash.ToLower() -cne $taskFile.hash){throw 'REVIEW_BOUND_FILE_CHANGED'}
}
foreach($taskFile in @($taskManifest.sourceComponents)+@($taskPlan.harnessSources)){
 if((Get-FileHash -LiteralPath $taskFile.path -Algorithm SHA256).Hash.ToLower() -cne $taskFile.sha256){throw 'REVIEW_SOURCE_CHANGED'}
}
if(-not $Install){[ordered]@{status='REVIEW_FILES_VERIFIED_NO_INSTALL';buildId=$taskPlan.candidateBuildId;planSha256=$taskPlanHash;approvalGranted=$false;installed=$false;processesStopped=0;hostStarts=0;nativeCalls=0}|ConvertTo-Json -Compress;return}
$taskApprovalPath=Join-Path $taskDirectory 'DIRECT_HUMAN_APPROVAL.json'
if(-not(Test-Path -LiteralPath $taskApprovalPath)){throw 'DIRECT_HUMAN_APPROVAL_REQUIRED_NO_INSTALL'}
$taskApproval=Get-Content -LiteralPath $taskApprovalPath -Raw | ConvertFrom-Json
if($taskApproval.source -cne 'DIRECT_HUMAN_MESSAGE_CURRENT_CHAT' -or $taskApproval.approved -ne $true -or $taskApproval.planSha256 -cne $taskPlanHash -or $taskApproval.buildId -cne $taskPlan.candidateBuildId -or $taskApproval.archiveSha256 -cne $taskPlan.candidateArchiveSha256){throw 'DIRECT_HUMAN_APPROVAL_MISMATCH_NO_INSTALL'}
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
. (Join-Path $PSScriptRoot 'controlled-native-install-io-20261019.ps1')
function Assert-NewCandidateInstallEnvironment {
 $presence=Get-BitwigProcessPresence
 if(-not $presence.closedVerified -or $presence.inventorySource -cne 'WIN32_PROCESS_CIM_WITH_SYSTEM_PROCESS'){throw 'BITWIG_REGULAR_CLOSE_REQUIRED_NO_INSTALL'}
 if(@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object {$_.LocalPort -in @(8875,8876)}).Count){throw 'OWN_PORTS_BUSY_NO_INSTALL'}
 if((Get-FileHash -LiteralPath $taskPlanPath -Algorithm SHA256).Hash.ToLower() -cne $taskPlanHash){throw 'REVIEW_PLAN_CHANGED'}
}
Assert-NewCandidateInstallEnvironment
if((Get-FileHash -LiteralPath $taskPlan.installedTarget -Algorithm SHA256).Hash.ToLower() -cne $taskPlan.expectedInstalledBeforeSha256){throw 'INSTALLED_PREVALUE_CHANGED_NO_INSTALL'}
$taskJournalPath=Join-Path $taskDirectory 'INSTALL_ATTEMPT.jsonl'
$taskJournal=[IO.File]::Open($taskJournalPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
function Write-InstallRecord($record){$bytes=[Text.Encoding]::UTF8.GetBytes(($record | ConvertTo-Json -Depth 8 -Compress)+"`n");$taskJournal.Write($bytes,0,$bytes.Length);$taskJournal.Flush($true)}
try{
 Write-InstallRecord ([ordered]@{timestamp=[datetime]::UtcNow.ToString('o');status='ONE_INSTALL_ATTEMPT_RESERVED';planSha256=$taskPlanHash;approvalSha256=(Get-FileHash -LiteralPath $taskApprovalPath -Algorithm SHA256).Hash.ToLower();buildId=$taskPlan.candidateBuildId;noAutomaticRetry=$true})
 $taskResult=Invoke-ControlledArchiveCopy -Source $taskPlan.candidateArchive -Target $taskPlan.installedTarget -Fallback $taskPlan.fallback -ExpectedSourceSha256 $taskPlan.candidateArchiveSha256 -ExpectedBeforeSha256 $taskPlan.expectedInstalledBeforeSha256 -VerifyEnvironment {Assert-NewCandidateInstallEnvironment}
 Write-InstallRecord ([ordered]@{timestamp=[datetime]::UtcNow.ToString('o');status=if($taskResult.verified){'CANDIDATE_FILE_INSTALLED_HASH_VERIFIED_NOT_NATIVE_LOADED'}else{'INSTALL_NOT_CONFIRMED_NO_RETRY'};result=$taskResult;nativeLoaded=$false;noAutomaticRetry=$true;noAutomaticRollback=$true})
 if(-not $taskResult.verified){throw 'INSTALL_NOT_CONFIRMED_NO_RETRY'}
}finally{$taskJournal.Dispose()}
$taskReadBack=@(Get-Content -LiteralPath $taskJournalPath | ForEach-Object {$_ | ConvertFrom-Json});if($taskReadBack.Count -ne 2 -or $taskReadBack[1].status -cne 'CANDIDATE_FILE_INSTALLED_HASH_VERIFIED_NOT_NATIVE_LOADED'){throw 'INSTALL_JOURNAL_READBACK_FAILED'}
$taskReadBack[1] | ConvertTo-Json -Depth 8
