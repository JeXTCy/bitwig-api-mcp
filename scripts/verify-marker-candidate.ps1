[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskPrep=Get-Content -Raw 'docs\MARKER_CANDIDATE_PREPARATION.json'|ConvertFrom-Json
 $taskDir=[IO.Path]::GetFullPath($taskPrep.directory)
 if(!$taskDir.StartsWith([IO.Path]::GetFullPath((Join-Path (Get-Location) 'release-candidates'))+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Kandidatenpfad ungültig'}
 $taskBuild=Get-Content -Raw (Join-Path $taskDir 'build-info.json')|ConvertFrom-Json
 $taskSource=Get-Content -Raw (Join-Path $taskDir 'docs\SOURCE_VERIFICATION.json')|ConvertFrom-Json
 if($taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskSource.buildId -ne $taskBuild.buildId -or $taskSource.filesPlusDependencyLock -ne 112){throw 'Quellnachweis stimmt nicht'}
 $taskLogPath=Join-Path (Get-Location) 'logs\marker-candidate-build.log'
 $taskLog=[IO.File]::ReadAllText($taskLogPath)
 foreach($taskPattern in @('tests 324','pass 324','fail 0','CueMarkersTest PASS checks=49','"tools":70,"examples":81','"status":"CANDIDATE_SYNTAX_PASS","modules":94','"status":"SOURCE_HASH_PASS"')){if(!$taskLog.Contains($taskPattern)){throw ('Testnachweis fehlt: '+$taskPattern)}}
 $taskBase=Get-Content -Raw 'docs\TRANSACTION_CANDIDATE_BUILD_VERIFICATION.json'|ConvertFrom-Json
 $taskClasses=@('CueMarkersTest')+@($taskBase.javaTestClasses)
 foreach($taskClass in $taskClasses){if($taskLog -notmatch ([regex]::Escape($taskClass)+' PASS')){throw ('Java-Test fehlt: '+$taskClass)}}
 $taskArchive=Join-Path $taskDir 'dist\Bitwig-API-MCP.bwextension'
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
 try {
  if(@($taskZip.Entries|Where-Object {$_.FullName -match '^com/bitwig/' -or $_.FullName -match 'Test[^/]*\.class$'}).Count){throw 'Bitwig-/Testklassen im Archiv'}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition').Open());try{$taskService=$taskReader.ReadToEnd().Trim()}finally{$taskReader.Dispose()}
  if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Service falsch'}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open());try{$taskEmbedded=$taskReader.ReadToEnd()|ConvertFrom-Json}finally{$taskReader.Dispose()}
  if($taskEmbedded.buildId -ne $taskBuild.buildId){throw 'Archiv-Build stimmt nicht'}
  $taskSymbols=@{'de/jextcy/bitwigmcp/CueMarkers.class'=@('bindingSession','MARKER_WINDOW_INCOMPLETE','getCapacityOfBank','markerIdentityVerified');'de/jextcy/bitwigmcp/CueMarkers$Operation.class'=@('scrollToMarker','getAsJsonPrimitive','STALE_TARGET','getterPasses','EXECUTION_UNKNOWN');'de/jextcy/bitwigmcp/Graph.class'=@('markerBindingSessionId');'de/jextcy/bitwigmcp/Extension.class'=@('cueMarkers','de/jextcy/bitwigmcp/CueMarkers$Operation')}
  foreach($taskEntry in $taskSymbols.Keys){$taskStream=$taskZip.GetEntry($taskEntry).Open();$taskMemory=[IO.MemoryStream]::new();try{$taskStream.CopyTo($taskMemory);$taskPool=[Text.Encoding]::UTF8.GetString($taskMemory.ToArray())}finally{$taskStream.Dispose();$taskMemory.Dispose()};foreach($taskSymbol in $taskSymbols[$taskEntry]){if(!$taskPool.Contains($taskSymbol)){throw ('Kompilierter Marker-Code fehlt: '+$taskSymbol)}}}
 }finally{$taskZip.Dispose()}
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='MARKER_CANDIDATE_BUILD_PASS';directory=$taskDir;buildId=$taskBuild.buildId;archive=$taskArchive;archiveBytes=(Get-Item $taskArchive).Length;archiveSha256=(Get-FileHash $taskArchive).Hash.ToLowerInvariant();testLog=$taskLogPath;testLogSha256=(Get-FileHash $taskLogPath).Hash.ToLowerInvariant();nodeTests=324;javaTestClasses=$taskClasses;newJavaChecks=49;newNodeTests=4;javaMarkerReceiptFixtures=7;httpReceiptRoundtrips=14;syntaxModules=94;sourceFilesPlusLock=112;tools=70;examples=81;archiveBuildVerified=$true;compiledSymbolsVerified=$true;publicInterfaceMocks=$true;httpBridgeMocks=$true;candidateInstalled=$false;liveCandidateVerified=$false;fullGoalComplete=$false;mutationsIssuedToBitwig=0;processesStartedForLive=0;processesStoppedForLive=0;securityChanged=$false}
 $taskReport|ConvertTo-Json -Depth 8|Set-Content 'docs\MARKER_CANDIDATE_BUILD_VERIFICATION.json' -Encoding utf8
 $taskReport|ConvertTo-Json -Depth 8 -Compress
}finally{Pop-Location}
