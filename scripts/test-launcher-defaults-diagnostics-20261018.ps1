$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskOverlay=Join-Path $taskRoot 'builds/launcher-defaults-diagnostic-overlay-20261018'
New-Item -ItemType Directory -Path $taskOverlay -Force | Out-Null
$taskJavac=Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe'
$taskSources=@((Join-Path $taskDev 'extension/src/main/java/de/jextcy/bitwigmcp/LauncherDefaults.java'),(Join-Path $taskDev 'extension/src/test/java/de/jextcy/bitwigmcp/LauncherDefaultsFreshnessEvidenceTest.java'))
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskOverlay $taskSources
if($LASTEXITCODE){throw 'Targeted diagnostic Java compilation failed'}
$taskClasspath=$taskOverlay+';'+$taskRuntime.classpath
& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.LauncherDefaultsFreshnessEvidenceTest (Join-Path $taskDev 'docs/launcher-defaults-diagnostic-fixtures.json')
if($LASTEXITCODE){throw 'Diagnostic provenance regression failed'}
& $taskRuntime.java -classpath $taskClasspath de.jextcy.bitwigmcp.LauncherDefaultsTest (Join-Path $taskRoot 'docs/LAUNCHER_DEFAULTS_EXISTING_REGRESSION_FIXTURES_20261018.json')
if($LASTEXITCODE){throw 'Existing LauncherDefaults regression failed'}
