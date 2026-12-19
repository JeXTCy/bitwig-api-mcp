[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');httpAvailable=$false;httpBuildId=$null;nativeBuildId=$null;buildMatches=$null;projectName=$null;playing=$null;nativePending=$null;httpPending=$null;nativeBridgeReadback=$false;nativeReadbackSource=$null;oldHttpProcessPresent=[bool](Get-CimInstance Win32_Process -Filter 'ProcessId = 262196');mutationsIssued=0;processesStarted=0;processesStopped=0;securityChanged=$false}
try {
 $taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health' -TimeoutSec 2
 $taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version' -TimeoutSec 2
 $taskReport.httpAvailable=$true;$taskReport.httpBuildId=$taskVersion.buildId;$taskReport.nativeBuildId=$taskHealth.state.buildId;$taskReport.buildMatches=$taskHealth.buildMatches;$taskReport.projectName=$taskHealth.state.projectName;$taskReport.playing=$taskHealth.state.playing;$taskReport.nativePending=$taskHealth.state.pendingCommands;$taskReport.httpPending=$taskHealth.pendingCommands;$taskReport.nativeBridgeReadback=[bool]$taskHealth.bitwigConnected;$taskReport.nativeReadbackSource='HTTP_HEALTH_STATE'
}catch {
 $taskReport.httpFailure='HTTP_UNAVAILABLE';$taskReport.httpListenerCount=@(Get-NetTCPConnection -State Listen -LocalPort 8875 -ErrorAction SilentlyContinue).Count
 $taskListeners=@(Get-NetTCPConnection -State Listen -LocalPort 8876 -ErrorAction SilentlyContinue)
 $taskEstablished=@(Get-NetTCPConnection -State Established -LocalPort 8876 -ErrorAction SilentlyContinue)
 if($taskListeners.Count -eq 1 -and $taskListeners[0].LocalAddress -eq '127.0.0.1' -and $taskEstablished.Count -eq 0){
  $taskOwner=Get-CimInstance Win32_Process -Filter ('ProcessId = '+$taskListeners[0].OwningProcess)
  if($taskOwner.Name -eq 'BitwigStudioApp.exe'){
   $taskClient=[Net.Sockets.TcpClient]::new();$taskReader=$null
   try {
    $taskClient.ReceiveTimeout=2000;$taskClient.Connect('127.0.0.1',8876)
    $taskReader=[IO.StreamReader]::new($taskClient.GetStream(),[Text.Encoding]::UTF8)
    $taskUntil=[DateTime]::UtcNow.AddSeconds(4)
    for($taskLineIndex=0;$taskLineIndex -lt 256 -and [DateTime]::UtcNow -lt $taskUntil;$taskLineIndex++){
     $taskLine=$taskReader.ReadLine();if($null -eq $taskLine){break};$taskEvent=$taskLine|ConvertFrom-Json
     if($taskEvent.event -eq 'state'){
      $taskState=$taskEvent.data;$taskReport.nativeBuildId=$taskState.buildId;$taskReport.projectName=$taskState.projectName;$taskReport.playing=$taskState.playing;$taskReport.nativePending=$taskState.pendingCommands;$taskReport.nativeBridgeReadback=$true;$taskReport.nativeReadbackSource='DIRECT_NATIVE_STATE_EVENT_NO_COMMAND_SENT';$taskReport.nativeObservedAt=$taskState.observedAt;break
     }
    }
   }catch{$taskReport.nativeReadbackFailure='STATE_EVENT_NOT_OBSERVED'}finally{if($taskReader){$taskReader.Dispose()};$taskClient.Dispose()}
  }
 }
}
$taskReport|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\SCENE_NAME_CURRENT_RUNTIME.json') -Encoding utf8
$taskReport|ConvertTo-Json -Depth 5
