$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskSelected=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE.json') -Raw | ConvertFrom-Json
$taskPaths=@((Join-Path $taskRoot 'docs\CURRENT_RELEASE.json'),$taskSelected.archive,$taskSelected.extensionDestination,(Join-Path $taskRoot 'docs\REFERENCE_TOOL_COMPARISON.json'))
$taskHashes=@(foreach($taskPath in $taskPaths){$taskFile=Get-Item -LiteralPath $taskPath;[ordered]@{path=$taskFile.FullName;sha256=(Get-FileHash -LiteralPath $taskFile.FullName -Algorithm SHA256).Hash.ToLowerInvariant();bytes=$taskFile.Length}})
$taskListeners=@(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object {$_.LocalPort -in @(8875,8876)} | Select-Object LocalAddress,LocalPort,OwningProcess)
[ordered]@{status='DURATION_QUANTIZE_READ_ONLY_INSTALL_AND_SOCKET_OBSERVATION';timestamp=[DateTime]::UtcNow.ToString('o');files=$taskHashes;expectedPorts=@(8875,8876);listeners=$taskListeners;httpRequestsIssued=0;dawRequestsIssued=0;loadedBuildId=$null;currentProject=$null;installedNewCandidate=$false;nativeBitwigVerified=$false;guiResumed=$false;processesStopped=0;interpretation='Socket inventory alone does not confirm DAW process, project, protocol connection or loaded extension.'}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\DURATION_QUANTIZE_RUNTIME_OBSERVATION_20261013.json') -Encoding utf8
Write-Output ('DURATION_QUANTIZE_READ_ONLY_OBSERVATION listeners='+$taskListeners.Count+' loadedBuild=UNKNOWN requests=0')
