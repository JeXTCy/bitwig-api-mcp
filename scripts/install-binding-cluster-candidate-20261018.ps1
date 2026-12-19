[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
Push-Location $taskRoot
try {
 $taskCheck=& node scripts/check-binding-cluster-candidate-20261018.mjs
 if($LASTEXITCODE){throw 'Frozen candidate, product source, archive or fallback verification failed'}
 $taskCandidate=$taskCheck | ConvertFrom-Json
 $taskTarget='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'
 $taskBefore=(Get-FileHash -LiteralPath $taskTarget).Hash.ToLower()
 if($taskBefore -ne $taskCandidate.fallbackSha256){throw 'Installed archive differs from the explicitly verified prior value; no copy'}
 $taskPresence=Get-BitwigProcessPresence
 $taskListeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object {$_.LocalPort -in @(8875,8876)} | Select-Object LocalAddress,LocalPort,OwningProcess)
 $taskPreflight=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status=if(!$taskPresence.closedVerified){'BLOCKED_BITWIG_RUNNING_NO_COPY'}elseif($taskListeners.Count){'BLOCKED_OWN_PORTS_NOT_IDLE_NO_COPY'}else{'CANDIDATE_INSTALL_PREFLIGHT_VERIFIED'};checkOnly=[bool]$CheckOnly;candidateBuildId=$taskCandidate.buildId;archive=$taskCandidate.archive;archiveSha256=$taskCandidate.archiveSha256;target=$taskTarget;installedBeforeSha256=$taskBefore;fallback=$taskCandidate.fallback;fallbackSha256=$taskCandidate.fallbackSha256;processPresence=$taskPresence;listeners=$taskListeners;processesStopped=0;personalProjectSaved=$false;personalProjectClosed=$false;copied=$false;nativeVerified=$false;secondBrainSynced=$false}
 $taskPreflight | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath 'docs/BINDING_CLUSTER_INSTALL_PREFLIGHT_20261018.json' -Encoding utf8
 if(!$taskPresence.closedVerified){throw 'Regular closed-Bitwig gate remains enforced. Protect New1; no saving, discard, process kill or copy performed.'}
 if($taskListeners.Count){throw 'Own MCP/bridge ports are not confirmed idle; no processes stopped or archive copied'}
 if($CheckOnly){Write-Output 'CANDIDATE_INSTALL_PREFLIGHT_PASS_NO_COPY';return}
 $taskReportPath='docs/BINDING_CLUSTER_INSTALLATION_20261018.json'
 if(Test-Path -LiteralPath $taskReportPath){throw 'Installation evidence already exists; inspect it before any repeat'}
 if(!(Get-BitwigProcessPresence).closedVerified){throw 'Bitwig process appeared before copy'}
 if((Get-FileHash -LiteralPath $taskTarget).Hash.ToLower() -ne $taskBefore){throw 'Installed target changed after preflight'}
 if((Get-FileHash -LiteralPath $taskCandidate.archive).Hash.ToLower() -ne $taskCandidate.archiveSha256){throw 'Frozen candidate changed before copy'}
 $taskCopied=$false;$taskError=$null
 try{Copy-Item -LiteralPath $taskCandidate.archive -Destination $taskTarget -ErrorAction Stop;$taskCopied=$true}catch{$taskError=$_.Exception.GetType().FullName}
 $taskActual=(Get-FileHash -LiteralPath $taskTarget).Hash.ToLower()
 $taskVerified=$taskCopied -and $taskActual -eq $taskCandidate.archiveSha256
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status=if($taskVerified){'CANDIDATE_FILE_INSTALLED_HASH_VERIFIED_NOT_LOADED'}else{'COPY_NOT_VERIFIED_NO_AUTOMATIC_RETRY'};candidateBuildId=$taskCandidate.buildId;archive=$taskCandidate.archive;expectedSha256=$taskCandidate.archiveSha256;actualSha256=$taskActual;beforeSha256=$taskBefore;fallback=$taskCandidate.fallback;fallbackSha256=(Get-FileHash -LiteralPath $taskCandidate.fallback).Hash.ToLower();fallbackReusedNoRedundantBackup=$true;copied=$taskCopied;errorType=$taskError;processesStopped=0;personalProjectSaved=$false;loadedInBitwig=$false;nativeVerified=$false;currentReleasePointerChanged=$false;secondBrainSynced=$false;fullGoalComplete=$false}
 $taskReport | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $taskReportPath -Encoding utf8
 if(!$taskVerified){throw 'Installation not independently hash-confirmed; preserve actual file state and report, no automatic repeat'}
 $taskReport | ConvertTo-Json -Compress
} finally {Pop-Location}
