$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskOverlay=Join-Path $taskRoot 'builds/monitoring-enum-definition-overlay-20261018'
New-Item -ItemType Directory -Path $taskOverlay -Force | Out-Null
$taskJavac=Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe'
$taskSources=@('extension/src/main/java/de/jextcy/bitwigmcp/TrackMonitoringState.java','extension/src/test/java/de/jextcy/bitwigmcp/MonitoringEnumDefinitionTest.java','extension/src/test/java/de/jextcy/bitwigmcp/MonitoringModeDiagnosticTest.java') | ForEach-Object {Join-Path $taskDev $_}
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskOverlay $taskSources
if($LASTEXITCODE){throw 'Targeted monitoring Java compilation failed'}
$taskClasspath=$taskOverlay+';'+$taskRuntime.classpath
& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.MonitoringEnumDefinitionTest (Join-Path $taskDev 'docs/monitoring-enum-definition-fixtures.json')
if($LASTEXITCODE){throw 'Monitoring enum definition regression failed'}
& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.MonitoringModeDiagnosticTest
if($LASTEXITCODE){throw 'Existing monitoring diagnostic regression failed'}
& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.TrackMonitoringStateTest (Join-Path $taskRoot 'docs/MONITORING_ENUM_EXISTING_RUNTIME_20261018.json') (Join-Path $taskRoot 'docs/MONITORING_ENUM_EXISTING_FIXTURES_20261018.json')
if($LASTEXITCODE){throw 'Existing monitoring state regression failed'}
