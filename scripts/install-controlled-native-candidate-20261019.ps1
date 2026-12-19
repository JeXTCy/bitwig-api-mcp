[CmdletBinding()]
param([switch]$Install)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'controlled-native-install-policy-20261019.ps1')
$taskPlanPath=Join-Path $taskRoot 'docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json'

# The agent may update these existing readiness fields only after a genuine
# human confirmation. Files or process absence do not themselves grant consent.
if($Install){
 $taskPlanBytes=[IO.File]::ReadAllBytes($taskPlanPath)
 $taskPlan=[Text.Encoding]::UTF8.GetString($taskPlanBytes).TrimStart([char]0xFEFF)|ConvertFrom-Json
 Assert-ControlledNativeInstallReady $taskPlan
 $taskHasher=[Security.Cryptography.SHA256]::Create()
 try{$taskPlanHash=[BitConverter]::ToString($taskHasher.ComputeHash($taskPlanBytes)).Replace('-','')}finally{$taskHasher.Dispose()}
}

$taskChecker=Join-Path $PSScriptRoot 'check-controlled-native-candidate-20261019.mjs'
if((Get-FileHash -LiteralPath $taskChecker -Algorithm SHA256).Hash.ToLowerInvariant() -cne '10aa11b35cca323c36ace586acf697bf258a06bcf06854cbdbb56005ea0681df'){
 throw 'CONTROLLED_INSTALL_CHECKER_CHANGED: Lesenden Pruefer erneut reviewen.'
}
$taskCheck=& 'C:/Program Files/nodejs/node.exe' $taskChecker
if($LASTEXITCODE -ne 0){throw 'CONTROLLED_INSTALL_FILE_CHECK_FAILED: Keine Installation.'}
$taskCandidate=$taskCheck|ConvertFrom-Json
Assert-ControlledNativeInstallCandidate $taskCandidate
if(!$Install){
 [ordered]@{mode='FILES_ONLY_NO_INSTALL';candidate=$taskCandidate;personalReadinessGranted=$false;processOrPortInspection=$false;installedTargetInspected=$false;filesWritten=0;installed=$false;nativeVerified=$false}|ConvertTo-Json -Depth 8 -Compress
 return
}

. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
. (Join-Path $PSScriptRoot 'controlled-native-install-io-20261019.ps1')
$taskTarget='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'
$taskArchive=Join-Path $taskRoot 'builds/scope-terminal-candidate-20261019-cc53b711f479/Bitwig-API-MCP.bwextension'
$taskFallback=Join-Path $taskRoot 'builds/connection-stability-candidate-20261016-13a0428bfbd2/Bitwig-API-MCP.bwextension'
$taskJournalPath=Join-Path $taskRoot 'docs/CONTROLLED_NATIVE_CC53B7_INSTALL_ATTEMPT_20261019.jsonl'
if([IO.Path]::GetFullPath($taskCandidate.archive) -cne [IO.Path]::GetFullPath($taskArchive) -or
   [IO.Path]::GetFullPath($taskCandidate.fallback) -cne [IO.Path]::GetFullPath($taskFallback)){
 throw 'CONTROLLED_INSTALL_PATH_MISMATCH: Keine alternativen Quellen oder Ziele.'
}

function Assert-ControlledInstallEnvironment {
 $taskPresence=Get-BitwigProcessPresence
 if(!$taskPresence.closedVerified -or $taskPresence.inventorySource -cne 'WIN32_PROCESS_CIM_WITH_SYSTEM_PROCESS'){
  throw 'CONTROLLED_INSTALL_BITWIG_NOT_CLOSED: Keine Projekte speichern/schliessen/verwerfen oder Prozesse beenden.'
 }
 $taskListeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object {$_.LocalPort -in @(8875,8876)})
 if($taskListeners.Count){throw 'CONTROLLED_INSTALL_OWN_PORTS_BUSY: Keine Prozesse beenden.'}
 if((Get-FileHash -LiteralPath $taskPlanPath -Algorithm SHA256).Hash -cne $taskPlanHash){throw 'CONTROLLED_INSTALL_READINESS_PLAN_CHANGED'}
}
if(Test-Path -LiteralPath $taskJournalPath){throw 'CONTROLLED_INSTALL_PRIOR_ATTEMPT_EXISTS: Belege pruefen; keine automatische Wiederholung.'}
$taskBefore=Get-ControlledFileHash $taskTarget
if($taskBefore -ceq $taskCandidate.archiveSha256){
 [ordered]@{status='EXACT_CANDIDATE_FILE_ALREADY_PRESENT_NOT_LOADED';installedHash=$taskBefore;copied=$false;nativeVerified=$false}|ConvertTo-Json -Compress
 return
}
if($taskBefore -cne $taskCandidate.fallbackSha256){throw 'CONTROLLED_INSTALL_INSTALLED_PREVALUE_CHANGED'}
if((Get-ControlledFileHash $taskFallback) -cne $taskBefore){throw 'CONTROLLED_INSTALL_FALLBACK_MISMATCH'}
if((Get-ControlledFileHash $taskArchive) -cne $taskCandidate.archiveSha256){throw 'CONTROLLED_INSTALL_ARCHIVE_CHANGED'}
Assert-ControlledInstallEnvironment

# One append-only, exclusive attempt. A crash or unreadable final state leaves
# the reservation in place and blocks replay. No redundant backup or rollback.
$taskJournal=$null;$taskAttempted=$false;$taskCopied=$false;$taskActual=$null;$taskError=$null
try{
 $taskJournal=[IO.File]::Open($taskJournalPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
 $taskReservation=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='ATTEMPT_RESERVED_EFFECT_UNKNOWN_UNTIL_FINAL_RECEIPT';buildId=$taskCandidate.buildId;target=$taskTarget;archive=$taskArchive;expectedSha256=$taskCandidate.archiveSha256;beforeSha256=$taskBefore;fallback=$taskFallback;fallbackSha256=$taskCandidate.fallbackSha256;readinessPlanSha256=$taskPlanHash;nativeVerified=$false}
 $taskBytes=[Text.Encoding]::UTF8.GetBytes(($taskReservation|ConvertTo-Json -Compress)+"`n")
 $taskJournal.Write($taskBytes,0,$taskBytes.Length);$taskJournal.Flush($true)
 $taskCopyResult=Invoke-ControlledArchiveCopy -Source $taskArchive -Target $taskTarget -Fallback $taskFallback -ExpectedSourceSha256 $taskCandidate.archiveSha256 -ExpectedBeforeSha256 $taskBefore -VerifyEnvironment {Assert-ControlledInstallEnvironment}
 $taskAttempted=$taskCopyResult.copyAttempted;$taskCopied=$taskCopyResult.copyReturned
 $taskActual=$taskCopyResult.actualSha256;$taskError=$taskCopyResult.errorType;$taskVerified=$taskCopyResult.verified
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status=if($taskVerified){'EXACT_CANDIDATE_FILE_INSTALLED_HASH_VERIFIED_NOT_LOADED'}elseif(!$taskAttempted){'INSTALL_STOPPED_BEFORE_COPY'}else{'INSTALL_EFFECT_NOT_CONFIRMED_NO_RETRY'};buildId=$taskCandidate.buildId;copyAttempted=$taskAttempted;copyReturned=$taskCopied;expectedSha256=$taskCandidate.archiveSha256;actualSha256=$taskActual;beforeSha256=$taskBefore;fallback=$taskFallback;fallbackReusedNoRedundantBackup=$true;errorType=$taskError;errorCode=$taskCopyResult.errorCode;processesStopped=0;hostStarts=0;bitwigStarts=0;personalProjectActions=0;currentReleasePointerChanged=$false;loadedInBitwig=$false;nativeVerified=$false;noAutomaticRetry=$true;noAutomaticRollback=$true}
 $taskBytes=[Text.Encoding]::UTF8.GetBytes(($taskReport|ConvertTo-Json -Compress)+"`n")
 $taskJournal.Write($taskBytes,0,$taskBytes.Length);$taskJournal.Flush($true)
 if(!$taskVerified){throw 'CONTROLLED_INSTALL_NOT_CONFIRMED: Append-Journal erhalten; kein Retry oder Rollback.'}
}finally{if($taskJournal){$taskJournal.Dispose()}}
$taskJournalLines=[IO.File]::ReadAllLines($taskJournalPath)
if($taskJournalLines.Length -ne 2){throw 'CONTROLLED_INSTALL_JOURNAL_READBACK_FAILED'}
$taskStoredReservation=$taskJournalLines[0]|ConvertFrom-Json
$taskStoredFinal=$taskJournalLines[1]|ConvertFrom-Json
if($taskStoredReservation.buildId -cne $taskCandidate.buildId -or $taskStoredReservation.target -cne $taskTarget -or
   $taskStoredFinal.status -cne 'EXACT_CANDIDATE_FILE_INSTALLED_HASH_VERIFIED_NOT_LOADED' -or
   $taskStoredFinal.actualSha256 -cne $taskCandidate.archiveSha256 -or $taskStoredFinal.copyReturned -ne $true){
 throw 'CONTROLLED_INSTALL_JOURNAL_READBACK_FAILED'
}
$taskReport|ConvertTo-Json -Compress
