[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskManifest=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\SCENE_NAME_PACKAGE_MANIFEST.json') -Raw|ConvertFrom-Json
if($taskManifest.status -ne 'SCENE_NAME_PACKAGE_STAGED_NOT_APPLIED' -or $taskManifest.entries.Count -ne 4){throw 'Geprüftes Vier-Dateien-Paket fehlt.'}
$taskAllowedTargets=@('C:\Users\JeXTCy-Razer\Documents\Obsidian Knowledge Hub\06_Musik\Bitwig API MCP Handover.md','C:\Users\JeXTCy-Razer\Documents\Obsidian Knowledge Hub\06_Musik\Bitwig API MCP Scene-Namensreadback.md','C:\Users\JeXTCy-Razer\Documents\Obsidian Knowledge Hub\99_System\Agent_Status\AGENT_STATUS.md','C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension')
$taskItems=@();foreach($taskEntry in $taskManifest.entries){
 $taskSource=[IO.Path]::GetFullPath($taskEntry.source);$taskTarget=[IO.Path]::GetFullPath($taskEntry.target)
 if(!$taskSource.StartsWith([IO.Path]::GetFullPath($taskRoot)+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase) -or $taskTarget -notin $taskAllowedTargets){throw 'Paketpfad außerhalb der vier ausdrücklich benannten Dateien.'}
 if((Get-FileHash -LiteralPath $taskSource -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskEntry.expectedSourceSha256){throw 'Quelldatei seit Prüfung verändert.'}
 $taskBefore=$null;if(Test-Path -LiteralPath $taskTarget){$taskBefore=(Get-FileHash -LiteralPath $taskTarget -Algorithm SHA256).Hash.ToLowerInvariant()}
 if($taskBefore -ne $taskEntry.expectedSourceSha256 -and $taskBefore -ne $taskEntry.expectedTargetBeforeSha256){throw 'Zieldatei wurde zwischenzeitlich verändert; nichts überschrieben.'}
 $taskItems+=@{source=$taskSource;target=$taskTarget;before=$taskBefore;desired=$taskEntry.expectedSourceSha256;alreadyMatches=($taskBefore -eq $taskEntry.expectedSourceSha256)}
}
if(@($taskItems|Where-Object {!$_.alreadyMatches}).Count){
 $taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -TimeoutSec 3
 if(!$taskHealth.bitwigConnected -or $taskHealth.state.projectName -ne 'New 1' -or $taskHealth.state.playing -ne $false -or $taskHealth.state.pendingCommands -ne 0 -or $taskHealth.pendingCommands -ne 0){throw 'Bitwig-/Projekt-/Pending-Abgleich geändert; kein Kopieren.'}
}
$taskStamp=[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ');$taskBackupRoot=Join-Path $taskRoot ('docs\manual-package-backups\'+$taskStamp);New-Item -ItemType Directory -Path $taskBackupRoot|Out-Null
$taskResults=@();$taskIndex=0
foreach($taskItem in $taskItems){
 $taskIndex++;$taskFresh=$null;if(Test-Path -LiteralPath $taskItem.target){$taskFresh=(Get-FileHash -LiteralPath $taskItem.target -Algorithm SHA256).Hash.ToLowerInvariant()}
 if($taskFresh -eq $taskItem.desired){$taskResults+=@{target=$taskItem.target;status='ALREADY_MATCHES';sha256=$taskFresh};continue}
 if($taskFresh -ne $taskItem.before){throw 'Ziel änderte sich beim Kopieren; weitere Dateien nicht überschrieben.'}
 if($null -ne $taskFresh){$taskBackup=Join-Path $taskBackupRoot ($taskIndex.ToString()+'-'+[IO.Path]::GetFileName($taskItem.target));Copy-Item -LiteralPath $taskItem.target -Destination $taskBackup;if((Get-FileHash -LiteralPath $taskBackup -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskFresh){throw 'Sicherung nicht bestätigt.'}}
 Copy-Item -LiteralPath $taskItem.source -Destination $taskItem.target
 $taskAfter=(Get-FileHash -LiteralPath $taskItem.target -Algorithm SHA256).Hash.ToLowerInvariant();if($taskAfter -ne $taskItem.desired){throw 'Zielhash nach Kopieren abweichend.'}
 $taskResults+=@{target=$taskItem.target;status='COPIED_AND_HASH_VERIFIED';sha256=$taskAfter}
}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='FOUR_PACKAGE_FILES_HASH_VERIFIED';buildId=$taskManifest.buildId;results=$taskResults;backupDirectory=$taskBackupRoot;runtimeVerified=$false;processesStopped=0;bitwigRestarted=$false;securityChanged=$false}
$taskReport|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\SCENE_NAME_MANUAL_PACKAGE_APPLIED.json') -Encoding utf8
Write-Output 'Vier Dateien kopiert und per Hash geprüft. Keine Prozesse beendet; Bitwig-Runtime noch durch den Agenten zu prüfen.'
