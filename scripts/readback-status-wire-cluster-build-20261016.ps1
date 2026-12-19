$ErrorActionPreference='Stop'
$taskRoot=(Get-Location).Path
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskTerminal=Get-Content -LiteralPath 'docs/STATUS_WIRE_CLUSTER_FULL_BUILD_TERMINAL_20261016.json' -Raw | ConvertFrom-Json
if($taskTerminal.exitCodeObserved -ne $true -or $taskTerminal.exitCode -ne 1){throw 'Erwarteter ursprünglicher Build-EXIT1 nicht belegt'}
$taskRepair=Get-Content -LiteralPath 'docs/STATUS_WIRE_CLUSTER_NODE_REVALIDATION_TERMINAL_20261016.json' -Raw | ConvertFrom-Json
if($taskRepair.exitCodeObserved -ne $true -or $taskRepair.exitCode -ne 0){throw 'Vollständige reparierte Node-Suite nicht positiv beendet'}
$taskRepairLog=Get-Content -LiteralPath $taskRepair.log -Raw
if((Get-FileHash -LiteralPath $taskRepair.log -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskRepair.logSha256){throw 'Revalidierungslog verändert'}
$taskLog=Get-Content -LiteralPath $taskTerminal.log -Raw
if((Get-FileHash -LiteralPath $taskTerminal.log -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskTerminal.logSha256){throw 'Buildlog verändert'}
$taskTests=[regex]::Matches($taskRepairLog,'(?:#|ℹ)\s*tests\s+(\d+)')
$taskPasses=[regex]::Matches($taskRepairLog,'(?:#|ℹ)\s*pass\s+(\d+)')
$taskFails=[regex]::Matches($taskRepairLog,'(?:#|ℹ)\s*fail\s+(\d+)')
if($taskTests.Count -eq 0 -or $taskPasses.Count -eq 0 -or $taskFails.Count -eq 0){throw 'Suite-Summary fehlt'}
$taskNodeCount=[int]$taskTests[-1].Groups[1].Value
if([int]$taskPasses[-1].Groups[1].Value -ne $taskNodeCount -or [int]$taskFails[-1].Groups[1].Value -ne 0){throw 'Node-Suite fehlgeschlagen'}
if($taskNodeCount -ne 3504){throw 'Unerwarteter Umfang der vollständigen Node-Suite'}
$taskOld=Get-Content -LiteralPath 'docs/CONTEXT_DIAGNOSTICS_BUILD_READBACK_20261016.json' -Raw | ConvertFrom-Json
$taskClasses=@($taskOld.javaTestClassNames)
foreach($taskName in $taskClasses){if($taskLog -notmatch [regex]::Escape($taskName)){throw ('Testklasse fehlt: '+$taskName)}}
$taskBuild=Get-Content -LiteralPath (Join-Path $taskDev 'build-info.json') -Raw | ConvertFrom-Json
$taskInstalledCheckpoint=Get-Content -LiteralPath 'builds/status-wire-cluster-prechange-20261016/previous-native-checkpoint.json' -Raw | ConvertFrom-Json
$taskInstall=[pscustomobject]@{target='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension';archiveSha256=$taskInstalledCheckpoint.installedArchiveSha256}
if((Get-FileHash -LiteralPath $taskInstall.target -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskInstall.archiveSha256){throw 'Installiertes bb38 verändert'}
$taskPriorArchive=Join-Path $taskRoot 'builds/status-wire-cluster-prechange-20261016/Bitwig-API-MCP.bwextension'
if((Get-FileHash -LiteralPath $taskPriorArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskInstall.archiveSha256){throw 'bb38-Fallback verändert'}
$taskArchive=Join-Path $taskDev 'dist/Bitwig-API-MCP.bwextension'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
$taskOldZip=[IO.Compression.ZipFile]::OpenRead($taskPriorArchive)
try{
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open())
  try{$taskEmbedded=$taskReader.ReadToEnd() | ConvertFrom-Json}finally{$taskReader.Dispose()}
  if($taskEmbedded.buildId -ne $taskBuild.buildId){throw 'Eingebettete Build-ID falsch'}
  $taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/time-signature-runtime.json') -Raw | ConvertFrom-Json
  $taskProduction=@($taskRuntime.classpath.Split(';') | Where-Object {$_ -match '[\\/]build[\\/]classes-'})
  $taskTestsDir=@($taskRuntime.classpath.Split(';') | Where-Object {$_ -match '[\\/]build[\\/]test-'})
  if($taskProduction.Count -ne 1 -or $taskTestsDir.Count -ne 1){throw 'Mehrdeutiger Build-Classpath'}
  $taskMatches=@()
  foreach($taskClass in @('ClipPlaybackSettings$Operation','PerformanceMixState$Operation','TransportPreferences$Operation')){
    $taskName='de/jextcy/bitwigmcp/'+$taskClass+'.class'
    if(Test-Path -LiteralPath (Join-Path $taskTestsDir[0] $taskName)){throw 'Testklasse überschattet Produktklasse'}
    $taskEntry=$taskZip.GetEntry($taskName)
    if(!$taskEntry){throw 'Produktklasse fehlt im Archiv'}
    $taskStream=$taskEntry.Open()
    try{$taskSha=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose()}
    if((Get-FileHash -LiteralPath (Join-Path $taskProduction[0] $taskName) -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskSha){throw 'Kompilat und Archiv stimmen nicht überein'}
    $taskMatches+=@{class=$taskClass;sha256=$taskSha;archiveMatched=$true}
  }
  $taskPreviousEntries=@{}
  foreach($taskEntry in $taskOldZip.Entries){if($taskEntry.FullName.EndsWith('/')){continue};$taskStream=$taskEntry.Open();try{$taskPreviousEntries[$taskEntry.FullName]=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose()}}
  $taskChanged=@();$taskAdded=@();$taskUnchanged=0
  foreach($taskEntry in $taskZip.Entries){if($taskEntry.FullName.EndsWith('/')){continue};$taskStream=$taskEntry.Open();try{$taskSha=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose()};if(!$taskPreviousEntries.ContainsKey($taskEntry.FullName)){$taskAdded+=$taskEntry.FullName}else{if($taskPreviousEntries[$taskEntry.FullName] -ne $taskSha){$taskChanged+=$taskEntry.FullName}else{$taskUnchanged++};$taskPreviousEntries.Remove($taskEntry.FullName)}}
  $taskRemoved=@($taskPreviousEntries.Keys)
  if($taskAdded.Count -ne 0 -or $taskRemoved.Count -ne 0){throw 'Unerwartete neue/entfernte Archiveinträge'}
  foreach($taskName in $taskChanged){if($taskName -notin @('build-info.json','api-inventory.json')){throw ('Unerwartete Archivänderung: '+$taskName)}}
}finally{$taskZip.Dispose();$taskOldZip.Dispose()}
$taskProof=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='STATUS_WIRE_CLUSTER_FULL_BUILD_AND_ARCHIVE_INDEPENDENT_READBACK_PASS';candidateBuildId=$taskBuild.buildId;archive=$taskArchive;archiveSha256=(Get-FileHash -LiteralPath $taskArchive -Algorithm SHA256).Hash.ToLowerInvariant();archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;nodeTests=$taskNodeCount;nodeFailures=0;javaTestClasses=$taskClasses.Count;javaTestClassNames=$taskClasses;matchedProductClasses=$taskMatches;archiveChanged=$taskChanged;archiveAdded=$taskAdded;archiveRemoved=$taskRemoved;archiveUnchangedEntries=$taskUnchanged;previousArchive=$taskPriorArchive;previousArchiveSha256=$taskInstall.archiveSha256;installedPath=$taskInstall.target;installedSha256=$taskInstall.archiveSha256;installationPerformed=$false;nativeCandidateLoadedVerified=$false;fullBuildAttemptsThisWave=1;initialFullBuildExitCode=1;nodeRevalidationExitCode=0;javaRecompiledDuringRepair=$false;archiveRepackagedDuringRepair=$false;fullGoalComplete=$false;secondBrainSynced=$false}
$taskPath=Join-Path $taskRoot 'docs/STATUS_WIRE_CLUSTER_BUILD_READBACK_20261016.json'
$taskBytes=[Text.UTF8Encoding]::new($false).GetBytes(($taskProof | ConvertTo-Json -Depth 6)+[Environment]::NewLine)
$taskStream=[IO.File]::Open($taskPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try{$taskStream.Write($taskBytes,0,$taskBytes.Length)}finally{$taskStream.Dispose()}
[pscustomobject]$taskProof | Select-Object status,candidateBuildId,archiveSha256,nodeTests,javaTestClasses,archiveChanged,installationPerformed | ConvertTo-Json -Depth 4 -Compress
