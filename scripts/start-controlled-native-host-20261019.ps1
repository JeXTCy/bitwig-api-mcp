[CmdletBinding()]
param([switch]$Start)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskNode='C:/Program Files/nodejs/node.exe'
$taskEntry=Join-Path $PSScriptRoot 'run-controlled-native-host-20261019.mjs'
$taskPlanPath=Join-Path $taskRoot 'docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json'
# Validate the external tooling before dot-sourcing policy or invoking helpers.
$taskSourcePlan=Get-Content -Raw -LiteralPath $taskPlanPath|ConvertFrom-Json
$taskSourceBinding=$taskSourcePlan.controlledHostStartImplementation
if($taskSourceBinding.proof -cne 'docs/CONTROLLED_HOST_START_IMPLEMENTATION_20261019.json'){throw 'CONTROLLED_HOST_HARNESS_PROOF_PATH_INVALID'}
$taskSourceProof=Join-Path $taskRoot $taskSourceBinding.proof
if((Get-FileHash -LiteralPath $taskSourceProof -Algorithm SHA256).Hash.ToLowerInvariant() -cne $taskSourceBinding.sha256){throw 'CONTROLLED_HOST_HARNESS_PROOF_CHANGED'}
$taskSourceManifest=Get-Content -Raw -LiteralPath $taskSourceProof|ConvertFrom-Json
$taskCheckerBinding=@($taskSourceManifest.sourceFiles|Where-Object {$_.path -ceq 'scripts/check-controlled-host-harness-20261019.mjs'})
if($taskCheckerBinding.Count -ne 1 -or $taskCheckerBinding[0].sha256 -notmatch '^[a-f0-9]{64}$'){throw 'CONTROLLED_HOST_HARNESS_CHECKER_NOT_BOUND'}
$taskHarnessChecker=Join-Path $PSScriptRoot 'check-controlled-host-harness-20261019.mjs'
if((Get-FileHash -LiteralPath $taskHarnessChecker -Algorithm SHA256).Hash.ToLowerInvariant() -cne $taskCheckerBinding[0].sha256){throw 'CONTROLLED_HOST_HARNESS_CHECKER_CHANGED'}
$taskHarnessResult=& $taskNode $taskHarnessChecker
if($LASTEXITCODE -ne 0){throw 'CONTROLLED_HOST_HARNESS_SOURCE_CHECK_FAILED'}
$taskHarnessResult=$taskHarnessResult|ConvertFrom-Json
if($taskHarnessResult.status -cne 'CONTROLLED_HOST_HARNESS_SOURCE_FILES_HASH_BOUND'){throw 'CONTROLLED_HOST_HARNESS_SOURCE_PROOF_INVALID'}
. (Join-Path $PSScriptRoot 'controlled-native-install-policy-20261019.ps1')
if($Start){
 $taskPlanBytes=[IO.File]::ReadAllBytes($taskPlanPath)
 $taskPlan=[Text.Encoding]::UTF8.GetString($taskPlanBytes).TrimStart([char]0xFEFF)|ConvertFrom-Json
 Assert-ControlledNativeInstallReady $taskPlan
 $taskHasher=[Security.Cryptography.SHA256]::Create()
 try{$taskPlanHash=[BitConverter]::ToString($taskHasher.ComputeHash($taskPlanBytes)).Replace('-','').ToLowerInvariant()}finally{$taskHasher.Dispose()}
}
$taskCandidate=(& (Join-Path $PSScriptRoot 'install-controlled-native-candidate-20261019.ps1'))|ConvertFrom-Json
$taskImportCheck=Join-Path $PSScriptRoot 'check-controlled-host-entry-20261019.mjs'
if((Get-FileHash -LiteralPath $taskImportCheck -Algorithm SHA256).Hash.ToLowerInvariant() -cne '3121affd3f746579f15f1015f1fb2925dcf1b6f414fb5df25012c1870d1b8fd3'){throw 'CONTROLLED_HOST_IMPORT_CHECKER_CHANGED'}
$taskImported=& $taskNode --experimental-import-meta-resolve $taskImportCheck
if($LASTEXITCODE -ne 0){throw 'CONTROLLED_HOST_ENTRY_CHECK_FAILED'}
$taskImported=$taskImported|ConvertFrom-Json
if($taskImported.status -cne 'CONTROLLED_HOST_ENTRY_IMPORTED_OFFLINE_NO_PROVIDER_START' -or $taskImported.effectAttempts.Count -ne 0){throw 'CONTROLLED_HOST_ENTRY_PROOF_INVALID'}
if(!$Start){
 [ordered]@{mode='FILES_AND_GUARDED_IMPORT_ONLY_NO_HOST_START';candidateBuildId=$taskImported.candidateBuildId;entry=$taskEntry;serverEntry=$taskImported.serverEntry;externalHarnessSourceFilesVerified=$taskHarnessResult.declaredSourceFilesVerified;currentProductFilesVerified=$taskImported.currentProductFilesVerified;directDependenciesMatchingLock=$taskImported.directDependencies.Count;registeredDefinitionsImported=$taskImported.importedRegisteredDefinitions;hostStarts=0;processOrPortInspection=$false;installedTargetInspected=$false;filesWritten=0;personalReadinessGranted=$false;nativeVerified=$false}|ConvertTo-Json -Compress
 return
}
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
. (Join-Path $PSScriptRoot 'controlled-host-start-policy-20261019.ps1')
$taskTarget=$taskPlan.controlledHostStartTarget
if($null -eq $taskTarget -or $taskTarget.expectedProjectName -notmatch '^MCP TEST [^\r\n]{1,200}$' -or $taskTarget.sha256 -notmatch '^[a-f0-9]{64}$'){throw 'CONTROLLED_HOST_OWN_TEST_TARGET_NOT_PREPARED'}
$taskOwnFile=[IO.Path]::GetFullPath([string]$taskTarget.file)
$taskOwnBase=[IO.Path]::GetFullPath((Join-Path $taskRoot 'logs')).TrimEnd('\','/')+[IO.Path]::DirectorySeparatorChar
if(!$taskOwnFile.StartsWith($taskOwnBase,[StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetExtension($taskOwnFile) -ine '.bwproject'){throw 'CONTROLLED_HOST_OWN_TEST_PATH_INVALID'}
function Get-HostRegularHash([string]$Path){
 $taskFile=Get-Item -LiteralPath $Path -Force -ErrorAction Stop
 if($taskFile.PSIsContainer){throw 'CONTROLLED_HOST_REGULAR_FILE_REQUIRED'}
 $taskAncestor=$taskFile
 while($null -ne $taskAncestor){if(($taskAncestor.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'CONTROLLED_HOST_REPARSE_PATH'};if($taskAncestor -is [IO.FileInfo]){$taskAncestor=$taskAncestor.Directory}else{$taskAncestor=$taskAncestor.Parent}}
 return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}
if((Get-HostRegularHash $taskOwnFile) -cne $taskTarget.sha256){throw 'CONTROLLED_HOST_PREPARED_TEST_FILE_CHANGED'}
if((Get-HostRegularHash 'C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension') -cne $taskCandidate.candidate.archiveSha256){throw 'CONTROLLED_HOST_CANDIDATE_NOT_INSTALLED'}
$taskJournalPath=Join-Path $taskRoot 'docs/CONTROLLED_NATIVE_CC53B7_HOST_START_20261019.jsonl'
$taskLogDir=Join-Path $taskRoot 'logs/controlled-native-cc53b7-20261019'
if((Test-Path -LiteralPath $taskJournalPath) -or (Test-Path -LiteralPath $taskLogDir) -or (Test-Path -LiteralPath (Join-Path $taskRoot 'docs/CONTROLLED_NATIVE_CC53B7_BRIDGE_20261019.ndjson'))){throw 'CONTROLLED_HOST_PRIOR_ATTEMPT_EXISTS_NO_REPLAY'}
function Assert-HostStartEnvironment {
 $taskPresence=Get-BitwigProcessPresence
 if(!$taskPresence.closedVerified -or $taskPresence.inventorySource -cne 'WIN32_PROCESS_CIM_WITH_SYSTEM_PROCESS'){throw 'CONTROLLED_HOST_REQUIRES_PERSONALLY_FREED_CLOSED_BITWIG_NO_PROJECT_ACTIONS'}
 if(@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object {$_.LocalPort -in @(8875,8876)}).Count){throw 'CONTROLLED_HOST_OWN_PORT_BUSY_NO_PROCESS_STOP'}
 if((Get-HostRegularHash $taskPlanPath) -cne $taskPlanHash){throw 'CONTROLLED_HOST_READINESS_PLAN_CHANGED'}
}
Assert-HostStartEnvironment
$taskJournal=$null;$taskProcess=$null;$taskStarted=$null;$taskVerified=$false;$taskError=$null;$taskStage='RESERVED'
try{
 $taskJournal=[IO.File]::Open($taskJournalPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
 $taskReservation=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='HOST_START_RESERVED_PROCESS_STATE_UNCONFIRMED';candidateBuildId=$taskImported.candidateBuildId;entry=$taskEntry;entrySha256=Get-HostRegularHash $taskEntry;hostHarnessProofSha256=$taskHarnessResult.proofSha256;readinessPlanSha256=$taskPlanHash;nativeG0Passed=$false;noAutomaticRetry=$true}
 $taskBytes=[Text.Encoding]::UTF8.GetBytes(($taskReservation|ConvertTo-Json -Compress)+"`n");$taskJournal.Write($taskBytes,0,$taskBytes.Length);$taskJournal.Flush($true)
 try{
  Assert-HostStartEnvironment
  if((Get-HostRegularHash $taskOwnFile) -cne $taskTarget.sha256 -or (Get-HostRegularHash $taskEntry) -cne $taskReservation.entrySha256){throw 'CONTROLLED_HOST_FILE_CHANGED_BEFORE_START'}
  New-Item -ItemType Directory -Path $taskLogDir -ErrorAction Stop|Out-Null
  $taskStage='START_PROCESS_REQUESTED'
  $taskProcess=Start-Process -FilePath $taskNode -ArgumentList @('--experimental-import-meta-resolve',('"'+$taskEntry+'"'),'--start',$taskPlanHash) -WorkingDirectory $taskRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskLogDir 'stdout.log') -RedirectStandardError (Join-Path $taskLogDir 'stderr.log')
  $taskSpawnReceipt=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='START_PROCESS_RETURNED_NOT_YET_VERIFIED';pid=$taskProcess.Id}
  $taskBytes=[Text.Encoding]::UTF8.GetBytes(($taskSpawnReceipt|ConvertTo-Json -Compress)+"`n");$taskJournal.Write($taskBytes,0,$taskBytes.Length);$taskJournal.Flush($true)
  $taskStarted=$taskProcess.StartTime
  $taskStage='OWN_PID_HTTP_VERIFICATION'
  $taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
  for($taskAttempt=0;$taskAttempt -lt 12;$taskAttempt++){
   if($taskProcess.HasExited){break}
   Start-Sleep -Milliseconds 250
   try{
    $taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 1
    $taskNative=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskProcess.Id) -ErrorAction Stop
    $taskListeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop|Where-Object {$_.LocalPort -eq 8875})
    Assert-ControlledHostReceipt -Process $taskNative -Listeners $taskListeners -Version $taskVersion -ExpectedPid $taskProcess.Id -Node $taskNode -Entry $taskEntry -StartedAt $taskStarted -ReadinessPlanSha256 $taskPlanHash
    $taskVerified=$true;break
   }catch{}
  }
 }catch{$taskError=$_.Exception.GetType().FullName}
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status=if($taskVerified){'OWN_PROCESS_LISTENER_HTTP_BUILD_VERIFIED_NATIVE_G0_PENDING'}else{'HOST_START_NOT_VERIFIED_NO_REPLAY_OR_PROCESS_STOP'};candidateBuildId=$taskImported.candidateBuildId;pid=if($taskProcess){$taskProcess.Id}else{$null};processStartedAt=if($taskStarted){$taskStarted.ToUniversalTime().ToString('o')}else{$null};stage=$taskStage;errorType=$taskError;identityAndHttpVerified=$taskVerified;logDirectory=$taskLogDir;nativeG0Passed=$false;nativeVerified=$false;processesStopped=0;bitwigStarts=0;projectActions=0;noAutomaticRetry=$true}
 $taskBytes=[Text.Encoding]::UTF8.GetBytes(($taskReport|ConvertTo-Json -Compress)+"`n");$taskJournal.Write($taskBytes,0,$taskBytes.Length);$taskJournal.Flush($true)
 if(!$taskVerified){throw 'CONTROLLED_HOST_START_UNVERIFIED: Belege und moeglichen eigenen Prozess erhalten; kein Retry oder Stop.'}
}finally{if($taskJournal){$taskJournal.Dispose()}}
$taskLines=[IO.File]::ReadAllLines($taskJournalPath)
if($taskLines.Length -ne 3 -or ($taskLines[1]|ConvertFrom-Json).pid -ne $taskProcess.Id -or ($taskLines[2]|ConvertFrom-Json).identityAndHttpVerified -ne $true){throw 'CONTROLLED_HOST_START_JOURNAL_READBACK_FAILED'}
$taskReport|ConvertTo-Json -Compress
