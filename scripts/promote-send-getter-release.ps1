[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDoc=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\SEND_GETTER_CANDIDATE_DOCUMENTATION.json')|ConvertFrom-Json
$taskManifestPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'
$taskOld=Get-Content -Raw -LiteralPath $taskManifestPath|ConvertFrom-Json
$taskNew=Get-Content -Raw -LiteralPath $taskDoc.stagedManifestPath|ConvertFrom-Json
$taskStartPath=Join-Path $taskRoot 'docs\CURRENT_RELEASE_HTTP_START.json'
$taskStart=Get-Content -Raw -LiteralPath $taskStartPath|ConvertFrom-Json
$taskHash={param($p)(Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLowerInvariant()}
if((& $taskHash $taskManifestPath) -ne $taskDoc.currentManifestBeforeSha256 -or (& $taskHash $taskDoc.stagedManifestPath) -ne $taskDoc.stagedManifestSha256){throw 'Manifest-Vorwert oder Kandidat verändert'}
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs') $taskDoc.stagedManifestPath
if($LASTEXITCODE){throw 'Kandidatenmanifest nicht validiert'}
if((& $taskHash $taskOld.extensionDestination) -ne $taskNew.archiveSha256 -or (& $taskHash $taskDoc.installedBackup.path) -ne $taskOld.archiveSha256){throw 'Installation oder Sicherung nicht bestätigt'}
if(@(Get-CimInstance Win32_Process -Filter "Name='BitwigStudioApp.exe' OR Name='BitwigStudio.exe'").Count){throw 'Bitwig läuft; kein Neustart'}
if(Get-NetTCPConnection -LocalPort 8876 -State Listen -ErrorAction SilentlyContinue){throw 'Native Brücke aktiv; kein Neustart'}
if($taskStart.pid -ne 41332 -or $taskStart.httpBuildId -ne $taskOld.buildId -or $taskStart.releaseDirectory -ne $taskOld.releaseDirectory){throw 'Eigener Startnachweis abweichend'}
$taskProcess=Get-CimInstance Win32_Process -Filter 'ProcessId=41332'
$taskRecorded=if($taskStart.processCreation -is [DateTime]){$taskStart.processCreation.ToUniversalTime()}else{[DateTime]::Parse($taskStart.processCreation).ToUniversalTime()}
$taskListeners=@(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue)
if(!$taskProcess -or $taskProcess.ExecutablePath -ne $taskStart.nodeExecutable -or $taskProcess.CreationDate.ToUniversalTime().Ticks -ne $taskRecorded.Ticks -or $taskProcess.CommandLine -ne ('"'+$taskStart.nodeExecutable+'" src/server.mjs') -or $taskListeners.Count -ne 1 -or $taskListeners[0].OwningProcess -ne 41332 -or $taskListeners[0].LocalAddress -ne '127.0.0.1'){throw 'PID/CreationTime/Exe/Command/Listener entsprechen nicht exakt unserem Prozess'}
$taskHeaders=@{};if($env:BITWIG_MCP_TOKEN){$taskHeaders.Authorization='Bearer '+$env:BITWIG_MCP_TOKEN}
$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -Headers $taskHeaders -TimeoutSec 3
$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -Headers $taskHeaders -TimeoutSec 3
if($taskVersion.buildId -ne $taskOld.buildId -or $taskHealth.pendingCommands -ne 0 -or $taskHealth.bitwigConnected){throw 'Alter Build, leere Queue oder getrennte DAW nicht bestätigt'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SEND_GETTER_PROMOTION_PREFLIGHT_PASS';previousBuildId=$taskOld.buildId;buildId=$taskNew.buildId;previousPid=41332;previousProcessCreation=$taskStart.processCreation;exactOwnProcessVerified=$true;processesStopped=0;manifestSelected=$false;httpStarted=$false;nativeCandidateVerified=$false;securityChanged=$false;bitwigStarted=$false;fullGoalComplete=$false}
$taskReportPath=Join-Path $taskRoot 'docs\SEND_GETTER_PROMOTION_EXECUTION.json'
$taskSave={ $taskReport|ConvertTo-Json -Depth 5|Set-Content -LiteralPath $taskReportPath -Encoding utf8 }
& $taskSave
if($CheckOnly){$taskReport|ConvertTo-Json -Compress;return}
$taskBackup=Join-Path $taskRoot 'docs\send-getter-install-backup-08b3125df252'
foreach($taskName in @('CURRENT_RELEASE_HTTP_START.json','CURRENT_RELEASE_INSTALLATION.json','CURRENT_RELEASE_DEPLOYMENT_FINAL.json','CURRENT_RELEASE_FINAL_VERIFICATION.json','CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json','CURRENT_RELEASE_VAULT_READBACK.json')){ $taskSource=Join-Path $taskRoot ('docs\'+$taskName); if(Test-Path -LiteralPath $taskSource){Copy-Item -LiteralPath $taskSource -Destination (Join-Path $taskBackup $taskName) -ErrorAction Stop} }
$taskHandle=[Diagnostics.Process]::GetProcessById(41332)
$taskHandleTicks=$taskHandle.StartTime.ToUniversalTime().Ticks
if(($taskHandleTicks-($taskHandleTicks%10)) -ne $taskRecorded.Ticks){throw 'Prozessidentität unmittelbar vor Stop geändert'}
$taskHandle.Kill()
if(!$taskHandle.WaitForExit(10000)){throw 'Eigener Prozess nicht beendet; kein weiterer Start'}
$taskReport.processesStopped=1;$taskReport.status='SEND_GETTER_EXACT_OWN_HTTP_STOPPED';& $taskSave
if(Get-NetTCPConnection -LocalPort 8875 -State Listen -ErrorAction SilentlyContinue){throw 'Port jetzt fremd belegt; kein Reclaim'}
if((& $taskHash $taskManifestPath) -ne $taskDoc.currentManifestBeforeSha256){throw 'Manifest während Neustart verändert'}
Copy-Item -LiteralPath $taskDoc.stagedManifestPath -Destination $taskManifestPath -ErrorAction Stop
if((& $taskHash $taskManifestPath) -ne $taskDoc.stagedManifestSha256){throw 'Manifestwechsel nicht bestätigt'}
$taskReport.manifestSelected=$true;$taskReport.status='SEND_GETTER_MANIFEST_SELECTED';& $taskSave
Copy-Item -LiteralPath (Join-Path $taskRoot 'docs\SEND_GETTER_INSTALLATION.json') -Destination (Join-Path $taskRoot 'docs\CURRENT_RELEASE_INSTALLATION.json') -ErrorAction Stop
& (Join-Path $taskRoot 'start-current-release.ps1')
if(!$?){throw 'Eigener HTTP-Start fehlgeschlagen; kein blinder zweiter Start'}
$taskNewStart=Get-Content -Raw -LiteralPath $taskStartPath|ConvertFrom-Json
if(!$taskNewStart.httpVerified -or $taskNewStart.httpBuildId -ne $taskNew.buildId){throw 'Neuer HTTP nicht bestätigt'}
$taskReport.httpStarted=$true;$taskReport.pid=$taskNewStart.pid;$taskReport.processCreation=$taskNewStart.processCreation;$taskReport.status='SEND_GETTER_INSTALLED_SELECTED_AND_OWN_HTTP_VERIFIED';$taskReport.timestamp=[DateTime]::UtcNow.ToString('o');& $taskSave
$taskReport|ConvertTo-Json -Depth 5 -Compress
