[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$debugRoot=Split-Path -Parent $PSScriptRoot
$debugProof=Get-Content -Raw -LiteralPath (Join-Path $debugRoot 'docs\NATIVE_EVENT_ORIGIN_VERIFICATION.json')|ConvertFrom-Json
if((Get-FileHash -LiteralPath $debugProof.archive).Hash.ToLowerInvariant() -ne $debugProof.archiveSha256){throw 'Kandidatenarchiv abweichend'}
$debugCheck=Join-Path $debugRoot ('checks\native-event-origin-archive-'+[Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $debugCheck|Out-Null
$debugJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin'
$debugCp=@($debugProof.archive,'C:\Program Files\Bitwig Studio\bin\bitwig.jar','C:\Program Files\Bitwig Studio\bin\libs.jar','C:\Program Files\Bitwig Studio\bin') -join ';'
$debugSources=@(Get-ChildItem -LiteralPath (Join-Path $debugProof.directory 'extension\src\test') -Recurse -File -Filter '*.java'|ForEach-Object FullName)
& (Join-Path $debugJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $debugCp -d $debugCheck $debugSources
if($LASTEXITCODE){throw 'Tests gegen gepacktes Archiv nicht kompiliert'}
$debugFixtures=Join-Path $debugCheck 'session-snapshot-archive-fixtures.json'
$debugOutput=& (Join-Path $debugJdk 'java.exe') -classpath ($debugCheck+';'+$debugCp) de.jextcy.bitwigmcp.SessionSnapshotTest $debugFixtures
if($LASTEXITCODE -or [string]$debugOutput -notmatch 'SessionSnapshotTest PASS checks=107 receipts=6 mutations=0'){throw 'Gepackter Dispatcher/Snapshot nicht bestätigt'}
$originEnvelopeOutput=& (Join-Path $debugJdk 'java.exe') -classpath ($debugCheck+';'+$debugCp) de.jextcy.bitwigmcp.NativeEventEnvelopeTest
if($LASTEXITCODE -or [string]$originEnvelopeOutput -notmatch 'NativeEventEnvelopeTest PASS checks=45'){throw 'Gepackter Ereignisemitter nicht bestätigt'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$debugClassesDirs=@(Get-ChildItem -LiteralPath (Join-Path $debugProof.directory 'build') -Directory -Filter 'classes-*'|Where-Object {
 $debugEmbeddedPath=Join-Path $_.FullName 'build-info.json'
 if(Test-Path -LiteralPath $debugEmbeddedPath){$debugEmbeddedBuild=Get-Content -Raw -LiteralPath $debugEmbeddedPath|ConvertFrom-Json; $debugEmbeddedBuild.buildId -eq $debugProof.buildId -and $debugEmbeddedBuild.buildDate -eq $debugProof.buildDate}
})
if($debugClassesDirs.Count -ne 1){throw 'Eindeutiges frisches Kompilat mit Build-Datum fehlt'}
$debugZip=[IO.Compression.ZipFile]::OpenRead($debugProof.archive)
try{
 $debugClasses=@($debugZip.Entries|Where-Object FullName -like '*.class');$debugChecks=0
 foreach($debugClass in $debugClasses){
  if($debugClass.FullName -match '^com/bitwig/' -or $debugClass.FullName -match 'Test[^/]*\.class$'){throw 'Bitwig- oder Testklasse im Releasearchiv'}
  $debugCompiled=Join-Path $debugClassesDirs[0].FullName $debugClass.FullName
  if(!(Test-Path -LiteralPath $debugCompiled -PathType Leaf)){throw 'Kompilierte Klasse fehlt'}
  $debugHash=[Security.Cryptography.SHA256]::Create()
  try{$debugStream=$debugClass.Open();try{$debugPacked=[Convert]::ToHexString($debugHash.ComputeHash($debugStream)).ToLowerInvariant()}finally{$debugStream.Dispose()}}finally{$debugHash.Dispose()}
  if($debugPacked -ne (Get-FileHash -LiteralPath $debugCompiled).Hash.ToLowerInvariant()){throw ('Gepackter Code abweichend: '+$debugClass.FullName)}
  $debugChecks++
 }
 $debugReader=[IO.StreamReader]::new($debugZip.GetEntry('build-info.json').Open());try{$debugEmbedded=$debugReader.ReadToEnd()|ConvertFrom-Json}finally{$debugReader.Dispose()}
 if($debugEmbedded.buildId -ne $debugProof.buildId -or $debugEmbedded.buildDate -ne $debugProof.buildDate){throw 'Eingebetteter Build abweichend'}
 $debugReader=[IO.StreamReader]::new($debugZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition').Open());try{$debugService=$debugReader.ReadToEnd().Trim()}finally{$debugReader.Dispose()}
 if($debugService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Service-Entry abweichend'}
}finally{$debugZip.Dispose()}
$debugReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='NATIVE_EVENT_ORIGIN_PACKAGED_NATIVE_DISPATCH_AND_CLASS_PARITY_PASS';buildId=$debugProof.buildId;archive=$debugProof.archive;archiveSha256=$debugProof.archiveSha256;compiledClassesCompared=$debugChecks;testCompilationAgainstArchive=$true;testSources=$debugSources.Count;javaChecks=107;nativeEnvelopeChecks=45;actualPackedEmitterChecked=$true;actualPackagedExecuteReceipts=6;fixturePath=$debugFixtures;fixtureSha256=(Get-FileHash -LiteralPath $debugFixtures).Hash.ToLowerInvariant();publicInterfaceMocks=$true;nativeBitwigWrites=0;liveBitwigVerified=$false;scope='Tatsächlich gepackter Extension.execute/Snapshot und jede Klasse bytegleich zum frischen Kompilat. Öffentliche API-Mocks, kein nativer Bitwig-Kandidatenbeweis.'}
$debugReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $debugRoot 'docs\NATIVE_EVENT_ORIGIN_ARCHIVE_VERIFICATION.json') -Encoding utf8
$debugReport|ConvertTo-Json -Depth 4 -Compress
