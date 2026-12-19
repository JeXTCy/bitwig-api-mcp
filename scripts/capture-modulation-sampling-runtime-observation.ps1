$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskStatus='UNKNOWN'
$taskListeners=@()
try{
 $taskAllListeners=@(Get-NetTCPConnection -State Listen -ErrorAction Stop)
 foreach($taskListener in $taskAllListeners | Where-Object {$_.LocalPort -in @(8875,8876)}){
  $taskListeners+=[ordered]@{address=$taskListener.LocalAddress;port=$taskListener.LocalPort;owningProcessId=$taskListener.OwningProcess}
 }
 $taskStatus=if($taskListeners.Count){'EXPECTED_PORT_LISTENERS_OBSERVED'}else{'NO_EXPECTED_PORT_LISTENERS_OBSERVED'}
}catch{$taskStatus='LISTENER_INVENTORY_UNKNOWN'}
$taskObservation=[ordered]@{status=$taskStatus;timestamp=[DateTime]::UtcNow.ToString('o');expectedPorts=@(8875,8876);listeners=$taskListeners;readOnlyWindowsNetworkInventory=$true;httpRequestsIssued=0;nativeDawCommandsIssued=0;nativeBitwigVerified=$false;loadedExtensionBuildId=$null;projectIdentity=$null;connectionVerified=$false;meaning='Only local listening sockets at expected ports were inventoried. No inference about loaded extension, active project, Bitwig process, GUI, or other possible endpoints.'}
$taskObservation | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $taskRoot 'docs/MODULATION_SAMPLING_RUNTIME_OBSERVATION_20261013.json') -Encoding utf8
[pscustomobject]@{status=$taskStatus;expectedPortListeners=$taskListeners.Count;httpRequestsIssued=0;nativeBitwigVerified=$false} | ConvertTo-Json -Compress
