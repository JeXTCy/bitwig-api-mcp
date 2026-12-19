[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskProof=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\SEND_BANK_CANDIDATE_VERIFICATION.json')|ConvertFrom-Json
if((Get-FileHash -LiteralPath $taskProof.archive).Hash.ToLowerInvariant() -ne $taskProof.archiveSha256){throw 'Kandidatenarchiv abweichend'}
$taskCheck=Join-Path $taskRoot ('checks\send-bank-archive-'+[Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $taskCheck|Out-Null
$taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin'
$taskCp=@($taskProof.archive,'C:\Program Files\Bitwig Studio\bin\bitwig.jar','C:\Program Files\Bitwig Studio\bin\libs.jar','C:\Program Files\Bitwig Studio\bin') -join ';'
$taskSources=@(Get-ChildItem -LiteralPath (Join-Path $taskProof.directory 'extension\src\test') -Recurse -File -Filter '*.java'|ForEach-Object FullName)
& (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskCp -d $taskCheck $taskSources
if($LASTEXITCODE){throw 'Öffentliche Tests gegen gepacktes Archiv nicht kompiliert'}
$taskFixtures=Join-Path $taskCheck 'send-bank-archive-fixtures.json'
$taskOutput=& (Join-Path $taskJdk 'java.exe') -classpath ($taskCheck+';'+$taskCp) de.jextcy.bitwigmcp.SendBankStateTest $taskFixtures
if($LASTEXITCODE -or [string]$taskOutput -notmatch 'SendBankStateTest PASS checks=76 receipts=6 mutations=0'){throw 'Gepackter Dispatcher/Sends nicht bestätigt'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskProof.archive)
try{
 if(@($taskZip.Entries|Where-Object {$_.FullName -match '^com/bitwig/' -or $_.FullName -match 'Test[^/]*\.class$'}).Count){throw 'Fremde API-/Testklassen im Archiv'}
 foreach($taskName in @('de/jextcy/bitwigmcp/SendBankState.class','de/jextcy/bitwigmcp/SendBankState$Frame.class','de/jextcy/bitwigmcp/SendBankState$Capture.class')){if(!$taskZip.GetEntry($taskName)){throw 'Kompilierte Send-Klasse fehlt'}}
 $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('build-info.json').Open());try{$taskEmbedded=$taskReader.ReadToEnd()|ConvertFrom-Json}finally{$taskReader.Dispose()}
 if($taskEmbedded.buildId -ne $taskProof.buildId){throw 'Eingebetteter Build abweichend'}
 $taskReader=[IO.StreamReader]::new($taskZip.GetEntry('META-INF/services/com.bitwig.extension.ExtensionDefinition').Open());try{$taskService=$taskReader.ReadToEnd().Trim()}finally{$taskReader.Dispose()}
 if($taskService -ne 'de.jextcy.bitwigmcp.Definition'){throw 'Service-Entry abweichend'}
 $taskClasses=@($taskZip.Entries|Where-Object FullName -match '^de/jextcy/bitwigmcp/.*\.class$').Count
}finally{$taskZip.Dispose()}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SEND_BANK_PACKAGED_NATIVE_DISPATCH_PASS';buildId=$taskProof.buildId;archive=$taskProof.archive;archiveSha256=$taskProof.archiveSha256;compiledClasses=$taskClasses;testCompilationAgainstArchive=$true;testSources=$taskSources.Count;javaChecks=76;actualPackagedExecuteReceipts=6;fixturePath=$taskFixtures;fixtureSha256=(Get-FileHash -LiteralPath $taskFixtures).Hash.ToLowerInvariant();publicInterfaceMocks=$true;nativeBitwigWrites=0;liveBitwigVerified=$false;scope='Actual compiled packaged Extension.execute and SendBankState with public API mocks. No Bitwig host/bridge/runtime proof.'}
$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\SEND_BANK_ARCHIVE_VERIFICATION.json') -Encoding utf8
$taskReport|ConvertTo-Json -Depth 4 -Compress
