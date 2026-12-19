$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskManifestFile=Join-Path $taskRoot 'docs\INFRASTRUCTURE_RELEASE_PREPARED_20261011.json'
$taskRelease=Get-Content -Raw -LiteralPath $taskManifestFile|ConvertFrom-Json
& node (Join-Path $PSScriptRoot 'check-current-release.mjs') $taskManifestFile
if($LASTEXITCODE){throw 'Kandidatenprüfung fehlgeschlagen'}
$taskCurrentFile=Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'
$taskPrevious=Get-Content -Raw -LiteralPath $taskCurrentFile|ConvertFrom-Json
if($taskPrevious.buildId -ne $taskRelease.previousBuildId){throw 'Release-Vorwert verändert'}
$taskTarget=$taskRelease.extensionDestination
if((Get-FileHash -LiteralPath $taskTarget).Hash.ToLowerInvariant() -ne $taskRelease.expectedInstalledBeforeSha256){throw 'Zieldatei verändert'}
if(Get-CimInstance Win32_Process | Where-Object Name -Match '^Bitwig'){throw 'Bitwig läuft; kein Austausch'}
$taskConnection=Get-NetTCPConnection -LocalPort 8875 -State Listen -ErrorAction SilentlyContinue
if(!$taskConnection -or $taskConnection.OwningProcess -ne 155160){throw 'HTTP-Prozess entspricht nicht dem frisch inventarisierten Vorwert'}
$taskProcess=Get-CimInstance Win32_Process -Filter 'ProcessId=155160'
if($taskProcess.ExecutablePath -ne 'C:\Program Files\nodejs\node.exe' -or $taskProcess.CommandLine -ne ('"C:\Program Files\nodejs\node.exe" "'+(Join-Path $taskRoot 'scripts\start-current-release.mjs')+'"') -or $taskProcess.CreationDate.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss') -ne '2026-10-11T12:21:44'){throw 'Prozessidentität verändert'}
$taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health'
if($taskHealth.bitwigConnected -ne $false -or $taskHealth.pendingCommands -ne 0){throw 'Laufende native Verbindung oder Auftrag; kein Prozessstopp'}
$taskBackup=Join-Path $taskRoot 'logs\infrastructure-install-20261011'
New-Item -ItemType Directory -Path $taskBackup -ErrorAction Stop|Out-Null
Copy-Item -LiteralPath $taskTarget -Destination (Join-Path $taskBackup 'before.bwextension')
Copy-Item -LiteralPath $taskCurrentFile -Destination (Join-Path $taskBackup 'CURRENT_RELEASE.before.json')
if((Get-FileHash -LiteralPath (Join-Path $taskBackup 'before.bwextension')).Hash.ToLowerInvariant() -ne $taskRelease.expectedInstalledBeforeSha256){throw 'Sicherungsbytes stimmen nicht'}
Stop-Process -Id $taskProcess.ProcessId -ErrorAction Stop
Wait-Process -Id $taskProcess.ProcessId -Timeout 10 -ErrorAction SilentlyContinue
if(Get-NetTCPConnection -LocalPort 8875,8876 -State Listen -ErrorAction SilentlyContinue){throw 'Ports nicht frei; keine Installation'}
$taskInstalled=$false
try{
 Copy-Item -LiteralPath $taskRelease.archive -Destination $taskTarget -ErrorAction Stop
 if((Get-FileHash -LiteralPath $taskTarget).Hash.ToLowerInvariant() -ne $taskRelease.archiveSha256){throw 'Installierte Bytes nicht bestätigt'}
 $taskRelease.installed=$true;$taskRelease.installationScope='INSTALLED_FILE_HASH_VERIFIED_NATIVE_PENDING'
 $taskRelease|ConvertTo-Json -Depth 12|Set-Content -LiteralPath $taskCurrentFile -Encoding utf8NoBOM
 & node (Join-Path $PSScriptRoot 'check-current-release.mjs');if($LASTEXITCODE){throw 'Neue Auswahlprüfung fehlgeschlagen'}
 $taskInstalled=$true
}catch{
 # Roll back only our confirmed pre-state, while Bitwig is still closed.
 if(Get-CimInstance Win32_Process | Where-Object Name -Match '^Bitwig'){throw 'Bitwig während Kopie gestartet; keine automatische Rückkopie'}
 Copy-Item -LiteralPath (Join-Path $taskBackup 'before.bwextension') -Destination $taskTarget
 Copy-Item -LiteralPath (Join-Path $taskBackup 'CURRENT_RELEASE.before.json') -Destination $taskCurrentFile
 if((Get-FileHash -LiteralPath $taskTarget).Hash.ToLowerInvariant() -ne $taskRelease.expectedInstalledBeforeSha256){throw 'Rollback nicht hashbestätigt'}
 throw
}
if($taskInstalled){
 $taskNewProcess=Start-Process -FilePath 'C:\Program Files\nodejs\node.exe' -ArgumentList @('"'+(Join-Path $taskRoot 'scripts\start-current-release.mjs')+'"') -WorkingDirectory $taskRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $taskBackup 'server.stdout.log') -RedirectStandardError (Join-Path $taskBackup 'server.stderr.log')
 [ordered]@{status='INSTALLED_AND_RELEASE_SELECTED_NATIVE_PENDING';buildId=$taskRelease.buildId;sha256=(Get-FileHash -LiteralPath $taskTarget).Hash.ToLowerInvariant();bytes=(Get-Item -LiteralPath $taskTarget).Length;sourceTimestamp=(Get-Item -LiteralPath $taskRelease.archive).LastWriteTimeUtc.ToString('o');targetTimestamp=(Get-Item -LiteralPath $taskTarget).LastWriteTimeUtc.ToString('o');backup=$taskBackup;serverPid=$taskNewProcess.Id;processesStopped=@(155160);securityChanged=$false;nativeVerified=$false}|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\INFRASTRUCTURE_INSTALLATION_20261011.json') -Encoding utf8NoBOM
 Write-Output ('Extensionbytes bestätigt; neuer eigener HTTP-Prozess '+$taskNewProcess.Id)
}
