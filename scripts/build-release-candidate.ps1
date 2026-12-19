[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskPreparation=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\RELEASE_CANDIDATE_PREPARATION.json') -Raw|ConvertFrom-Json
if($taskPreparation.status -ne 'COMBINED_RELEASE_CANDIDATE_PREPARED'){throw 'Geprüfte Kandidatenvorbereitung fehlt.'}
$taskCandidate=[IO.Path]::GetFullPath($taskPreparation.directory)
$taskAllowed=[IO.Path]::GetFullPath((Join-Path $taskRoot 'release-candidates'))+[IO.Path]::DirectorySeparatorChar
if(!$taskCandidate.StartsWith($taskAllowed,[StringComparison]::OrdinalIgnoreCase) -or !(Test-Path -LiteralPath $taskCandidate -PathType Container)){throw 'Kandidatenpfad außerhalb des erlaubten Projektbereichs.'}
if(((Get-Item -LiteralPath $taskCandidate).Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'Kandidatenverzeichnis darf kein Reparse-Point sein.'}
$taskParentArchive=Join-Path $taskRoot 'dist\Bitwig-API-MCP.bwextension'
$taskInstalled='C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension'
$taskParentHash=(Get-FileHash -LiteralPath $taskParentArchive).Hash.ToLower()
$taskInstalledHash=(Get-FileHash -LiteralPath $taskInstalled).Hash.ToLower()
$taskLog=Join-Path $taskRoot 'logs\release-candidate-build.log'
& (Join-Path $taskCandidate 'build.ps1') *> $taskLog
if($LASTEXITCODE){throw 'Release-Kandidatenbuild fehlgeschlagen; logs/release-candidate-build.log lesen.'}
$taskText=Get-Content -LiteralPath $taskLog -Raw
if($taskText -notmatch '\btests 204\b' -or $taskText -notmatch '\bpass 204\b' -or $taskText -notmatch '\bfail 0\b'){throw 'Erwartete204 integrierten Node-Tests nicht vollständig bestanden.'}
Push-Location $taskRoot
try {& node scripts/verify-source.mjs;if($LASTEXITCODE){throw 'Veröffentlichte Parent-Source wurde verändert.'}}finally{Pop-Location}
$taskParentSource=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\SOURCE_VERIFICATION.json') -Raw|ConvertFrom-Json
$taskBuild=Get-Content -LiteralPath (Join-Path $taskCandidate 'build-info.json') -Raw|ConvertFrom-Json
$taskSource=Get-Content -LiteralPath (Join-Path $taskCandidate 'docs\SOURCE_VERIFICATION.json') -Raw|ConvertFrom-Json
if($taskParentSource.buildId -ne $taskPreparation.parentSourceBuildId -or $taskSource.status -ne 'SOURCE_HASH_PASS' -or $taskBuild.buildId -ne $taskSource.buildId -or $taskBuild.buildId -eq $taskPreparation.parentSourceBuildId){throw 'Source-/Build-Trennung oder Hashprüfung nicht erfüllt.'}
if((Get-FileHash -LiteralPath $taskParentArchive).Hash.ToLower() -ne $taskParentHash -or (Get-FileHash -LiteralPath $taskInstalled).Hash.ToLower() -ne $taskInstalledHash){throw 'Parent-/Installationsarchiv während Kandidatenbuild verändert; aktuellen Zustand separat prüfen.'}
$taskArchive=Join-Path $taskCandidate 'dist\Bitwig-API-MCP.bwextension'
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
try {
 $taskNames=@($taskZip.Entries|ForEach-Object FullName)
 if(@($taskNames|Where-Object {$_ -match '^com/bitwig/' -or $_ -match '(?:^|/)[^/]*Test[^/]*\.class$'}).Count){throw 'Archiv enthält Bitwig- oder Testklassen.'}
 foreach($taskClass in @('Extension','Graph','ScopedEvents','NativeEvents','NoteGridScopes','NoteTransforms')){if($taskNames -notcontains ('de/jextcy/bitwigmcp/'+$taskClass+'.class')){throw ('Laufzeitklasse fehlt im Archiv: '+$taskClass)}}
 $taskServiceEntry=$taskZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition');if(!$taskServiceEntry){throw 'Extension-Serviceeintrag fehlt.'}
 $taskReader=[IO.StreamReader]::new($taskServiceEntry.Open());try{$taskService=$taskReader.ReadToEnd().Trim()}finally{$taskReader.Dispose()}
 if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Extension-Serviceeintrag falsch.'}
 $taskInfoEntry=$taskZip.GetEntry('build-info.json');if(!$taskInfoEntry){throw 'Archiv-Build-ID fehlt.'}
 $taskReader=[IO.StreamReader]::new($taskInfoEntry.Open());try{$taskArchiveInfo=$taskReader.ReadToEnd()|ConvertFrom-Json}finally{$taskReader.Dispose()}
 if($taskArchiveInfo.buildId -ne $taskBuild.buildId -or $taskArchiveInfo.sdkVersion -ne $taskBuild.sdkVersion){throw 'Archiv-/HTTP-Source-Metadaten weichen ab.'}
}finally{$taskZip.Dispose()}
$taskPackage=Get-Content -LiteralPath (Join-Path $taskCandidate 'package.json') -Raw|ConvertFrom-Json
$taskHono=Get-Content -LiteralPath (Join-Path $taskCandidate 'node_modules\@hono\node-server\package.json') -Raw|ConvertFrom-Json
if($taskPackage.dependencies.'@hono/node-server' -ne '2.1.3' -or $taskHono.version -ne '2.1.3'){throw 'Direkter Node-Adapter oder installierte Version falsch.'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='COMBINED_RELEASE_CANDIDATE_BUILD_PASS';directory=$taskCandidate;buildId=$taskBuild.buildId;buildDate=$taskBuild.buildDate;buildCommit=$taskBuild.buildCommit;sdkVersion=$taskBuild.sdkVersion;honoVersion=$taskHono.version;requiredApiVersion=25;nodeTests=204;javaTestClasses=@('GraphTest','NotesTest','ScopedEventsTest','NoteGridScopesTest','NativeEventsTest','NoteTransformsTest');archive=$taskArchive;archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;archiveSha256=(Get-FileHash -LiteralPath $taskArchive).Hash.ToLower();archiveBuildIdVerified=$true;serviceDefinitionVerified=$true;bitwigClassesExcluded=$true;testClassesExcluded=$true;sourceFilesPlusLock=$taskSource.filesPlusDependencyLock;sourceHashVerified=$true;parentSourceBuildId=$taskParentSource.buildId;parentArchiveSha256=$taskParentHash;installedArchiveSha256=$taskInstalledHash;parentSourceModified=$false;parentArchiveModified=$false;installedArchiveModified=$false;testLog=$taskLog;testLogSha256=(Get-FileHash -LiteralPath $taskLog).Hash.ToLower();installed=$false;started=$false;liveBitwigVerified=$false;goalComplete=$false}
$taskJson=$taskReport|ConvertTo-Json -Depth 5
$taskJson|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\RELEASE_CANDIDATE_BUILD_VERIFICATION.json') -Encoding utf8
$taskJson|Set-Content -LiteralPath (Join-Path $taskCandidate 'docs\LOCAL_BUILD_REPORT.json') -Encoding utf8
$taskJson
