$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskCommand=(Get-Command ffmpeg.exe -ErrorAction Stop).Source
$taskItem=Get-Item -LiteralPath $taskCommand
$taskExecutable=if($taskItem.LinkType -eq 'SymbolicLink'){$taskItem.Target}else{$taskCommand}
$taskHash=(Get-FileHash -LiteralPath $taskExecutable -Algorithm SHA256).Hash.ToLowerInvariant()
function Invoke-TaskMetadata([string[]]$taskArguments){
 $taskStart=[Diagnostics.ProcessStartInfo]::new($taskExecutable);$taskStart.UseShellExecute=$false;$taskStart.CreateNoWindow=$true;$taskStart.RedirectStandardOutput=$true;$taskStart.RedirectStandardError=$true
 foreach($taskArgument in $taskArguments){$taskStart.ArgumentList.Add($taskArgument)}
 $taskProcess=[Diagnostics.Process]::new();$taskProcess.StartInfo=$taskStart
 try{if(!$taskProcess.Start()){throw 'Eigenen Metadatenprozess nicht gestartet'};$taskOut=$taskProcess.StandardOutput.ReadToEndAsync();$taskErr=$taskProcess.StandardError.ReadToEndAsync();$taskTimeout=!$taskProcess.WaitForExit(5000);if($taskTimeout){$taskProcess.Kill($true);$taskProcess.WaitForExit()};$taskText=$taskOut.GetAwaiter().GetResult()+$taskErr.GetAwaiter().GetResult();if($taskText.Length -gt 262144){throw 'Metadatenbudget überschritten'};return [ordered]@{arguments=$taskArguments;exitCode=$taskProcess.ExitCode;timedOut=$taskTimeout;text=$taskText;ownedProcessExited=$taskProcess.HasExited}}
 finally{$taskProcess.Dispose()}
}
$taskVersion=Invoke-TaskMetadata -taskArguments @('-version')
$taskFormats=Invoke-TaskMetadata -taskArguments @('-hide_banner','-devices')
$taskDevices=Invoke-TaskMetadata -taskArguments @('-hide_banner','-list_devices','true','-f','dshow','-i','dummy')
$taskNames=@([regex]::Matches($taskDevices.text,'(?m)^\[(?:dshow|in#0) @[^\r\n]*\]\s+"([^"\r\n]+)" \(audio\)')|ForEach-Object {$_.Groups[1].Value})
if($taskDevices.timedOut -or !$taskNames.Count -or $taskDevices.text -match '(?m)^Input #'){throw 'Reine Audio-Geräteinventur nicht bestätigt'}
$taskRows=@(Get-CimInstance Win32_SoundDevice|Select-Object Name,Status,Manufacturer)
$taskSame=(Get-FileHash -LiteralPath $taskExecutable -Algorithm SHA256).Hash.ToLowerInvariant() -eq $taskHash
if(!$taskSame){throw 'Programmdatei wurde während Inventur geändert'}
[ordered]@{status='WINDOWS_AUDIO_CAPTURE_TOOLCHAIN_METADATA_OBSERVED';timestamp=[DateTime]::UtcNow.ToString('o');ffmpeg=[ordered]@{commandPath=$taskCommand;executable=$taskExecutable;sha256=$taskHash;version=($taskVersion.text -split '\r?\n')[0];unchangedAfterRead=$taskSame;directShowInputPresent=[bool]($taskFormats.text -match '(?m)^ D\s+dshow\s');wasapiInputPresent=[bool]($taskFormats.text -match '(?m)^ D\s+wasapi\s')};audioInputNames=$taskNames;windowsSoundDevices=$taskRows;deviceEnumeration=[ordered]@{arguments=$taskDevices.arguments;exitCode=$taskDevices.exitCode;ownedProcessExited=$taskDevices.ownedProcessExited;timedOut=$taskDevices.timedOut;expectedDummyInputRejected=[bool]($taskDevices.text -match 'Error opening input.*dummy');outputFileSpecified=$false;rawDeviceIdentifiersStored=$false;cameraNamesStored=$false};audioCaptured=$false;bitwigOutputRoutingVerified=$false;loopbackSourceVerified=$false;devicesChanged=0;driversInstalled=0;nativeBitwigVerified=$false;sourceDocumentation='https://ffmpeg.org/ffmpeg-devices.html#dshow';nextRequirement='Explizite Aufnahmequelle und unabhängiger Bitwig-Ausgabe-/Testprojektbezug fehlen; weder Geräteliste noch Virtual Audio Cable beweisen eine funktionierende Route.'}|ConvertTo-Json -Depth 7|Set-Content -LiteralPath (Join-Path $taskRoot 'docs/WINDOWS_AUDIO_CAPTURE_TOOLCHAIN_20261014.json') -Encoding utf8
Write-Output ('WINDOWS_AUDIO_METADATA_OBSERVED audioInputs='+$taskNames.Count+' dshow='+[bool]($taskFormats.text -match '(?m)^ D\s+dshow\s')+' captured=false routingVerified=false')
