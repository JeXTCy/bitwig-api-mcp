[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskPrep=Get-Content -Raw -LiteralPath 'docs\NORMALIZED_INVOCATIONS_CANDIDATE_PREPARATION.json'|ConvertFrom-Json
 $taskBase=Get-Content -Raw -LiteralPath 'docs\QUERY_RESULTS_CANDIDATE_BUILD_VERIFICATION.json'|ConvertFrom-Json
 $taskManifest=Get-Content -Raw -LiteralPath 'docs\SCENE_NAME_PACKAGE_MANIFEST.json'|ConvertFrom-Json
 $taskDir=[IO.Path]::GetFullPath($taskPrep.directory)
 $taskPrefix=[IO.Path]::GetFullPath((Join-Path (Get-Location) 'release-candidates'))+[IO.Path]::DirectorySeparatorChar
 if(!$taskDir.StartsWith($taskPrefix,[StringComparison]::OrdinalIgnoreCase) -or (Get-Item -LiteralPath $taskDir).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)){throw 'Kandidatenpfad ungültig'}
 $taskBuild=Get-Content -Raw -LiteralPath (Join-Path $taskDir 'build-info.json')|ConvertFrom-Json
 $taskSource=Get-Content -Raw -LiteralPath (Join-Path $taskDir 'docs\SOURCE_VERIFICATION.json')|ConvertFrom-Json
 if($taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskSource.buildId -ne $taskBuild.buildId -or $taskSource.filesPlusDependencyLock -ne 105){throw 'Kandidaten-SourceHash fehlt'}
 $taskLogPath=Join-Path (Get-Location) 'logs\normalized-invocations-candidate-build.log'
 $taskLog=[IO.File]::ReadAllText($taskLogPath)
 foreach($taskPattern in @('tests 264','pass 264','fail 0','NormalizedInvocationsTest PASS checks=56','QueryResultsTest PASS checks=104','PlayingNotesTest PASS checks=25','MethodArgumentsTest PASS checks=95','ParameterAutomationTest PASS checks=38','ValueIncrementTest PASS checks=50','SetValuePreflightTest PASS checks=93','SceneNameScopeTest PASS checks=39','LaterReadbackTest PASS checks=27','CommandEvidenceTest PASS checks=25','"tools":69,"examples":77','"status":"CANDIDATE_SYNTAX_PASS","modules":86','"status":"SOURCE_HASH_PASS"')){if($taskLog -notmatch ([regex]::Escape($taskPattern))){throw ('Vollständiger Testnachweis fehlt: '+$taskPattern)}}
 $taskJava=@('NormalizedInvocationsTest')+@($taskBase.javaTestClasses)
 foreach($taskClass in $taskJava){if($taskLog -notmatch ([regex]::Escape($taskClass)+' PASS')){throw ('Java-Test fehlt: '+$taskClass)}}
 $taskArchive=Join-Path $taskDir 'dist\Bitwig-API-MCP.bwextension'
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
 try {
  if(@($taskZip.Entries|Where-Object {$_.FullName -match '^com/bitwig/' -or $_.FullName -match 'Test[^/]*\.class$'}).Count){throw 'Bitwig-/Testklassen im Archiv'}
  foreach($taskName in @('de/jextcy/bitwigmcp/NormalizedInvocations.class','de/jextcy/bitwigmcp/QueryResults.class','de/jextcy/bitwigmcp/PlayingNotes.class','de/jextcy/bitwigmcp/MethodArguments.class','de/jextcy/bitwigmcp/ParameterAutomation.class','de/jextcy/bitwigmcp/ValueIncrement.class','de/jextcy/bitwigmcp/SetValuePreflight.class','de/jextcy/bitwigmcp/SceneNameScope.class','de/jextcy/bitwigmcp/LaterReadback.class','de/jextcy/bitwigmcp/CommandEvidence.class','de/jextcy/bitwigmcp/TransportAutomation.class','de/jextcy/bitwigmcp/RuntimeCapabilities.class','de/jextcy/bitwigmcp/DevicePresets.class','de/jextcy/bitwigmcp/BrowserControls.class','META-INF/services/com.bitwig.extension.ExtensionDefinition','build-info.json')){if(!$taskZip.GetEntry($taskName)){throw ('Archiveintrag fehlt: '+$taskName)}}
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
 $taskFixture=Join-Path $taskDir 'docs\normalized-invocations-fixtures.json'
 $taskReceipts=Get-Content -Raw -LiteralPath $taskFixture|ConvertFrom-Json
 if($taskReceipts.Count -ne 9){throw 'Normalized-Fixtureanzahl falsch'}
 foreach($taskReceipt in $taskReceipts){if($taskReceipt.result.verified -eq $true -and ($taskReceipt.result.getterPasses -ne 2 -or $taskReceipt.request.verifyPath -ne $taskReceipt.request.path -or $taskReceipt.request.expected -ne $taskReceipt.request.args[0])){throw 'Unpassender verifizierter Methoden-Readback'}}
 if(@($taskReceipts|Where-Object {$_.result.state -eq 'READBACK_MISMATCH' -and $_.result.executed -eq $true}).Count -ne 1){throw 'Takeover-Mismatchnachweis fehlt'}
 $taskRuntime=Get-Content -Raw -LiteralPath 'docs\NORMALIZED_INVOCATIONS_RUNTIME_INVENTORY.json'|ConvertFrom-Json
 $taskRuntimeTime=if($taskRuntime.timestamp -is [DateTime]){$taskRuntime.timestamp.ToUniversalTime()}else{[DateTime]::Parse($taskRuntime.timestamp,[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::RoundtripKind).ToUniversalTime()}
 if(([DateTime]::UtcNow-$taskRuntimeTime).TotalSeconds -gt 60 -or $taskRuntime.status -ne 'BITWIG_AND_OWN_HTTP_ABSENT_VERIFIED'){throw 'Aktuelle Offline-Runtime nicht unabhängig bestätigt'}
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='NORMALIZED_INVOCATIONS_CANDIDATE_BUILD_PASS';directory=$taskDir;buildId=$taskBuild.buildId;buildDate=$taskBuild.buildDate;archive=$taskArchive;archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;archiveSha256=(Get-FileHash -LiteralPath $taskArchive).Hash.ToLowerInvariant();testLog=$taskLogPath;testLogSha256=(Get-FileHash -LiteralPath $taskLogPath).Hash.ToLowerInvariant();failedReviewLog='logs/normalized-invocations-candidate-build-binding-review-failed.log';beforeReviewPassLog='logs/normalized-invocations-candidate-build-before-binding-review-pass.log';nodeTests=264;javaTestClasses=$taskJava;setPreflightJavaChecks=93;incrementJavaChecks=50;parameterAutomationJavaChecks=38;methodArgumentsJavaChecks=95;playingNotesJavaChecks=25;queryResultsJavaChecks=104;normalizedInvocationsJavaChecks=56;sceneNameJavaChecks=39;laterReadbackJavaChecks=27;commandEvidenceJavaChecks=25;javaFixtureFile=$taskFixture;javaFixtureSha256=(Get-FileHash -LiteralPath $taskFixture).Hash.ToLowerInvariant();javaFixtureReceipts=9;syntheticHttpFixtureCalls=18;toolCount=69;examples=77;sourceFilesPlusLock=105;syntaxModules=86;archiveServiceVerified=$true;archiveBuildIdVerified=$true;noBitwigOrTestClasses=$true;baseBuildId=$taskBase.buildId;baseArchiveUnchanged=$true;parentArchiveUnchanged=$true;frozenPackageSourcesAndTargetsUnchanged=$true;runtimeInventoryStatus=$taskRuntime.status;runtimeProofTimestamp=$taskRuntime.timestamp;httpBuildId=$null;nativeBuildId=$null;projectName=$null;runtimeAvailable=$false;candidateInstalled=$false;liveCandidateVerified=$false;mutationsIssued=0;processesRestarted=0;securityChanged=$false;goalComplete=$false}
 foreach($taskTarget in @('docs\NORMALIZED_INVOCATIONS_CANDIDATE_BUILD_VERIFICATION.json',(Join-Path $taskDir 'docs\NORMALIZED_INVOCATIONS_CANDIDATE_BUILD_VERIFICATION.json'))){$taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $taskTarget -Encoding utf8}
 [pscustomobject]@{status=$taskReport.status;buildId=$taskReport.buildId;nodeTests=264;javaClasses=$taskJava.Count;newJavaChecks=56;archiveBytes=$taskReport.archiveBytes;installed=$false}|ConvertTo-Json -Compress
}finally{Pop-Location}
