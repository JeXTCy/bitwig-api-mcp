[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskExpectedBuild = '91e6f45f20c24423e651ee43737e636f8e7ce1adbd458b9e38d09827a1cb10df'
$taskExpectedHash = 'AEDCBF6811DEF2018BCE600B07A0636BD1C4263B79C5ECD8814379494ED1F630'
$taskHealth = Invoke-RestMethod 'http://127.0.0.1:8875/health'
$taskVersion = Invoke-RestMethod 'http://127.0.0.1:8875/version'
if ($taskHealth.bitwigConnected -and $taskHealth.buildMatches -and $taskVersion.buildId -eq $taskExpectedBuild -and $taskHealth.state.buildId -eq $taskExpectedBuild) {
    Write-Output 'HTTP und Bitwig laufen bereits auf 91e6; kein Prozess wird beendet.'
    & (Join-Path $PSScriptRoot 'verify-build.ps1')
    return
}
$taskProcess = Get-CimInstance Win32_Process -Filter 'ProcessId = 262196'
$taskListeners = @(Get-NetTCPConnection -State Listen -LocalPort 8875)
if (!$taskProcess -or $taskProcess.ExecutablePath -ne 'C:\Program Files\nodejs\node.exe' -or
    $taskProcess.CommandLine -ne '"C:\Program Files\nodejs\node.exe" src/server.mjs' -or
    $taskProcess.CreationDate.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.ffffffZ') -ne '2026-10-04T21:07:19.813294Z') {
    throw 'Prozessidentitaet stimmt nicht; kein Prozess wird beendet.'
}
if ($taskListeners.Count -ne 1 -or $taskListeners[0].OwningProcess -ne 262196 -or $taskListeners[0].LocalAddress -ne '127.0.0.1') {
    throw 'Listeneridentitaet stimmt nicht; kein Prozess wird beendet.'
}
if (!$taskHealth.bitwigConnected -or $taskHealth.state.buildId -ne $taskExpectedBuild -or
    $taskHealth.pendingCommands -ne 0 -or $taskHealth.state.pendingCommands -ne 0 -or
    $taskHealth.state.projectName -ne 'New 1' -or $taskHealth.state.playing -ne $false) {
    throw 'Host, Projekt oder ausstehende Befehle weichen ab; kein Prozess wird beendet.'
}
foreach ($taskArchive in @((Join-Path $taskRoot 'dist\Bitwig-API-MCP.bwextension'),
    'C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension')) {
    if ((Get-FileHash -LiteralPath $taskArchive -Algorithm SHA256).Hash -ne $taskExpectedHash) {
        throw 'Archivhash stimmt nicht; kein Prozess wird beendet.'
    }
}
$taskBuild = Get-Content -LiteralPath (Join-Path $taskRoot 'build-info.json') -Raw | ConvertFrom-Json
if ($taskBuild.buildId -ne $taskExpectedBuild) { throw 'Source-Build weicht ab; kein Prozess wird beendet.' }
$taskStamp = [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ')
$taskReportPath = Join-Path $taskRoot "docs\HTTP_RESTART_91E6_$taskStamp.json"
$taskReport = [ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');oldPid=262196;newPid=$null;
    status='PREPARED';userAuthorized=$true;identityGuardsPassed=$true;bitwigRestarted=$false;securityChanged=$false}
$taskReport | ConvertTo-Json | Set-Content -LiteralPath $taskReportPath -Encoding utf8
Stop-Process -Id 262196
$taskReport.status = 'OLD_HTTP_STOPPED'
$taskReport | ConvertTo-Json | Set-Content -LiteralPath $taskReportPath -Encoding utf8
$taskNewProcess = Start-Process -FilePath 'C:\Program Files\nodejs\node.exe' -ArgumentList 'src/server.mjs' -WorkingDirectory $taskRoot -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $taskRoot "logs\server-91e6-$taskStamp.out.log") `
    -RedirectStandardError (Join-Path $taskRoot "logs\server-91e6-$taskStamp.err.log")
$taskReport.newPid = $taskNewProcess.Id
$taskReport.status = 'NEW_HTTP_STARTED_NOT_YET_VERIFIED'
$taskNewProcess.Id | Set-Content -LiteralPath (Join-Path $taskRoot 'logs\server.pid')
$taskReport | ConvertTo-Json | Set-Content -LiteralPath $taskReportPath -Encoding utf8
$taskDeadline = [DateTime]::UtcNow.AddSeconds(15)
do {
    try { $taskHealth = Invoke-RestMethod 'http://127.0.0.1:8875/health' } catch { $taskHealth = $null }
    if ($taskHealth -and $taskHealth.bitwigConnected -and $taskHealth.buildMatches -and $taskHealth.state.buildId -eq $taskExpectedBuild) { break }
    Start-Sleep -Milliseconds 250
} while ([DateTime]::UtcNow -lt $taskDeadline)
if (!$taskHealth -or !$taskHealth.bitwigConnected -or !$taskHealth.buildMatches -or $taskHealth.state.buildId -ne $taskExpectedBuild) {
    throw "Neuer HTTP-Prozess gestartet, aber Build-Abgleich offen. Nicht erneut starten. Bericht: $taskReportPath"
}
& (Join-Path $PSScriptRoot 'verify-build.ps1')
$taskReport.status = 'HTTP_AND_NATIVE_BUILD_VERIFIED'
$taskReport.verifiedAt = [DateTime]::UtcNow.ToString('o')
$taskReport | ConvertTo-Json | Set-Content -LiteralPath $taskReportPath -Encoding utf8
Write-Output "Eigener HTTP-Server neu gestartet und 91e6 abgeglichen. Neue PID: $($taskNewProcess.Id)"
