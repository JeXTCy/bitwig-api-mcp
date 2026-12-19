$ErrorActionPreference='Stop'
$g5Root=Split-Path $PSScriptRoot -Parent
$g5Dev=Join-Path $g5Root 'release-candidates/note-preflight-evidence-20261010'
$g5Start=Get-Content -LiteralPath (Join-Path $g5Root 'docs/G5_SEND_GUARD_FULL_BUILD_PRESTART_20261015.json') -Raw | ConvertFrom-Json
$g5Processes=@(Get-CimInstance Win32_Process)
if(@($g5Processes | Where-Object { $_.Name -match '^Bitwig' -or $_.ExecutablePath -like 'C:\Program Files\Bitwig Studio\*' }).Count){throw 'Bitwig muss für diese vorbereitete Welle beendet bleiben'}
foreach($g5File in $g5Start.manifest){if((Get-FileHash -LiteralPath (Join-Path $g5Root $g5File.path) -Algorithm SHA256).Hash.ToLowerInvariant() -ne $g5File.sha256){throw ('Quellstand vor Build geändert: '+$g5File.path)}}
$g5Log=Join-Path $g5Root 'logs/g5-send-guard-full-build-20261015.log'
if(Test-Path -LiteralPath $g5Log){throw 'Vollbuild-Log existiert bereits; kein doppelter Build'}
function Write-ExclusiveJson([string]$g5Path,$g5Value){
 $g5Bytes=[Text.UTF8Encoding]::new($false).GetBytes(($g5Value|ConvertTo-Json -Depth 12))
 $g5Stream=[IO.File]::Open($g5Path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
 try{$g5Stream.Write($g5Bytes,0,$g5Bytes.Length)}finally{$g5Stream.Dispose()}
}
$g5Began=[DateTime]::UtcNow
Write-ExclusiveJson (Join-Path $g5Root 'docs/G5_SEND_GUARD_FULL_BUILD_WRAPPER_STARTED_20261015.json') ([ordered]@{timestamp=$g5Began.ToString('o');status='SINGLE_SEND_SAFETY_FULL_BUILD_WRAPPER_STARTED';expectedSourceDigest=$g5Start.expectedCandidateSourceDigest;wrapperPid=$PID;bitwigProcessCount=0;prestartManifestVerified=$true;snapshotFileCount=$g5Start.snapshotFileCount;log=$g5Log;fullBuildAttempt=1;installed=$false;nativeVerified=$false;fullGoalComplete=$false})
$g5Exit=0
$g5Failure=$null
try{
 & (Join-Path $g5Dev 'build.ps1') *> $g5Log
 if($LASTEXITCODE -ne 0){throw 'Buildskript meldete einen Fehler'}
}catch{$g5Exit=1;$g5Failure=$_.Exception.Message;Add-Content -LiteralPath $g5Log -Value $g5Failure}
$g5Terminal=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status=$(if($g5Exit -eq 0){'SEND_GUARD_FULL_BUILD_WRAPPER_TERMINAL_SUCCESS'}else{'SEND_GUARD_FULL_BUILD_WRAPPER_TERMINAL_FAILURE'});exitCode=$g5Exit;failure=$g5Failure;elapsedMs=([DateTime]::UtcNow-$g5Began).TotalMilliseconds;log=$g5Log;logSha256=(Get-FileHash -LiteralPath $g5Log -Algorithm SHA256).Hash.ToLowerInvariant();fullBuildAttempt=1;installed=$false;nativeVerified=$false;fullGoalComplete=$false}
Write-ExclusiveJson (Join-Path $g5Root 'docs/G5_SEND_GUARD_FULL_BUILD_WRAPPER_TERMINAL_20261015.json') $g5Terminal
Write-Output ($g5Terminal|ConvertTo-Json -Compress)
exit $g5Exit
