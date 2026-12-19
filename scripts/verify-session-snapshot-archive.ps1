[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskProof=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\SESSION_SNAPSHOT_CANDIDATE_VERIFICATION.json')|ConvertFrom-Json
if((Get-FileHash -LiteralPath $taskProof.archive).Hash.ToLowerInvariant() -ne $taskProof.archiveSha256){throw 'Kandidatenarchiv abweichend'}
$taskCheck=Join-Path $taskRoot ('checks\session-snapshot-archive-'+[Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $taskCheck|Out-Null
$taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin'
$taskCp=@($taskProof.archive,'C:\Program Files\Bitwig Studio\bin\bitwig.jar','C:\Program Files\Bitwig Studio\bin\libs.jar','C:\Program Files\Bitwig Studio\bin') -join ';'
$taskSources=@(Get-ChildItem -LiteralPath (Join-Path $taskProof.directory 'extension\src\test') -Recurse -File -Filter '*.java'|ForEach-Object FullName)
& (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskCp -d $taskCheck $taskSources
if($LASTEXITCODE){throw 'Öffentliche Tests gegen gepacktes Archiv nicht kompiliert'}
$taskFixtures=Join-Path $taskCheck 'session-snapshot-archive-fixtures.json'
$taskOutput=& (Join-Path $taskJdk 'java.exe') -classpath ($taskCheck+';'+$taskCp) de.jextcy.bitwigmcp.SessionSnapshotTest $taskFixtures
if($LASTEXITCODE -or [string]$taskOutput -notmatch 'SessionSnapshotTest PASS checks=107 receipts=6 mutations=0'){throw 'Gepackter Dispatcher/Sends nicht bestätigt'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskClassesDirs=@(Get-ChildItem -LiteralPath (Join-Path $taskProof.directory 'build') -Directory -Filter 'classes-*'|Where-Object {
 $taskEmbeddedPath=Join-Path $_.FullName 'build-info.json'
 (Test-Path -LiteralPath $taskEmbeddedPath) -and (Get-Content -Raw -LiteralPath $taskEmbeddedPath|ConvertFrom-Json).buildId -eq $taskProof.buildId
})
if($taskClassesDirs.Count -ne 1){throw 'Frisches eindeutiges Kompilat fehlt'}
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskProof.archive)
try{
 $taskClasses=@($taskZip.Entries|Where-Object FullName -like '*.class')
 $taskChecks=0
 foreach($taskClass in $taskClasses){
  if($taskClass.FullName -match '^com/bitwig/' -or $taskClass.FullName -match 'Test[^/]*\.class$'){throw 'Bitwig- oder Testklasse im Releasearchiv'}
  $taskCompiled=Join-Path $taskClassesDirs[0].FullName $taskClass.FullName
  if(!(Test-Path -LiteralPath $taskCompiled -PathType Leaf)){throw 'Kompilierte Klasse fehlt'}
  $taskHash=[Security.Cryptography.SHA256]::Create()
  try{$taskStream=$taskClass.Open();try{$taskPacked=[Convert]::ToHexString($taskHash.ComputeHash($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose()}}finally{$taskHash.Dispose()}
  if($taskPacked -ne (Get-FileHash -LiteralPath $taskCompiled).Hash.ToLowerInvariant()){throw ('Gepackter Code abweichend: '+$taskClass.FullName)}
  $taskChecks++
 }
 $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open());try{$taskEmbedded=$taskReader.ReadToEnd()|ConvertFrom-Json}finally{$taskReader.Dispose()}
 if($taskEmbedded.buildId -ne $taskProof.buildId){throw 'Eingebetteter Build abweichend'}
 $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition').Open());try{$taskService=$taskReader.ReadToEnd().Trim()}finally{$taskReader.Dispose()}
 if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Service-Entry abweichend'}
}finally{$taskZip.Dispose()}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SESSION_SNAPSHOT_PACKAGED_NATIVE_DISPATCH_AND_CLASS_PARITY_PASS';buildId=$taskProof.buildId;archive=$taskProof.archive;archiveSha256=$taskProof.archiveSha256;compiledClassesCompared=$taskChecks;testCompilationAgainstArchive=$true;testSources=$taskSources.Count;javaChecks=107;actualPackagedExecuteReceipts=6;fixturePath=$taskFixtures;fixtureSha256=(Get-FileHash -LiteralPath $taskFixtures).Hash.ToLowerInvariant();publicInterfaceMocks=$true;nativeBitwigWrites=0;liveBitwigVerified=$false;scope='Actual packaged Extension.execute and SessionSnapshot plus every packed class byte compared with the fresh compiler output. Public API mocks; no native Bitwig candidate proof.'}
$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\SESSION_SNAPSHOT_ARCHIVE_VERIFICATION.json') -Encoding utf8
$taskReport|ConvertTo-Json -Depth 4 -Compress
