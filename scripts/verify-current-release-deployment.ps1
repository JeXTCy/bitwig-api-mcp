[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $taskRoot 'scripts\current-release-common.ps1')
$taskRelease=Get-CheckedCurrentRelease
$taskInstall=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_INSTALLATION.json')|ConvertFrom-Json
$taskStart=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json')|ConvertFrom-Json
$taskManifest='docs\SCENE_NAME_PACKAGE_MANIFEST.json'
if((Get-FileHash -LiteralPath (Join-Path $taskRoot $taskManifest)).Hash.ToLowerInvariant() -ne '41c652139ad106bfaa6a5ff2df2879448217dba326d8c5af7d52fed11028fab3'){throw 'Historisches Paketmanifest verändert'}
$taskOld=Get-Content -Raw -LiteralPath (Join-Path $taskRoot $taskManifest)|ConvertFrom-Json
foreach($taskEntry in $taskOld.entries){
 if((Get-CurrentReleaseInstalledHash $taskEntry.source) -ne $taskEntry.expectedSourceSha256){throw 'Historische Paketquelle verändert'}
 $taskWanted=if($taskEntry.kind -eq 'bitwig_extension'){$taskRelease.archiveSha256}else{$taskEntry.expectedTargetBeforeSha256}
 if((Get-CurrentReleaseInstalledHash $taskEntry.target) -ne $taskWanted){throw 'Paket-Ziel entspricht nicht dem dokumentierten neuen bzw. erhaltenen Stand'}
}
if((Get-CurrentReleaseInstalledHash $taskInstall.target) -ne $taskRelease.archiveSha256 -or (Get-CurrentReleaseInstalledHash $taskInstall.backup) -ne $taskInstall.beforeSha256){throw 'Installations-/Sicherungshash nicht bestätigt'}
$taskProcess=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskStart.pid)
$taskListener=Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue
# PowerShell 7 converts JSON ISO timestamps to DateTime; compare exact UTC ticks,
# preserving subsecond precision instead of comparing formatted string representations.
$taskRecordedTime=if($taskStart.processCreation -is [DateTime]){$taskStart.processCreation.ToUniversalTime()}else{[DateTime]::Parse($taskStart.processCreation,[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::RoundtripKind).ToUniversalTime()}
if(!$taskProcess -or $taskProcess.ExecutablePath -ne $taskStart.nodeExecutable -or $taskProcess.CreationDate.ToUniversalTime().Ticks -ne $taskRecordedTime.Ticks -or @($taskListener|Where-Object {$_.OwningProcess -eq $taskStart.pid -and $_.LocalAddress -eq '127.0.0.1'}).Count -ne 1){throw 'Eigener Prozess oder Loopbacklistener seit Start verändert'}
$taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 3
$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 3
$taskQuietReads=1
for($taskQuietAttempt=0;$taskQuietAttempt -lt 40 -and $taskHealth.pendingCommands -gt 0 -and $taskHealth.bitwigConnected -and $taskHealth.buildMatches;$taskQuietAttempt++){
 Start-Sleep -Milliseconds 125
 $taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 3
 $taskQuietReads++
}
if($taskVersion.buildId -ne $taskRelease.buildId -or $taskHealth.pendingCommands -ne 0){throw 'HTTP-Build oder Pending-Zustand nicht bestätigt'}
$taskBitwig=@(Get-CimInstance Win32_Process -Filter "Name='BitwigStudioApp.exe' OR Name='BitwigStudio.exe'")
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_INSTALLED_AND_HTTP_INDEPENDENTLY_VERIFIED';buildId=$taskRelease.buildId;installedHashVerified=$true;backupHashVerified=$true;pid=$taskStart.pid;processIdentityVerified=$true;loopbackListenerVerified=$true;httpBuildVerified=$true;bitwigProcessCount=$taskBitwig.Count;bitwigConnected=[bool]$taskHealth.bitwigConnected;nativeBuildId=if($taskHealth.state){$taskHealth.state.buildId}else{$null};pendingCommands=$taskHealth.pendingCommands;oldPackageManifestAndSourcesUnchanged=$true;otherThreePackageTargetsUnchanged=$true;oldExtensionTargetIntentionallyUpdated=$true;oldInstallerTargetGuardNowRejectsThisRelease=$true;loadedCandidateVerified=([bool]$taskHealth.bitwigConnected -and [bool]$taskHealth.buildMatches);fullGoalComplete=$false;securityChanged=$false;processesStopped=0}
$taskReport.quietHealthReads=$taskQuietReads
$taskReport|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_DEPLOYMENT_FINAL.json') -Encoding utf8
$taskReport|ConvertTo-Json -Depth 5 -Compress
