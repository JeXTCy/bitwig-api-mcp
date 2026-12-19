[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskPrep=Get-Content -Raw -LiteralPath 'docs\CAPABILITY_CANDIDATE_PREPARATION.json'|ConvertFrom-Json
 $taskBase=Get-Content -Raw -LiteralPath 'docs\PRESET_CANDIDATE_BUILD_VERIFICATION.json'|ConvertFrom-Json
 $taskParent=Get-Content -Raw -LiteralPath 'docs\RELEASE_CANDIDATE_PARITY_VERIFICATION.json'|ConvertFrom-Json
 $taskDir=[IO.Path]::GetFullPath($taskPrep.directory);$taskPrefix=[IO.Path]::GetFullPath((Join-Path (Get-Location) 'release-candidates'))+[IO.Path]::DirectorySeparatorChar
 if(!$taskDir.StartsWith($taskPrefix,[StringComparison]::OrdinalIgnoreCase) -or (Get-Item -LiteralPath $taskDir).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)){throw 'Capability-Kandidatenpfad ungültig'}
 $taskBuild=Get-Content -Raw -LiteralPath (Join-Path $taskDir 'build-info.json')|ConvertFrom-Json
 $taskSource=Get-Content -Raw -LiteralPath (Join-Path $taskDir 'docs\SOURCE_VERIFICATION.json')|ConvertFrom-Json
 if($taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskSource.buildId -ne $taskBuild.buildId -or $taskSource.filesPlusDependencyLock -ne 82){throw 'Capability-SourceHash fehlt'}
 $taskLogPath=Join-Path (Get-Location) 'logs\capability-candidate-build.log';$taskLog=[IO.File]::ReadAllText($taskLogPath)
 if($taskLog -notmatch 'tests 220' -or $taskLog -notmatch 'pass 220' -or $taskLog -notmatch 'fail 0' -or $taskLog -notmatch 'RuntimeCapabilitiesTest PASS checks=20' -or $taskLog -notmatch '"tools":65,"examples":66' -or $taskLog -notmatch '"status":"CANDIDATE_SYNTAX_PASS","modules":71'){throw 'Vollständiger aktueller Capability-Testnachweis fehlt'}
 $taskJava=@('GraphTest','NotesTest','RuntimeCapabilitiesTest','DevicePresetsTest','BrowserControlsTest','LegacyModulationScopesTest','ScopedEventsTest','NoteGridScopesTest','NativeEventsTest','NoteTransformsTest')
 foreach($taskClass in $taskJava){if($taskLog -notmatch ([regex]::Escape($taskClass)+' PASS')){throw ('Java-Prüfung fehlt: '+$taskClass)}}
 $taskArchive=Join-Path $taskDir 'dist\Bitwig-API-MCP.bwextension';Add-Type -AssemblyName System.IO.Compression.FileSystem
 $taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
 try {
  if(@($taskZip.Entries|Where-Object {$_.FullName -match '^com/bitwig/' -or $_.FullName -match 'Test[^/]*\.class$'}).Count){throw 'Bitwig-/Testklassen im Archiv'}
  foreach($taskName in @('de/jextcy/bitwigmcp/RuntimeCapabilities.class','de/jextcy/bitwigmcp/DevicePresets.class','de/jextcy/bitwigmcp/BrowserControls.class','META-INF/services/com.bitwig.extension.ExtensionDefinition','build-info.json')){if(!$taskZip.GetEntry($taskName)){throw ('Archiveintrag fehlt: '+$taskName)}}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition').Open());try{$taskService=$taskReader.ReadToEnd().Trim()}finally{$taskReader.Dispose()}
  if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Extension-Service stimmt nicht'}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open());try{$taskEmbedded=$taskReader.ReadToEnd()|ConvertFrom-Json}finally{$taskReader.Dispose()}
  if($taskEmbedded.buildId -ne $taskBuild.buildId -or $taskEmbedded.sdkVersion -ne $taskBuild.sdkVersion){throw 'Archiveinbettung stimmt nicht mit Source überein'}
 }finally{$taskZip.Dispose()}
 if((Get-FileHash -LiteralPath $taskBase.archive).Hash.ToLowerInvariant() -ne $taskBase.archiveSha256){throw 'Vorheriger Browser-Kandidat verändert'}
 foreach($taskPath in @('dist\Bitwig-API-MCP.bwextension','C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension')){if((Get-FileHash -LiteralPath $taskPath).Hash.ToLowerInvariant() -ne $taskParent.parentArchiveSha256){throw 'Veröffentlichte Installation verändert'}}
 $taskFixture=Join-Path $taskDir 'docs\runtime-capability-fixtures.json';$taskReceipts=Get-Content -Raw -LiteralPath $taskFixture|ConvertFrom-Json;if($taskReceipts.Count -ne 4){throw 'Java-Fixtureanzahl falsch'}
 $taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health';$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version'
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PUBLIC_RUNTIME_CAPABILITY_CANDIDATE_BUILD_PASS';directory=$taskDir;buildId=$taskBuild.buildId;buildDate=$taskBuild.buildDate;buildCommit=$taskBuild.buildCommit;archive=$taskArchive;archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;archiveSha256=(Get-FileHash -LiteralPath $taskArchive).Hash.ToLowerInvariant();testLog=$taskLogPath;testLogSha256=(Get-FileHash -LiteralPath $taskLogPath).Hash.ToLowerInvariant();nodeTests=220;javaTestClasses=$taskJava;runtimeCapabilityJavaChecks=20;javaFixtureFile=$taskFixture;javaFixtureSha256=(Get-FileHash -LiteralPath $taskFixture).Hash.ToLowerInvariant();javaFixtureReceipts=4;toolCount=65;examples=66;sourceFilesPlusLock=82;syntaxModules=71;archiveServiceVerified=$true;archiveBuildIdVerified=$true;noBitwigOrTestClasses=$true;baseBuildId=$taskBase.buildId;baseArchiveUnchanged=$true;parentArchiveUnchanged=$true;installedArchiveUnchanged=$true;httpBuildId=$taskVersion.buildId;nativeBuildId=$taskHealth.state.buildId;buildMatches=$taskHealth.buildMatches;projectName=$taskHealth.state.projectName;playing=$taskHealth.state.playing;nativePending=$taskHealth.state.pendingCommands;httpPending=$taskHealth.pendingCommands;candidateInstalled=$false;liveCandidateVerified=$false;mutationsIssued=0;processesRestarted=0;securityChanged=$false;goalComplete=$false}
 $taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath 'docs\CAPABILITY_CANDIDATE_BUILD_VERIFICATION.json' -Encoding utf8
 $taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskDir 'docs\CAPABILITY_CANDIDATE_BUILD_VERIFICATION.json') -Encoding utf8
 [pscustomobject]@{status=$taskReport.status;buildId=$taskReport.buildId;nodeTests=220;javaClasses=10;checks=20;archiveBytes=$taskReport.archiveBytes;projectName=$taskReport.projectName;installed=$false}|ConvertTo-Json -Compress
}finally{Pop-Location}
