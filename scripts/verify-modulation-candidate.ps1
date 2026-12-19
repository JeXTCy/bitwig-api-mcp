[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskPrep=Get-Content -Raw -LiteralPath 'docs\MODULATION_CANDIDATE_PREPARATION.json'|ConvertFrom-Json
 $taskBase=Get-Content -Raw -LiteralPath 'docs\RELEASE_CANDIDATE_PARITY_VERIFICATION.json'|ConvertFrom-Json
 $taskDirectory=[IO.Path]::GetFullPath($taskPrep.directory)
 $taskPrefix=[IO.Path]::GetFullPath((Join-Path (Get-Location) 'release-candidates'))+[IO.Path]::DirectorySeparatorChar
 if(!$taskDirectory.StartsWith($taskPrefix,[StringComparison]::OrdinalIgnoreCase) -or (Get-Item -LiteralPath $taskDirectory).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)){throw 'Kandidatenpfad ungültig'}
 $taskBuild=Get-Content -Raw -LiteralPath (Join-Path $taskDirectory 'build-info.json')|ConvertFrom-Json
 $taskSource=Get-Content -Raw -LiteralPath (Join-Path $taskDirectory 'docs\SOURCE_VERIFICATION.json')|ConvertFrom-Json
 if($taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskSource.buildId -ne $taskBuild.buildId -or $taskSource.filesPlusDependencyLock -ne 74){throw 'Kandidaten-SourceHash ungültig'}
 $taskLogPath=Join-Path (Get-Location) 'logs\modulation-candidate-build.log';$taskLog=[IO.File]::ReadAllText($taskLogPath)
 if($taskLog -notmatch 'tests 208' -or $taskLog -notmatch 'pass 208' -or $taskLog -notmatch 'fail 0' -or $taskLog -notmatch 'LegacyModulationScopesTest PASS checks=28' -or $taskLog -notmatch 'CANDIDATE_SYNTAX_PASS'){throw 'Aktueller vollständiger Testnachweis fehlt'}
 $taskJava=@('GraphTest','NotesTest','LegacyModulationScopesTest','ScopedEventsTest','NoteGridScopesTest','NativeEventsTest','NoteTransformsTest')
 foreach($taskClass in $taskJava){if($taskLog -notmatch ([regex]::Escape($taskClass)+' PASS')){throw ('Java-Prüfung fehlt: '+$taskClass)}}
 $taskArchive=Join-Path $taskDirectory 'dist\Bitwig-API-MCP.bwextension'
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
 try {
  foreach($taskEntry in $taskZip.Entries){if($taskEntry.FullName -match '^com/bitwig/' -or $taskEntry.FullName -match 'Test[^/]*\.class$'){throw 'Unerlaubte Klasse im Archiv'}}
  foreach($taskEntryName in @('META-INF/services/com.bitwig.extension.ExtensionDefinition','build-info.json','de/jextcy/bitwigmcp/LegacyModulationScopes.class')){if(!$taskZip.GetEntry($taskEntryName)){throw ('Archiveintrag fehlt: '+$taskEntryName)}}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition').Open());try{$taskService=$taskReader.ReadToEnd().Trim()}finally{$taskReader.Dispose()}
  if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Extension-Service stimmt nicht'}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open());try{$taskEmbedded=$taskReader.ReadToEnd()|ConvertFrom-Json}finally{$taskReader.Dispose()}
  if($taskEmbedded.buildId -ne $taskBuild.buildId -or $taskEmbedded.sdkVersion -ne $taskBuild.sdkVersion){throw 'Archiv-/Source-Versionen stimmen nicht'}
 }finally{$taskZip.Dispose()}
 $taskOldArchive=Join-Path $taskBase.candidateDirectory 'dist\Bitwig-API-MCP.bwextension'
 if((Get-FileHash -LiteralPath $taskOldArchive).Hash.ToLowerInvariant() -ne $taskBase.candidateArchiveSha256){throw 'Vorheriger Kandidat verändert'}
 foreach($taskPath in @('dist\Bitwig-API-MCP.bwextension','C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension')){if((Get-FileHash -LiteralPath $taskPath).Hash.ToLowerInvariant() -ne $taskBase.parentArchiveSha256){throw 'Veröffentlichte Installation verändert'}}
 $taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health';$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version'
 $taskChanged=@();foreach($taskFile in @('extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','extension/src/main/java/de/jextcy/bitwigmcp/Graph.java','extension/src/main/java/de/jextcy/bitwigmcp/LegacyModulationScopes.java','extension/src/test/java/de/jextcy/bitwigmcp/LegacyModulationScopesTest.java','src/server.mjs','test/modulation-http.test.mjs')){$taskChanged+=[ordered]@{path=$taskFile;sha256=(Get-FileHash -LiteralPath (Join-Path $taskDirectory $taskFile)).Hash.ToLowerInvariant()}}
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PUBLIC_LEGACY_MODULATION_CANDIDATE_BUILD_PASS';directory=$taskDirectory;buildId=$taskBuild.buildId;buildDate=$taskBuild.buildDate;buildCommit=$taskBuild.buildCommit;archive=$taskArchive;archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;archiveSha256=(Get-FileHash -LiteralPath $taskArchive).Hash.ToLowerInvariant();testLog=$taskLogPath;testLogSha256=(Get-FileHash -LiteralPath $taskLogPath).Hash.ToLowerInvariant();nodeTests=208;javaTestClasses=$taskJava;legacyJavaChecks=28;sourceFilesPlusLock=74;archiveServiceVerified=$true;archiveBuildIdVerified=$true;noBitwigOrTestClasses=$true;changedFiles=$taskChanged;baseBuildId=$taskBase.candidateBuildId;baseArchiveUnchanged=$true;parentArchiveUnchanged=$true;installedArchiveUnchanged=$true;httpBuildId=$taskVersion.buildId;nativeBuildId=$taskHealth.state.buildId;buildMatches=$taskHealth.buildMatches;projectName=$taskHealth.state.projectName;playing=$taskHealth.state.playing;nativePending=$taskHealth.state.pendingCommands;httpPending=$taskHealth.pendingCommands;candidateInstalled=$false;liveCandidateVerified=$false;mutationsIssued=0;processesRestarted=0;securityChanged=$false;goalComplete=$false}
 $taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath 'docs\MODULATION_CANDIDATE_BUILD_VERIFICATION.json' -Encoding utf8
 $taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskDirectory 'docs\MODULATION_CANDIDATE_BUILD_VERIFICATION.json') -Encoding utf8
 [pscustomobject]@{status=$taskReport.status;buildId=$taskReport.buildId;nodeTests=208;javaClasses=7;checks=28;archiveBytes=$taskReport.archiveBytes;projectName=$taskReport.projectName;installed=$false}|ConvertTo-Json -Compress
}finally{Pop-Location}
