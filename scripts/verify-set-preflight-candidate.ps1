[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskPrep=Get-Content -Raw -LiteralPath 'docs\SET_PREFLIGHT_CANDIDATE_PREPARATION.json'|ConvertFrom-Json
 $taskBase=Get-Content -Raw -LiteralPath 'docs\SCENE_NAME_CANDIDATE_BUILD_VERIFICATION.json'|ConvertFrom-Json
 $taskManifest=Get-Content -Raw -LiteralPath 'docs\SCENE_NAME_PACKAGE_MANIFEST.json'|ConvertFrom-Json
 $taskDir=[IO.Path]::GetFullPath($taskPrep.directory)
 $taskPrefix=[IO.Path]::GetFullPath((Join-Path (Get-Location) 'release-candidates'))+[IO.Path]::DirectorySeparatorChar
 if(!$taskDir.StartsWith($taskPrefix,[StringComparison]::OrdinalIgnoreCase) -or (Get-Item -LiteralPath $taskDir).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)){throw 'Kandidatenpfad ungültig'}
 $taskBuild=Get-Content -Raw -LiteralPath (Join-Path $taskDir 'build-info.json')|ConvertFrom-Json
 $taskSource=Get-Content -Raw -LiteralPath (Join-Path $taskDir 'docs\SOURCE_VERIFICATION.json')|ConvertFrom-Json
 if($taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskSource.buildId -ne $taskBuild.buildId -or $taskSource.filesPlusDependencyLock -ne 93){throw 'Kandidaten-SourceHash fehlt'}
 $taskLogPath=Join-Path (Get-Location) 'logs\set-preflight-candidate-build.log'
 $taskLog=[IO.File]::ReadAllText($taskLogPath)
 foreach($taskPattern in @('tests 238','pass 238','fail 0','SetValuePreflightTest PASS checks=93','SceneNameScopeTest PASS checks=39','LaterReadbackTest PASS checks=27','CommandEvidenceTest PASS checks=25','"tools":66,"examples":71','"status":"CANDIDATE_SYNTAX_PASS","modules":77','"status":"SOURCE_HASH_PASS"')){if($taskLog -notmatch ([regex]::Escape($taskPattern))){throw ('Vollständiger Testnachweis fehlt: '+$taskPattern)}}
 $taskJava=@('SetValuePreflightTest')+@($taskBase.javaTestClasses)
 foreach($taskClass in $taskJava){if($taskLog -notmatch ([regex]::Escape($taskClass)+' PASS')){throw ('Java-Test fehlt: '+$taskClass)}}
 $taskArchive=Join-Path $taskDir 'dist\Bitwig-API-MCP.bwextension'
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
 try {
  if(@($taskZip.Entries|Where-Object {$_.FullName -match '^com/bitwig/' -or $_.FullName -match 'Test[^/]*\.class$'}).Count){throw 'Bitwig-/Testklassen im Archiv'}
  foreach($taskName in @('de/jextcy/bitwigmcp/SetValuePreflight.class','de/jextcy/bitwigmcp/SceneNameScope.class','de/jextcy/bitwigmcp/LaterReadback.class','de/jextcy/bitwigmcp/CommandEvidence.class','de/jextcy/bitwigmcp/TransportAutomation.class','de/jextcy/bitwigmcp/RuntimeCapabilities.class','de/jextcy/bitwigmcp/DevicePresets.class','de/jextcy/bitwigmcp/BrowserControls.class','META-INF/services/com.bitwig.extension.ExtensionDefinition','build-info.json')){if(!$taskZip.GetEntry($taskName)){throw ('Archiveintrag fehlt: '+$taskName)}}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition').Open());try{$taskService=$taskReader.ReadToEnd().Trim()}finally{$taskReader.Dispose()}
  if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Extension-Service stimmt nicht'}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open());try{$taskEmbedded=$taskReader.ReadToEnd()|ConvertFrom-Json}finally{$taskReader.Dispose()}
  if($taskEmbedded.buildId -ne $taskBuild.buildId -or $taskEmbedded.sdkVersion -ne $taskBuild.sdkVersion){throw 'Archiv/Source-Build stimmt nicht'}
 }finally{$taskZip.Dispose()}
 if((Get-FileHash -LiteralPath $taskBase.archive).Hash.ToLowerInvariant() -ne $taskBase.archiveSha256){throw 'Scene-Name-Basis verändert'}
 if((Get-FileHash -LiteralPath 'docs\SCENE_NAME_PACKAGE_MANIFEST.json').Hash.ToLowerInvariant() -ne $taskPrep.frozenPackageManifestSha256){throw 'Eingefrorenes Paket verändert'}
 foreach($taskEntry in $taskManifest.entries){
  if((Get-FileHash -LiteralPath $taskEntry.source).Hash.ToLowerInvariant() -ne $taskEntry.expectedSourceSha256){throw 'Paketquelle verändert'}
  if($null -eq $taskEntry.expectedTargetBeforeSha256){if(Test-Path -LiteralPath $taskEntry.target){throw 'Paket-Ziel neu erschienen'}}
  elseif((Get-FileHash -LiteralPath $taskEntry.target).Hash.ToLowerInvariant() -ne $taskEntry.expectedTargetBeforeSha256){throw 'Paket-Ziel verändert'}
 }
 if((Get-FileHash -LiteralPath 'dist\Bitwig-API-MCP.bwextension').Hash.ToLowerInvariant() -ne $taskManifest.entries[3].expectedTargetBeforeSha256){throw 'Parentarchiv verändert'}
 $taskFixture=Join-Path $taskDir 'docs\set-value-preflight-fixtures.json'
 $taskReceipts=Get-Content -Raw -LiteralPath $taskFixture|ConvertFrom-Json
 if($taskReceipts.Count -ne 6){throw 'Java-Fixtureanzahl falsch'}
 foreach($taskReceipt in $taskReceipts){if($taskReceipt.result.success -ne $false -or $taskReceipt.result.verified -ne $false -or $taskReceipt.result.executed -ne $false -or $taskReceipt.result.enteredApiCalls -ne 0){throw 'Preflight-Fixture behauptet Ausführung'}}
 $taskHealth=Invoke-RestMethod 'http://127.0.0.1:8875/health'
 $taskVersion=Invoke-RestMethod 'http://127.0.0.1:8875/version'
 $taskParent=Get-Content -Raw -LiteralPath 'build-info.json'|ConvertFrom-Json
 if(!$taskHealth.bitwigConnected -or !$taskHealth.buildMatches -or $taskHealth.state.buildId -ne $taskParent.buildId -or $taskVersion.buildId -ne $taskParent.buildId -or $taskHealth.state.projectName -ne 'New 1' -or $taskHealth.state.playing -ne $false -or $taskHealth.pendingCommands -ne 0 -or $taskHealth.state.pendingCommands -ne 0){throw 'Aktuelle alte Runtime nicht bestätigt'}
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SET_PREFLIGHT_CANDIDATE_BUILD_PASS';directory=$taskDir;buildId=$taskBuild.buildId;buildDate=$taskBuild.buildDate;archive=$taskArchive;archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;archiveSha256=(Get-FileHash -LiteralPath $taskArchive).Hash.ToLowerInvariant();testLog=$taskLogPath;testLogSha256=(Get-FileHash -LiteralPath $taskLogPath).Hash.ToLowerInvariant();firstFailedLog='logs/set-preflight-candidate-build-first-failed.log';nodeTests=238;javaTestClasses=$taskJava;setPreflightJavaChecks=93;sceneNameJavaChecks=39;laterReadbackJavaChecks=27;commandEvidenceJavaChecks=25;javaFixtureFile=$taskFixture;javaFixtureSha256=(Get-FileHash -LiteralPath $taskFixture).Hash.ToLowerInvariant();javaFixtureReceipts=6;syntheticHttpFixtureCalls=12;toolCount=66;examples=71;sourceFilesPlusLock=93;syntaxModules=77;archiveServiceVerified=$true;archiveBuildIdVerified=$true;noBitwigOrTestClasses=$true;baseBuildId=$taskBase.buildId;baseArchiveUnchanged=$true;parentArchiveUnchanged=$true;frozenPackageSourcesAndTargetsUnchanged=$true;httpBuildId=$taskVersion.buildId;nativeBuildId=$taskHealth.state.buildId;projectName=$taskHealth.state.projectName;candidateInstalled=$false;liveCandidateVerified=$false;mutationsIssued=0;processesRestarted=0;securityChanged=$false;goalComplete=$false}
 foreach($taskTarget in @('docs\SET_PREFLIGHT_CANDIDATE_BUILD_VERIFICATION.json',(Join-Path $taskDir 'docs\SET_PREFLIGHT_CANDIDATE_BUILD_VERIFICATION.json'))){$taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $taskTarget -Encoding utf8}
 [pscustomobject]@{status=$taskReport.status;buildId=$taskReport.buildId;nodeTests=238;javaClasses=$taskJava.Count;newJavaChecks=93;archiveBytes=$taskReport.archiveBytes;installed=$false}|ConvertTo-Json -Compress
}finally{Pop-Location}
