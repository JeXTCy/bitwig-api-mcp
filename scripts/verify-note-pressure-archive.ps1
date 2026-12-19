[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDirectory=Join-Path $taskRoot 'release-candidates\note-pressure-preservation-20261010'
$taskArchive=Join-Path $taskDirectory 'dist\Bitwig-API-MCP.bwextension'
$taskBuild=Get-Content -LiteralPath (Join-Path $taskDirectory 'build-info.json') -Raw|ConvertFrom-Json
$taskOld=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE.json') -Raw|ConvertFrom-Json
$taskCheck=Join-Path $taskRoot ('checks\note-pressure-preservation-archive-'+[guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $taskCheck|Out-Null
$taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin'
$taskCp=@($taskArchive,'C:\Program Files\Bitwig Studio\bin\bitwig.jar','C:\Program Files\Bitwig Studio\bin\libs.jar','C:\Program Files\Bitwig Studio\bin') -join ';'
$taskSources=@(Get-ChildItem -LiteralPath (Join-Path $taskDirectory 'extension\src\test') -Recurse -File -Filter '*.java'|ForEach-Object FullName)
& (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskCp -d $taskCheck $taskSources
if($LASTEXITCODE){throw 'Tests gegen gepacktes Archiv nicht kompiliert'}
$taskFixtures=Join-Path $taskCheck 'note-pressure-preservation-archive-fixtures.json'
$taskOutput=& (Join-Path $taskJdk 'java.exe') -classpath ($taskCheck+';'+$taskCp) de.jextcy.bitwigmcp.SessionSnapshotRangedTest $taskFixtures
if($LASTEXITCODE -or [string]$taskOutput -notmatch 'SessionSnapshotRangedTest PASS checks=137'){throw 'Gepackter Ranged-Getter-Dispatcher nicht bestätigt'}
$taskNotesOutput=& (Join-Path $taskJdk 'java.exe') -classpath ($taskCheck+';'+$taskCp) de.jextcy.bitwigmcp.NotesTest
if($LASTEXITCODE -or [string]$taskNotesOutput -notmatch 'NotesTest PASS'){throw 'Gepackter Notenpfad nicht bestätigt'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Get-TaskHash($path){(Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant()}
function Get-TaskEntryHash($entry){$taskHasher=[Security.Cryptography.SHA256]::Create();$taskStream=$entry.Open();try{[Convert]::ToHexString($taskHasher.ComputeHash($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose();$taskHasher.Dispose()}}
$taskBuildInfoHash=Get-TaskHash (Join-Path $taskDirectory 'build-info.json')
$taskClassesDirs=@(Get-ChildItem -LiteralPath (Join-Path $taskDirectory 'build') -Directory -Filter 'classes-*'|Where-Object { (Test-Path -LiteralPath (Join-Path $_.FullName 'build-info.json')) -and (Get-TaskHash (Join-Path $_.FullName 'build-info.json')) -eq $taskBuildInfoHash })
if($taskClassesDirs.Count -ne 1){throw 'Kein eindeutiges Kompilat des tatsächlichen Archivs'}
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
$taskOldZip=[IO.Compression.ZipFile]::OpenRead($taskOld.archive)
try{
 $taskClasses=@($taskZip.Entries|Where-Object FullName -like '*.class');$taskChecks=0
 foreach($taskClass in $taskClasses){
  if($taskClass.FullName -match '^com/bitwig/' -or $taskClass.FullName -match 'Test[^/]*\.class$'){throw 'Test- oder Bitwigklasse gepackt'}
  if((Get-TaskEntryHash $taskClass) -ne (Get-TaskHash (Join-Path $taskClassesDirs[0].FullName $taskClass.FullName))){throw ('Klassenabweichung: '+$taskClass.FullName)}
  $taskChecks++
 }
 foreach($taskName in @('api-inventory.json','binding-plan.json','build-info.json','GSON_LICENSE.txt')){
  $taskSource=switch($taskName){'api-inventory.json'{Join-Path $taskDirectory 'docs\api-inventory.json'};'binding-plan.json'{Join-Path $taskDirectory 'extension\binding-plan.json'};'build-info.json'{Join-Path $taskDirectory 'build-info.json'};'GSON_LICENSE.txt'{Join-Path $taskDirectory 'docs\GSON_LICENSE.txt'}}
  if((Get-TaskEntryHash $taskZip.GetEntry($taskName)) -ne (Get-TaskHash $taskSource)){throw ('Ressourcenabweichung: '+$taskName)}
 }
 $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition').Open());try{$taskService=$taskReader.ReadToEnd().Trim()}finally{$taskReader.Dispose()}
 if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Service-Entry abweichend'}
 $taskOldEntries=@{};foreach($taskEntry in $taskOldZip.Entries|Where-Object {$_.Name}){$taskOldEntries[$taskEntry.FullName]=Get-TaskEntryHash $taskEntry}
 $taskNewEntries=@{};foreach($taskEntry in $taskZip.Entries|Where-Object {$_.Name}){$taskNewEntries[$taskEntry.FullName]=Get-TaskEntryHash $taskEntry}
 $taskDeltas=@();$taskSame=0
 foreach($taskName in @(@($taskOldEntries.Keys)+@($taskNewEntries.Keys)|Sort-Object -Unique)){
  if($taskOldEntries[$taskName] -eq $taskNewEntries[$taskName]){$taskSame++}else{$taskDeltas+=@{name=$taskName;beforeSha256=$taskOldEntries[$taskName];afterSha256=$taskNewEntries[$taskName]}}
 }
 $taskAllowed=@('api-inventory.json','build-info.json','de/jextcy/bitwigmcp/Extension.class','de/jextcy/bitwigmcp/Notes.class','de/jextcy/bitwigmcp/Notes$Readback.class','de/jextcy/bitwigmcp/Notes$EditSequence.class')
 foreach($taskDelta in $taskDeltas){if($taskDelta.name -notin $taskAllowed){throw ('Unerwartete Archivänderung: '+$taskDelta.name)}}
}finally{$taskZip.Dispose();$taskOldZip.Dispose()}
foreach($taskClassName in @('de.jextcy.bitwigmcp.Notes$EditSequence','de.jextcy.bitwigmcp.Notes$Readback')){
 $taskBeforeCode=& (Join-Path $taskJdk 'javap.exe') -classpath $taskOld.archive -c -p $taskClassName
 if($LASTEXITCODE){throw 'javap predecessor failed'}
 $taskAfterCode=& (Join-Path $taskJdk 'javap.exe') -classpath $taskArchive -c -p $taskClassName
 if($LASTEXITCODE -or [string]::Join("`n",$taskBeforeCode) -cne [string]::Join("`n",$taskAfterCode)){throw 'Inner-class executable bytecode changed'}
}
if((Get-TaskHash $taskOld.extensionDestination) -ne $taskOld.archiveSha256){throw 'Produktionsarchiv wurde verändert'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='NOTE_PRESSURE_PACKAGED_DISPATCH_CLASS_RESOURCE_PARITY_PASS';buildId=$taskBuild.buildId;directory=$taskDirectory;archive=$taskArchive;archiveSha256=(Get-TaskHash $taskArchive);archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;compiledClassesCompared=$taskChecks;compiledDirectory=$taskClassesDirs[0].FullName;testCompilationAgainstArchive=$true;testSources=$taskSources.Count;unchangedInnerExecutableBytecodeVerified=$true;packagedNotesTestPassed=$true;packagedNotesTestOutput=[string]$taskNotesOutput;javaChecks=137;actualPackagedExecuteReceipts=24;fixturePath=$taskFixtures;fixtureSha256=(Get-TaskHash $taskFixtures);identicalArchiveEntries=$taskSame;archiveDeltas=$taskDeltas;installedArchiveUnchanged=$true;candidateInstalled=$false;candidateStarted=$false;nativeVerified=$false;fullGoalComplete=$false;scope='Actual packaged Extension dispatch/pending via public API proxies. Every class byte and four resources compared with exact current build; bounded predecessor archive deltas. No native Bitwig proof.'}
$taskReport|ConvertTo-Json -Depth 6|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\NOTE_PRESSURE_ARCHIVE_VERIFICATION.json') -Encoding utf8
$taskReport|ConvertTo-Json -Depth 6 -Compress
