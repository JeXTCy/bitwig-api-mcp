[CmdletBinding()]
param([string]$JdkHome='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10',[string]$BitwigHome='C:\Program Files\Bitwig Studio')
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskPreview=Get-Content -LiteralPath 'docs\NATIVE_EVENT_PREVIEW_PREPARATION.json' -Raw | ConvertFrom-Json
 $taskDir=Join-Path (Get-Location) $taskPreview.directory
 $taskOriginal=Join-Path (Get-Location) 'extension\src\main\java\de\jextcy\bitwigmcp\Extension.java'
 $taskOriginalGraph=Join-Path (Get-Location) 'extension\src\main\java\de\jextcy\bitwigmcp\Graph.java'
 if ((Get-FileHash -LiteralPath $taskOriginal -Algorithm SHA256).Hash.ToLower() -ne $taskPreview.originalExtensionSha256) {throw 'Originalsource geaendert; Preview nicht mehr passend.'}
 if ((Get-FileHash -LiteralPath $taskOriginalGraph -Algorithm SHA256).Hash.ToLower() -ne $taskPreview.originalGraphSha256) {throw 'Originalgraph geaendert; Preview nicht mehr passend.'}
 $taskClasses=Join-Path $taskDir 'classes'
 New-Item -ItemType Directory -Path $taskClasses | Out-Null
 $taskClasspath=@((Join-Path $BitwigHome 'bin\bitwig.jar'),(Join-Path $BitwigHome 'bin\libs.jar'),(Join-Path $BitwigHome 'bin')) -join ';'
 $taskSources=@(Get-ChildItem -LiteralPath 'extension\src\main' -Recurse -File -Filter '*.java' | Where-Object {$_.FullName -ne $taskOriginal -and $_.FullName -ne $taskOriginalGraph} | ForEach-Object FullName)
 $taskSources+=@(Get-ChildItem -LiteralPath 'extension\src\test' -Recurse -File -Filter '*.java' | ForEach-Object FullName)
 $taskSources+=@(Get-ChildItem -LiteralPath $taskDir -File -Filter '*.java' | ForEach-Object FullName)
 & (Join-Path $JdkHome 'bin\javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskClasspath -d $taskClasses $taskSources
 if($LASTEXITCODE){throw 'Native-Ereignispreview kompiliert nicht gegen installierte oeffentliche API.'}
 foreach($taskClass in @('GraphTest','ScopedEventsTest')) {
  & (Join-Path $JdkHome 'bin\java.exe') -classpath ($taskClasses+';'+$taskClasspath) ('de.jextcy.bitwigmcp.'+$taskClass)
  if($LASTEXITCODE){throw "Java-Test $taskClass fehlgeschlagen."}
 }
 $taskFixtures=Join-Path $taskDir 'native-event-fixtures.json'
 & (Join-Path $JdkHome 'bin\java.exe') -classpath ($taskClasses+';'+$taskClasspath) de.jextcy.bitwigmcp.NativeEventsTest $taskFixtures
 if($LASTEXITCODE){throw 'NativeEventsTest fehlgeschlagen.'}
 $taskFiles=@('Extension.java','Graph.java','ScopedEvents.java','NativeEvents.java','ScopedEventsTest.java','NativeEventsTest.java') | ForEach-Object {[ordered]@{path=(Join-Path $taskPreview.directory $_);sha256=(Get-FileHash -LiteralPath (Join-Path $taskDir $_) -Algorithm SHA256).Hash.ToLower()}}
 [ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='NATIVE_EVENT_PREVIEW_JAVA_PASS';directory=$taskPreview.directory;classes=$taskClasses;fixtures=$taskFixtures;fixtureSha256=(Get-FileHash -LiteralPath $taskFixtures -Algorithm SHA256).Hash.ToLower();files=@($taskFiles);compiledAgainstInstalledPublicApi=$true;productionSourceChanged=$false;productionArchiveChanged=$false;liveBitwigVerified=$false;scope='Copied Extension with callback/scoped-value/selection-cursor wiring plus production Java sources/tests; GraphTest, ScopedEventsTest and NativeEventsTest run with public API interface mocks. No runtime installation.'} | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath 'docs\NATIVE_EVENT_PREVIEW_JAVA_VERIFICATION.json' -Encoding utf8
} finally {Pop-Location}
