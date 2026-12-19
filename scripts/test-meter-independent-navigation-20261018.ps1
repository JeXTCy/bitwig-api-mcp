param([switch]$Reproduce)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskOverlay=Join-Path $taskRoot 'builds/meter-independent-navigation-overlay-20261018'
New-Item -ItemType Directory -Path $taskOverlay -Force | Out-Null
$taskJavac=Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe'
$taskSources=@('extension/src/main/java/de/jextcy/bitwigmcp/Graph.java','extension/src/main/java/de/jextcy/bitwigmcp/ChannelMeterBinding.java','extension/src/test/java/de/jextcy/bitwigmcp/MeterIndependentNavigationTest.java') | ForEach-Object {Join-Path $taskDev $_}
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskOverlay $taskSources
if($LASTEXITCODE){throw 'Targeted meter compilation failed'}
$taskClasspath=$taskOverlay+';'+$taskRuntime.classpath
if($Reproduce){& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.MeterIndependentNavigationTest --reproduce}else{& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.MeterIndependentNavigationTest}
if($LASTEXITCODE){throw 'Meter independent navigation regression failed'}
if(!$Reproduce){
 & $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.ChannelMeterBindingTest (Join-Path $taskRoot 'docs/METER_INDEPENDENT_EXISTING_RUNTIME_20261018.json') (Join-Path $taskRoot 'docs/METER_INDEPENDENT_EXISTING_FIXTURES_20261018.json')
 if($LASTEXITCODE){throw 'Existing meter regression failed'}
}
