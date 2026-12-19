$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskOverlay=Join-Path $taskRoot 'builds/launcher-stable-getter-overlay-20261018'
New-Item -ItemType Directory -Path $taskOverlay -Force | Out-Null
$taskJavac=Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe'
$taskSources=@('extension/src/main/java/de/jextcy/bitwigmcp/LauncherActivity.java','extension/src/main/java/de/jextcy/bitwigmcp/LauncherDefaults.java','extension/src/test/java/de/jextcy/bitwigmcp/LauncherStableGetterReadTest.java','extension/src/test/java/de/jextcy/bitwigmcp/LauncherDefaultsFreshnessEvidenceTest.java') | ForEach-Object {Join-Path $taskDev $_}
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskOverlay $taskSources
if($LASTEXITCODE){throw 'Targeted launcher compilation failed'}
$taskClasspath=$taskOverlay+';'+$taskRuntime.classpath
& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.LauncherStableGetterReadTest (Join-Path $taskDev 'docs/launcher-stable-getter-fixtures.json') (Join-Path $taskDev 'docs/launcher-activity-freshness-baseline.json')
if($LASTEXITCODE){throw 'Launcher stable getter regression failed'}
& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.LauncherActivityFreshnessTest (Join-Path $taskRoot 'docs/LAUNCHER_EXISTING_STRICT_FRESHNESS_FIXTURES_20261018.json') (Join-Path $taskDev 'docs/launcher-activity-freshness-baseline.json')
if($LASTEXITCODE){throw 'Existing launcher strict freshness regression failed'}
& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.LauncherDefaultsTest (Join-Path $taskRoot 'docs/LAUNCHER_EXISTING_DEFAULTS_STRICT_FIXTURES_20261018.json')
if($LASTEXITCODE){throw 'Existing defaults strict regression failed'}
& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.LauncherDefaultsFreshnessEvidenceTest (Join-Path $taskRoot 'docs/LAUNCHER_UPDATED_DIAGNOSTIC_FIXTURES_20261018.json')
if($LASTEXITCODE){throw 'Updated defaults diagnostic regression failed'}
