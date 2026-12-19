param([switch]$ReplaceOwned)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskNode='C:/Program Files/nodejs/node.exe'
$taskPlanPath=Join-Path $taskRoot 'docs/CC53B7_REOPEN_READONLY_HOST_PLAN_20261019.json'
$taskPlan=Get-Content -LiteralPath $taskPlanPath -Raw|ConvertFrom-Json
function Get-ReopenHash([string]$Path){
 $taskItem=Get-Item -LiteralPath $Path -Force
 if($taskItem.PSIsContainer){throw 'REGULAR_FILE_REQUIRED'}
 $taskAncestor=$taskItem
 while($null -ne $taskAncestor){if(($taskAncestor.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'REDIRECTED_PATH'};if($taskAncestor -is [IO.FileInfo]){$taskAncestor=$taskAncestor.Directory}else{$taskAncestor=$taskAncestor.Parent}}
 (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}
foreach($taskSource in $taskPlan.sources){if((Get-ReopenHash (Join-Path $taskRoot $taskSource.path)) -cne $taskSource.sha256){throw 'REOPEN_HOST_SOURCE_CHANGED'}}
if($taskPlan.mode -cne 'EXPLICIT_NEW_READ_ONLY_HOST_AFTER_OWN_SAVED_REOPEN' -or $taskPlan.personalWorkReadyConfirmed -ne $true -or $taskPlan.nativeActionsAllowed -ne $true){throw 'READ_ONLY_REOPEN_AUTHORITY_MISSING'}
if($taskPlan.controlledHostStartTarget.expectedProjectName -cne 'MCP TEST Native Production cc53b7 20261019'){throw 'REOPEN_OWN_TARGET_MISMATCH'}
if((Get-ReopenHash $taskPlan.controlledHostStartTarget.file) -cne $taskPlan.controlledHostStartTarget.sha256){throw 'OWN_SAVED_FILE_CHANGED'}
if((Get-ReopenHash 'C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension') -cne $taskPlan.candidateArchiveSha256){throw 'INSTALLED_ARCHIVE_CHANGED'}
$taskCheck=& $taskNode (Join-Path $taskRoot 'scripts/check-controlled-native-candidate-20261019.mjs')
if($LASTEXITCODE -ne 0){throw 'CANDIDATE_SOURCE_CHECK_FAILED'}
if(!$ReplaceOwned){[ordered]@{status='REOPEN_HOST_FILES_CHECKED_NO_PROCESS_MUTATION';hostStops=0;hostStarts=0}|ConvertTo-Json -Compress;return}
if(([DateTime]::UtcNow-([datetime]$taskPlan.uiReopenWitness.timestamp).ToUniversalTime()).TotalMinutes -gt 30){throw 'REOPEN_UI_WITNESS_EXPIRED'}
. (Join-Path $PSScriptRoot 'controlled-host-start-policy-20261019.ps1')
$taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
function Assert-ReopenExtensionListener {
 $taskExtensionPorts=@(Get-NetTCPConnection -State Listen|Where-Object {$_.LocalPort -eq 8876})
 if($taskExtensionPorts.Count -ne 1 -or $taskExtensionPorts[0].LocalAddress -ne '127.0.0.1' -or $taskExtensionPorts[0].OwningProcess -ne $taskPlan.bitwig.pid){throw 'EXTENSION_LISTENER_OWNER_CHANGED'}
 $taskBitwig=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskPlan.bitwig.pid)
 if(!(Test-ControlledHostPath $taskBitwig.ExecutablePath $taskPlan.bitwig.executablePath) -or [Math]::Abs(($taskBitwig.CreationDate.ToUniversalTime()-([datetime]$taskPlan.bitwig.startedAt).ToUniversalTime()).TotalSeconds) -gt 2){throw 'BITWIG_PROCESS_CHANGED'}
}
function Assert-OldOwnedHost {
 $taskProcess=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskPlan.oldHost.pid)
 $taskListeners=@(Get-NetTCPConnection -State Listen|Where-Object {$_.LocalPort -in @(8875,8876)})
 $taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 5
 Assert-ControlledHostReceipt -Process $taskProcess -Listeners $taskListeners -Version $taskVersion -ExpectedPid $taskPlan.oldHost.pid -Node $taskNode -Entry $taskPlan.oldHost.entry -StartedAt ([datetime]$taskPlan.oldHost.startedAt) -ReadinessPlanSha256 $taskPlan.oldHost.planSha256
 Assert-ReopenExtensionListener
 $taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 5
 if(!$taskHealth.bitwigConnected -or !$taskHealth.buildMatches -or $taskHealth.pendingCommands -ne 0 -or $taskHealth.state.projectName -cne $taskPlan.controlledHostStartTarget.expectedProjectName -or $taskHealth.state.buildId -cne $taskPlan.candidateBuildId){throw 'REOPEN_OLD_HOST_NOT_IDLE_OWN_SCOPE'}
}
Assert-OldOwnedHost
$taskJournalPath=Join-Path $taskRoot 'docs/CC53B7_REOPEN_READONLY_HOST_REPLACEMENT_20261019.jsonl'
$taskJournal=[IO.File]::Open($taskJournalPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
function Write-ReopenRecord($Value){$taskBytes=[Text.Encoding]::UTF8.GetBytes(($Value|ConvertTo-Json -Compress -Depth 8)+"`n");$taskJournal.Write($taskBytes,0,$taskBytes.Length);$taskJournal.Flush($true)}
try{
 $taskPlanSha=Get-ReopenHash $taskPlanPath
 Write-ReopenRecord ([ordered]@{status='READ_ONLY_REOPEN_HOST_REPLACEMENT_RESERVED';at=[DateTime]::UtcNow.ToString('o');planSha256=$taskPlanSha;oldPid=$taskPlan.oldHost.pid;bitwigStops=0})
 Assert-OldOwnedHost
 if((Get-ReopenHash $taskPlan.controlledHostStartTarget.file) -cne $taskPlan.controlledHostStartTarget.sha256){throw 'OWN_FILE_CHANGED_BEFORE_HOST_STOP'}
 Stop-Process -Id $taskPlan.oldHost.pid -ErrorAction Stop
 Write-ReopenRecord ([ordered]@{status='OWN_OLD_HOST_STOP_REQUESTED_ONCE';pid=$taskPlan.oldHost.pid})
 for($taskWait=0;$taskWait -lt 20;$taskWait++){if(!(Get-Process -Id $taskPlan.oldHost.pid -ErrorAction SilentlyContinue)){break};Start-Sleep -Milliseconds 200}
 if((Get-Process -Id $taskPlan.oldHost.pid -ErrorAction SilentlyContinue) -or @(Get-NetTCPConnection -State Listen|Where-Object {$_.LocalPort -eq 8875}).Count){throw 'OLD_HOST_STOP_NOT_VERIFIED_NO_START'}
 Assert-ReopenExtensionListener
 if((Get-ReopenHash $taskPlanPath) -cne $taskPlanSha){throw 'PLAN_CHANGED_AFTER_STOP'}
 $taskEntry=Join-Path $taskRoot 'scripts/run-cc53b7-reopen-readonly-host-20261019.mjs'
 $taskLog=Join-Path $taskRoot 'logs/cc53b7-reopen-readonly-20261019';New-Item -ItemType Directory -Path $taskLog -ErrorAction Stop|Out-Null
 $taskProcess=Start-Process -FilePath $taskNode -ArgumentList @('--experimental-import-meta-resolve',('"'+$taskEntry+'"'),'--start',$taskPlanSha) -WorkingDirectory $taskRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskLog 'stdout.log') -RedirectStandardError (Join-Path $taskLog 'stderr.log')
 Write-ReopenRecord ([ordered]@{status='NEW_READ_ONLY_HOST_START_RETURNED_NOT_YET_VERIFIED';pid=$taskProcess.Id;startedAt=$taskProcess.StartTime.ToUniversalTime().ToString('o')})
 $taskVerified=$false
 for($taskWait=0;$taskWait -lt 20;$taskWait++){Start-Sleep -Milliseconds 250;try{
  $taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 1
  $taskNative=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskProcess.Id)
  $taskListeners=@(Get-NetTCPConnection -State Listen|Where-Object {$_.LocalPort -eq 8875})
  Assert-ControlledHostReceipt -Process $taskNative -Listeners $taskListeners -Version $taskVersion -ExpectedPid $taskProcess.Id -Node $taskNode -Entry $taskEntry -StartedAt $taskProcess.StartTime -ReadinessPlanSha256 $taskPlanSha
  $taskVerified=$true;break
 }catch{}}
 Write-ReopenRecord ([ordered]@{status=if($taskVerified){'NEW_READ_ONLY_HOST_OS_HTTP_IDENTITY_VERIFIED_G0_PENDING'}else{'NEW_HOST_START_NOT_VERIFIED_NO_RETRY_OR_CLEANUP'};pid=$taskProcess.Id;identityVerified=$taskVerified;nativeG0Passed=$false;bitwigStops=0;extensionChanges=0})
 if(!$taskVerified){throw 'NEW_READ_ONLY_HOST_NOT_VERIFIED'}
 [ordered]@{status='NEW_READ_ONLY_HOST_OS_HTTP_IDENTITY_VERIFIED_G0_PENDING';pid=$taskProcess.Id;hostStops=1;hostStarts=1;bitwigStops=0;extensionChanges=0}|ConvertTo-Json -Compress
}finally{$taskJournal.Dispose()}
