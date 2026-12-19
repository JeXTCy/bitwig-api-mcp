[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskPrep=Get-Content -Raw -LiteralPath 'docs\SCENE_NAME_CANDIDATE_PREPARATION.json'|ConvertFrom-Json
 $taskBase=Get-Content -Raw -LiteralPath 'docs\LATER_READBACK_CANDIDATE_BUILD_VERIFICATION.json'|ConvertFrom-Json
 $taskParent=Get-Content -Raw -LiteralPath 'docs\RELEASE_CANDIDATE_PARITY_VERIFICATION.json'|ConvertFrom-Json
 $taskDir=[IO.Path]::GetFullPath($taskPrep.directory);$taskPrefix=[IO.Path]::GetFullPath((Join-Path (Get-Location) 'release-candidates'))+[IO.Path]::DirectorySeparatorChar
 if(!$taskDir.StartsWith($taskPrefix,[StringComparison]::OrdinalIgnoreCase) -or (Get-Item -LiteralPath $taskDir).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)){throw 'Readback-Kandidatenpfad ungültig'}
 $taskBuild=Get-Content -Raw -LiteralPath (Join-Path $taskDir 'build-info.json')|ConvertFrom-Json
 $taskSource=Get-Content -Raw -LiteralPath (Join-Path $taskDir 'docs\SOURCE_VERIFICATION.json')|ConvertFrom-Json
 if($taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskSource.buildId -ne $taskBuild.buildId -or $taskSource.filesPlusDependencyLock -ne 91){throw 'Readback-SourceHash fehlt'}
 $taskLogPath=Join-Path (Get-Location) 'logs\scene-name-candidate-build.log';$taskLog=[IO.File]::ReadAllText($taskLogPath)
 if($taskLog -notmatch 'tests 230' -or $taskLog -notmatch 'pass 230' -or $taskLog -notmatch 'fail 0' -or $taskLog -notmatch 'SceneNameScopeTest PASS checks=39' -or $taskLog -notmatch 'LaterReadbackTest PASS checks=27' -or $taskLog -notmatch 'CommandEvidenceTest PASS checks=25' -or $taskLog -notmatch '"tools":66,"examples":71' -or $taskLog -notmatch '"status":"CANDIDATE_SYNTAX_PASS","modules":75'){throw 'Vollständiger aktueller Readback-Testnachweis fehlt'}
 $taskJava=@('SceneNameScopeTest','LaterReadbackTest','GraphTest','NotesTest','CommandEvidenceTest','TransportAutomationTest','RuntimeCapabilitiesTest','DevicePresetsTest','BrowserControlsTest','LegacyModulationScopesTest','ScopedEventsTest','NoteGridScopesTest','NativeEventsTest','NoteTransformsTest')
 foreach($taskClass in $taskJava){if($taskLog -notmatch ([regex]::Escape($taskClass)+' PASS')){throw ('Java-Prüfung fehlt: '+$taskClass)}}
 $taskArchive=Join-Path $taskDir 'dist\Bitwig-API-MCP.bwextension';Add-Type -AssemblyName System.IO.Compression.FileSystem
 $taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
 try {
  if(@($taskZip.Entries|Where-Object {$_.FullName -match '^com/bitwig/' -or $_.FullName -match 'Test[^/]*\.class$'}).Count){throw 'Bitwig-/Testklassen im Archiv'}
  foreach($taskName in @('de/jextcy/bitwigmcp/SceneNameScope.class','de/jextcy/bitwigmcp/LaterReadback.class','de/jextcy/bitwigmcp/CommandEvidence.class','de/jextcy/bitwigmcp/TransportAutomation.class','de/jextcy/bitwigmcp/RuntimeCapabilities.class','de/jextcy/bitwigmcp/DevicePresets.class','de/jextcy/bitwigmcp/BrowserControls.class','META-INF/services/com.bitwig.extension.ExtensionDefinition','build-info.json')){if(!$taskZip.GetEntry($taskName)){throw ('Archiveintrag fehlt: '+$taskName)}}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition').Open());try{$taskService=$taskReader.ReadToEnd().Trim()}finally{$taskReader.Dispose()}
  if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Extension-Service stimmt nicht'}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open());try{$taskEmbedded=$taskReader.ReadToEnd()|ConvertFrom-Json}finally{$taskReader.Dispose()}
  if($taskEmbedded.buildId -ne $taskBuild.buildId -or $taskEmbedded.sdkVersion -ne $taskBuild.sdkVersion){throw 'Archiveinbettung stimmt nicht mit Source überein'}
 }finally{$taskZip.Dispose()}
 if((Get-FileHash -LiteralPath $taskBase.archive).Hash.ToLowerInvariant() -ne $taskBase.archiveSha256){throw 'Vorheriger Dispatch-Kandidat verändert'}
 foreach($taskPath in @('dist\Bitwig-API-MCP.bwextension','C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension')){if((Get-FileHash -LiteralPath $taskPath).Hash.ToLowerInvariant() -ne $taskParent.parentArchiveSha256){throw 'Veröffentlichte Installation verändert'}}
 $taskFixture=Join-Path $taskDir 'docs\scene-name-fixtures.json';$taskReceipts=Get-Content -Raw -LiteralPath $taskFixture|ConvertFrom-Json;if($taskReceipts.Count -ne 6){throw 'Java-Fixtureanzahl falsch'}
 $taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health';$taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version'
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SCENE_NAME_CANDIDATE_BUILD_PASS';directory=$taskDir;buildId=$taskBuild.buildId;buildDate=$taskBuild.buildDate;buildCommit=$taskBuild.buildCommit;archive=$taskArchive;archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;archiveSha256=(Get-FileHash -LiteralPath $taskArchive).Hash.ToLowerInvariant();testLog=$taskLogPath;testLogSha256=(Get-FileHash -LiteralPath $taskLogPath).Hash.ToLowerInvariant();nodeTests=230;javaTestClasses=$taskJava;commandEvidenceJavaChecks=25;laterReadbackJavaChecks=27;sceneNameJavaChecks=39;javaFixtureFile=$taskFixture;javaFixtureSha256=(Get-FileHash -LiteralPath $taskFixture).Hash.ToLowerInvariant();javaFixtureReceipts=6;toolCount=66;examples=71;sourceFilesPlusLock=91;syntaxModules=75;archiveServiceVerified=$true;archiveBuildIdVerified=$true;noBitwigOrTestClasses=$true;baseBuildId=$taskBase.buildId;baseArchiveUnchanged=$true;parentArchiveUnchanged=$true;installedArchiveUnchanged=$true;httpBuildId=$taskVersion.buildId;nativeBuildId=$taskHealth.state.buildId;buildMatches=$taskHealth.buildMatches;projectName=$taskHealth.state.projectName;playing=$taskHealth.state.playing;nativePending=$taskHealth.state.pendingCommands;httpPending=$taskHealth.pendingCommands;candidateInstalled=$false;liveCandidateVerified=$false;mutationsIssued=0;processesRestarted=0;securityChanged=$false;goalComplete=$false}
 $taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath 'docs\SCENE_NAME_CANDIDATE_BUILD_VERIFICATION.json' -Encoding utf8
 $taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskDir 'docs\SCENE_NAME_CANDIDATE_BUILD_VERIFICATION.json') -Encoding utf8
 [pscustomobject]@{status=$taskReport.status;buildId=$taskReport.buildId;nodeTests=230;javaClasses=14;checks=39;archiveBytes=$taskReport.archiveBytes;projectName=$taskReport.projectName;installed=$false}|ConvertTo-Json -Compress
}finally{Pop-Location}
