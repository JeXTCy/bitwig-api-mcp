[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskPrep=Get-Content -Raw -LiteralPath 'docs\TRANSACTION_CANDIDATE_PREPARATION.json'|ConvertFrom-Json
 $taskDir=[IO.Path]::GetFullPath($taskPrep.directory)
 $taskPrefix=[IO.Path]::GetFullPath((Join-Path (Get-Location) 'release-candidates'))+[IO.Path]::DirectorySeparatorChar
 if(!$taskDir.StartsWith($taskPrefix,[StringComparison]::OrdinalIgnoreCase)){throw 'Kandidatenpfad ungültig'}
 $taskBuild=Get-Content -Raw -LiteralPath (Join-Path $taskDir 'build-info.json')|ConvertFrom-Json
 $taskSource=Get-Content -Raw -LiteralPath (Join-Path $taskDir 'docs\SOURCE_VERIFICATION.json')|ConvertFrom-Json
 if($taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskSource.buildId -ne $taskBuild.buildId -or $taskSource.filesPlusDependencyLock -ne 109){throw 'Quellnachweis stimmt nicht'}
 $taskLogPath=Join-Path (Get-Location) 'logs\transaction-candidate-build.log'
 $taskLog=[IO.File]::ReadAllText($taskLogPath)
 foreach($taskPattern in @('tests 320','pass 320','fail 0','TransactionGuardsTest PASS checks=32','"tools":69,"examples":77','"status":"CANDIDATE_SYNTAX_PASS","modules":91','"status":"SOURCE_HASH_PASS"')){if($taskLog -notmatch ([regex]::Escape($taskPattern))){throw ('Testnachweis fehlt: '+$taskPattern)}}
 $taskBase=Get-Content -Raw -LiteralPath 'docs\SAFE_SMOKE_CANDIDATE_BUILD_VERIFICATION.json'|ConvertFrom-Json
 $taskJava=@('TransactionGuardsTest')+@($taskBase.javaTestClasses)
 foreach($taskClass in $taskJava){if($taskLog -notmatch ([regex]::Escape($taskClass)+' PASS')){throw ('Java-Test fehlt: '+$taskClass)}}
 $taskArchive=Join-Path $taskDir 'dist\Bitwig-API-MCP.bwextension'
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
 try {
  if(@($taskZip.Entries|Where-Object {$_.FullName -match '^com/bitwig/' -or $_.FullName -match 'Test[^/]*\.class$'}).Count){throw 'Bitwig-/Testklassen im Archiv'}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition').Open());try{$taskService=$taskReader.ReadToEnd().Trim()}finally{$taskReader.Dispose()}
  if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Extension-Service falsch'}
  $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open());try{$taskEmbedded=$taskReader.ReadToEnd()|ConvertFrom-Json}finally{$taskReader.Dispose()}
  if($taskEmbedded.buildId -ne $taskBuild.buildId){throw 'Archiv-Build stimmt nicht'}
  $taskStream=$taskZip.GetEntry('de/jextcy/bitwigmcp/Extension.class').Open();$taskMemory=[IO.MemoryStream]::new();try{$taskStream.CopyTo($taskMemory);$taskPool=[Text.Encoding]::UTF8.GetString($taskMemory.ToArray())}finally{$taskStream.Dispose();$taskMemory.Dispose()}
  foreach($taskSymbol in @('extensionInstanceId','expectedExtensionInstanceId','observedRevision','expectedParameterRevision','checkExtensionInstance','STALE_EXTENSION_INSTANCE')){if(!$taskPool.Contains($taskSymbol)){throw ('Kompilierte Sicherung fehlt: '+$taskSymbol)}}
 }finally{$taskZip.Dispose()}
 $taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='TRANSACTION_CANDIDATE_BUILD_PASS';directory=$taskDir;buildId=$taskBuild.buildId;archive=$taskArchive;archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;archiveSha256=(Get-FileHash -LiteralPath $taskArchive).Hash.ToLowerInvariant();testLog=$taskLogPath;testLogSha256=(Get-FileHash -LiteralPath $taskLogPath).Hash.ToLowerInvariant();nodeTests=320;javaTestClasses=$taskJava;newTransactionHttpTests=9;newJournalTests=27;newJavaGuardChecks=32;syntaxModules=91;sourceFilesPlusLock=109;tools=69;examples=77;archiveServiceVerified=$true;archiveBuildVerified=$true;compiledGuardSymbolsVerified=$true;publicInterfaceMocks=$true;httpServiceMocks=$true;candidateInstalled=$false;liveCandidateVerified=$false;fullGoalComplete=$false;mutationsIssuedToBitwig=0;processesStartedForLive=0;processesStoppedForLive=0;securityChanged=$false}
 $taskReport|ConvertTo-Json -Depth 8|Set-Content -LiteralPath 'docs\TRANSACTION_CANDIDATE_BUILD_VERIFICATION.json' -Encoding utf8
 $taskReport|ConvertTo-Json -Depth 8 -Compress
}finally{Pop-Location}
