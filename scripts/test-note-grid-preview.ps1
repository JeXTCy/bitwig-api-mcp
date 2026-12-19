[CmdletBinding()]
param([string]$JdkHome='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10',[string]$BitwigHome='C:\Program Files\Bitwig Studio')
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskPreview=Get-Content -LiteralPath 'docs\NOTE_GRID_PREVIEW_PREPARATION.json' -Raw|ConvertFrom-Json
 $taskDir=Join-Path (Get-Location) $taskPreview.directory
 $taskOriginal=Join-Path (Get-Location) 'extension\src\main\java\de\jextcy\bitwigmcp\Extension.java'
 $taskOriginalGraph=Join-Path (Get-Location) 'extension\src\main\java\de\jextcy\bitwigmcp\Graph.java'
 if((Get-FileHash -LiteralPath $taskOriginal).Hash.ToLower() -ne $taskPreview.originalExtensionSha256 -or (Get-FileHash -LiteralPath $taskOriginalGraph).Hash.ToLower() -ne $taskPreview.originalGraphSha256){throw 'Produktionssource geändert; Preview passt nicht.'}
 $taskClasses=Join-Path $taskDir 'classes';New-Item -ItemType Directory -Path $taskClasses|Out-Null
 $taskClasspath=@((Join-Path $BitwigHome 'bin\bitwig.jar'),(Join-Path $BitwigHome 'bin\libs.jar'),(Join-Path $BitwigHome 'bin')) -join ';'
 $taskSources=@(Get-ChildItem 'extension\src\main' -Recurse -File -Filter '*.java'|Where-Object {$_.FullName -ne $taskOriginal -and $_.FullName -ne $taskOriginalGraph}|ForEach-Object FullName)
 $taskSources+=@(Get-ChildItem 'extension\src\test' -Recurse -File -Filter '*.java'|ForEach-Object FullName)
 $taskSources+=@(Get-ChildItem -LiteralPath $taskDir -File -Filter '*.java'|ForEach-Object FullName)
 & (Join-Path $JdkHome 'bin\javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskClasspath -d $taskClasses $taskSources
 if($LASTEXITCODE){throw 'Notenraster-Preview kompiliert nicht gegen die installierte öffentliche API.'}
 foreach($taskClass in @('GraphTest','NotesTest')){& (Join-Path $JdkHome 'bin\java.exe') -classpath ($taskClasses+';'+$taskClasspath) ('de.jextcy.bitwigmcp.'+$taskClass);if($LASTEXITCODE){throw "Java-Test $taskClass fehlgeschlagen."}}
 $taskFixtures=Join-Path $taskDir 'note-grid-fixtures.json'
 & (Join-Path $JdkHome 'bin\java.exe') -classpath ($taskClasses+';'+$taskClasspath) de.jextcy.bitwigmcp.NoteGridScopesTest $taskFixtures
 if($LASTEXITCODE){throw 'NoteGridScopesTest fehlgeschlagen.'}
 $taskNames=@('Extension.java','Graph.java','NoteGridScopesTest.java');if(-not $taskPreview.integratedProductionSource){$taskNames+=@('NoteGridScopes.java')};$taskNativeFixtures=$null;$taskNativeHash=$null
 if($taskPreview.eventsIncluded){
  & (Join-Path $JdkHome 'bin\java.exe') -classpath ($taskClasses+';'+$taskClasspath) de.jextcy.bitwigmcp.ScopedEventsTest;if($LASTEXITCODE){throw 'ScopedEventsTest fehlgeschlagen.'}
  $taskNativeFixtures=Join-Path $taskDir 'native-event-fixtures.json'
  & (Join-Path $JdkHome 'bin\java.exe') -classpath ($taskClasses+';'+$taskClasspath) de.jextcy.bitwigmcp.NativeEventsTest $taskNativeFixtures;if($LASTEXITCODE){throw 'NativeEventsTest fehlgeschlagen.'}
  $taskNativeHash=(Get-FileHash -LiteralPath $taskNativeFixtures).Hash.ToLower();$taskNames+=@('ScopedEvents.java','ScopedEventsTest.java','NativeEvents.java','NativeEventsTest.java')
 }
 $taskFiles=$taskNames|ForEach-Object {[ordered]@{path=(Join-Path $taskPreview.directory $_);sha256=(Get-FileHash -LiteralPath (Join-Path $taskDir $_)).Hash.ToLower()}}
 [ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='NOTE_GRID_PUBLIC_JAVA_PREVIEW_PASS';eventsIncluded=$taskPreview.eventsIncluded;directory=$taskPreview.directory;classes=$taskClasses;fixtures=$taskFixtures;fixtureSha256=(Get-FileHash -LiteralPath $taskFixtures).Hash.ToLower();nativeFixtures=$taskNativeFixtures;nativeFixtureSha256=$taskNativeHash;files=@($taskFiles);productionSourceChanged=$false;liveBitwigVerified=$false;scope='Copied Extension/Graph with grid-generation guards and public navigation/read path; GraphTest, NotesTest and new interface-mock NoteGridScopesTest against installed Bitwig API25. Optional combined native event helpers also compiled and their interface mocks run. No build/archive/install or DAW mutation.'}|ConvertTo-Json -Depth 6|Set-Content 'docs\NOTE_GRID_JAVA_PREVIEW_VERIFICATION.json' -Encoding utf8
}finally{Pop-Location}
