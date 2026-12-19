[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskRuntime=Get-Content -Raw -LiteralPath 'docs\OWN_TRACKED_HTTP_RUNTIME_VERIFICATION.json' | ConvertFrom-Json
 $taskOwn=Get-CimInstance Win32_Process -Filter ('ProcessId='+$taskRuntime.newPid)
 $taskListeners=@(Get-NetTCPConnection -LocalPort 8875 -State Listen -ErrorAction Stop)
 # ConvertFrom-Json can already produce DateTime. Do not reparse its locale-specific string.
 $taskExpectedCreation=if($taskRuntime.creationTimeUtc -is [DateTime]){$taskRuntime.creationTimeUtc.ToUniversalTime()}else{[DateTime]::Parse($taskRuntime.creationTimeUtc,[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::RoundtripKind).ToUniversalTime()}
 if(!$taskOwn -or $taskOwn.ExecutablePath -ne $taskRuntime.executable -or $taskOwn.CommandLine -ne $taskRuntime.commandLine -or $taskOwn.CreationDate.ToUniversalTime().Ticks -ne $taskExpectedCreation.Ticks -or $taskListeners.Count -ne 1 -or $taskListeners[0].LocalAddress -ne '127.0.0.1' -or $taskListeners[0].OwningProcess -ne $taskRuntime.newPid){throw 'Eigener aktueller Prozess/Listener nicht eindeutig bestätigt'}
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OWN_HTTP_PROCESS_READBACK_PASS';pid=$taskOwn.ProcessId;creationTimeUtc=$taskOwn.CreationDate.ToUniversalTime().ToString('o');executable=$taskOwn.ExecutablePath;commandLine=$taskOwn.CommandLine;listener='127.0.0.1:8875';mutations=0}
 $taskReport | ConvertTo-Json | Set-Content -LiteralPath 'docs\PARAMETER_AUTOMATION_OWN_HTTP_PROCESS_READBACK.json' -Encoding utf8
 $taskReport | ConvertTo-Json -Compress
}finally{Pop-Location}
