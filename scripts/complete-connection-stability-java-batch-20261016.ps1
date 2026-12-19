$ErrorActionPreference='Stop'
$stabilityRoot=Split-Path -Parent $PSScriptRoot
$stabilityDev=Join-Path $stabilityRoot 'release-candidates/note-preflight-evidence-20261010'
$stabilityRuntime=Get-Content -LiteralPath (Join-Path $stabilityDev 'docs/note-onset-runtime.json') -Raw | ConvertFrom-Json
$stabilityPlan=Get-Content -LiteralPath (Join-Path $stabilityRoot 'docs/CONNECTION_STABILITY_JAVA_REGRESSION_PLAN_20261016.json') -Raw | ConvertFrom-Json
$stabilityParts=$stabilityRuntime.classpath.Split(';')
$stabilityClasses=$stabilityParts[1]
$stabilityTests=$stabilityParts[0]
$stabilityJavac=Join-Path (Split-Path -Parent $stabilityRuntime.java) 'javac.exe'
Push-Location $stabilityDev
try {
  & $stabilityJavac -proc:none --release 21 -encoding UTF-8 -classpath $stabilityRuntime.classpath -d $stabilityClasses 'extension/src/main/java/de/jextcy/bitwigmcp/Extension.java'
  if($LASTEXITCODE){throw 'Targeted Extension compilation failed'}
  & $stabilityJavac -proc:none --release 21 -encoding UTF-8 -classpath $stabilityRuntime.classpath -d $stabilityTests 'extension/src/test/java/de/jextcy/bitwigmcp/ControllerLifecycleIsolationTest.java'
  if($LASTEXITCODE){throw 'Targeted lifecycle test compilation failed'}
  $stabilityExecuted=0
  foreach($stabilityCall in $stabilityPlan.calls){
    $stabilityArguments=@($stabilityCall.args)
    & $stabilityRuntime.java -classpath $stabilityRuntime.classpath $stabilityCall.main @stabilityArguments
    if($LASTEXITCODE){throw ('Java regression failed: '+$stabilityCall.main)}
    $stabilityExecuted++
  }
  & node scripts/capability-matrix.mjs
  if($LASTEXITCODE){throw 'API capability matrix normalization failed'}
  & node scripts/build-info.mjs
  if($LASTEXITCODE){throw 'Final build metadata failed'}
  Copy-Item -LiteralPath 'build-info.json' -Destination (Join-Path $stabilityClasses 'build-info.json')
  Copy-Item -LiteralPath 'docs/api-inventory.json' -Destination (Join-Path $stabilityClasses 'api-inventory.json')
  & (Join-Path (Split-Path -Parent $stabilityRuntime.java) 'jar.exe') --create --file 'dist/Bitwig-API-MCP.bwextension' -C $stabilityClasses .
  if($LASTEXITCODE){throw 'Final incremental packaging failed'}
  & node scripts/docs.mjs
  if($LASTEXITCODE){throw 'Tool documentation failed'}
  & node scripts/verify-source.mjs
  if($LASTEXITCODE){throw 'Final source verification failed'}
  $stabilityReceipt=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='FINAL_JAVA_INCREMENTAL_BATCH_VERIFIED';javaCommands=$stabilityExecuted;javaClasspath=$stabilityRuntime.classpath;classes=$stabilityClasses;testClasses=$stabilityTests;totalFullBuilds=1;incrementalCompilation=$true;incrementalPackaging=$true;nativeBitwigCalls=0;installed=$false;fullGoalComplete=$false}
  $stabilityReceipt | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $stabilityRoot 'docs/CONNECTION_STABILITY_FINAL_JAVA_BATCH_20261016.json') -Encoding utf8NoBOM
} finally {Pop-Location}
