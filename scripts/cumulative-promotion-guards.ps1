. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
function ConvertTo-PromotionUtc {
 param($Value)
 if($Value -is [DateTime]){return $Value.ToUniversalTime()}
 return [DateTimeOffset]::Parse([string]$Value,[Globalization.CultureInfo]::InvariantCulture).UtcDateTime
}
function Assert-CumulativeOwnHttp {
 param($Start,$Current,$Process,[object[]]$Listeners,$Version,$Health)
 if($Start.pid -ne 55220 -or $Start.httpBuildId -ne $Current.buildId -or $Start.releaseDirectory -ne $Current.releaseDirectory){throw 'OWN_START_RECORD_MISMATCH'}
 $guardTime=ConvertTo-PromotionUtc $Start.processCreation
 if($guardTime.ToString('yyyy-MM-ddTHH:mm:ss.fffffffZ') -ne '2026-10-05T23:07:08.8947680Z'){throw 'OWN_START_TIME_MISMATCH'}
 if(!$Process -or $Process.ProcessId -ne 55220 -or $Process.ExecutablePath -ne $Start.nodeExecutable -or (ConvertTo-PromotionUtc $Process.CreationDate).Ticks -ne $guardTime.Ticks -or $Process.CommandLine -ne ('"'+$Start.nodeExecutable+'" src/server.mjs')){throw 'OWN_PROCESS_IDENTITY_MISMATCH'}
 if(@($Listeners).Count -ne 1 -or $Listeners[0].OwningProcess -ne 55220 -or $Listeners[0].LocalAddress -ne '127.0.0.1' -or $Listeners[0].LocalPort -ne 8875){throw 'OWN_LOOPBACK_LISTENER_MISMATCH'}
 if($Version.buildId -ne $Current.buildId){throw 'OWN_HTTP_BUILD_MISMATCH'}
 if($null -eq $Health.pendingCommands -or $Health.pendingCommands -ne 0){throw 'OWN_HTTP_NOT_QUIET'}
 if($Health.bitwigConnected -eq $true -and ($null -eq $Health.state.pendingCommands -or $Health.state.pendingCommands -ne 0)){throw 'NATIVE_NOT_QUIET'}
 return $guardTime
}
function Assert-CumulativeClosedState {
 param($Presence,[object[]]$NativeListeners,$Health)
 if($Presence.inventoryComplete -ne $true -or $Presence.closedVerified -ne $true){throw 'BITWIG_NOT_CONFIRMED_CLOSED'}
 if(@($NativeListeners).Count -ne 0){throw 'NATIVE_LISTENER_STILL_PRESENT'}
 if($Health.bitwigConnected -ne $false){throw 'NATIVE_NOT_CONFIRMED_DISCONNECTED'}
 if($null -eq $Health.pendingCommands -or $Health.pendingCommands -ne 0){throw 'OWN_HTTP_NOT_QUIET'}
}
