$ErrorActionPreference='Stop'
$taskRoot=(Get-Location).Path
$taskTerminal=Get-Content docs/SCENE_READ_FIX_FULL_BUILD_TERMINAL_20261016.json -Raw | ConvertFrom-Json
if($taskTerminal.exitCode -ne 0 -or $taskTerminal.status -ne 'SCENE_READ_FIX_FULL_BUILD_PASSED'){throw 'Full build did not pass'}
$taskCandidate=Get-Content release-candidates/note-preflight-evidence-20261010/build-info.json -Raw | ConvertFrom-Json
$taskPrevious=Get-Content docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json -Raw | ConvertFrom-Json
if((Get-FileHash -LiteralPath $taskTerminal.log -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskTerminal.logSha256){throw 'Build log hash mismatch'}
$taskLog=Get-Content -LiteralPath $taskTerminal.log -Raw
$taskTests=[regex]::Matches($taskLog,'(?:#|ℹ)\s*tests\s+(\d+)')
$taskPasses=[regex]::Matches($taskLog,'(?:#|ℹ)\s*pass\s+(\d+)')
$taskFails=[regex]::Matches($taskLog,'(?:#|ℹ)\s*fail\s+(\d+)')
if($taskTests.Count -eq 0 -or $taskFails.Count -eq 0 -or $taskPasses.Count -eq 0){throw 'Missing authoritative Node suite summary'}
$taskNodeCount=[int]$taskTests[-1].Groups[1].Value
if([int]$taskFails[-1].Groups[1].Value -ne 0 -or [int]$taskPasses[-1].Groups[1].Value -ne $taskNodeCount){throw 'Node suite did not fully pass'}
foreach($taskName in $taskPrevious.javaTestClassNames){if($taskLog -notmatch [regex]::Escape($taskName)){throw ('Java test receipt missing: '+$taskName)}}
$taskArchive=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010/dist/Bitwig-API-MCP.bwextension'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
try{
 $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open());try{$taskEmbedded=$taskReader.ReadToEnd() | ConvertFrom-Json}finally{$taskReader.Dispose()}
 if($taskEmbedded.buildId -ne $taskCandidate.buildId){throw 'Embedded candidate build ID mismatch'}
 $taskEntry=$taskZip.GetEntry('de/jextcy/bitwigmcp/Extension.class');$taskStream=$taskEntry.Open();$taskMemory=[IO.MemoryStream]::new();try{$taskStream.CopyTo($taskMemory);$taskCompiled=[Text.Encoding]::ASCII.GetString($taskMemory.ToArray())}finally{$taskMemory.Dispose();$taskStream.Dispose()}
 if(-not $taskCompiled.Contains('/build-info.json') -or -not $taskCompiled.Contains('getResourceAsStream')){throw 'Compiled Extension resource loader reference missing'}
}finally{$taskZip.Dispose()}
if((Get-FileHash -LiteralPath $taskTerminal.fallbackArchive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskPrevious.archiveSha256){throw 'B89 fallback archive changed'}
if((Get-FileHash -LiteralPath $taskPrevious.installed.path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskPrevious.archiveSha256){throw 'Installed B89 changed'}
foreach($taskFile in $taskPrevious.protectedFiles){if((Get-FileHash -LiteralPath $taskFile.path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskFile.sha256){throw 'Protected artifact changed'}}
$taskArchiveInfo=Get-Item -LiteralPath $taskArchive
$taskReceipt=[ordered]@{timestamp=(Get-Date).ToUniversalTime().ToString('o');status='SCENE_READ_FIX_BUILD_ARCHIVE_SOURCE_METADATA_OFFLINE_VERIFIED';candidateBuildId=$taskCandidate.buildId;archive=$taskArchive;archiveSha256=(Get-FileHash -LiteralPath $taskArchive -Algorithm SHA256).Hash.ToLowerInvariant();archiveBytes=$taskArchiveInfo.Length;embeddedBuildIdVerified=$true;buildIdentitySource='Extension.class loads /build-info.json resource';compiledResourceLoaderReferenceVerified=$true;compiledBuildIdLiteralExpected=$false;fullBuildAttemptsThisWave=1;nodeTests=$taskNodeCount;nodeFailures=0;javaTestClasses=$taskPrevious.javaTestClassNames.Count;javaTestClassNames=$taskPrevious.javaTestClassNames;fallbackArchive=$taskTerminal.fallbackArchive;fallbackArchiveSha256=$taskPrevious.archiveSha256;installedPath=$taskPrevious.installed.path;installedBuildId=$taskPrevious.buildId;installedSha256=$taskPrevious.archiveSha256;protectedFilesVerified=$taskPrevious.protectedFiles.Count;sourceVerificationPassedByBuild=$true;syntaxCheckPassedByBuild=$true;installationPerformed=$false;candidateNativeLoadedVerified=$false;currentNativeScopeStillHeld=$true;fullGoalComplete=$false;secondBrainSynced=$false}
$taskPath=Join-Path $taskRoot 'docs/SCENE_READ_FIX_BUILD_ARCHIVE_READBACK_20261016.json'
$taskBytes=[Text.Encoding]::UTF8.GetBytes(($taskReceipt | ConvertTo-Json -Depth 6));$taskStream=[IO.File]::Open($taskPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try{$taskStream.Write($taskBytes,0,$taskBytes.Length)}finally{$taskStream.Dispose()}
[pscustomobject]$taskReceipt | Select-Object status,candidateBuildId,archiveSha256,nodeTests,javaTestClasses,installationPerformed,candidateNativeLoadedVerified | ConvertTo-Json -Compress
