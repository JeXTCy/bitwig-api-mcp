[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskCommon=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10'
$taskBitwig='C:\Program Files\Bitwig Studio'
$taskClasses=Join-Path $taskCommon ('build\launcher-file-check-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskClasses -Force | Out-Null
$taskClasspath=@((Join-Path $taskBitwig 'bin\bitwig.jar'),(Join-Path $taskBitwig 'bin\libs.jar'),(Join-Path $taskBitwig 'bin')) -join ';'
Push-Location $taskCommon
try {
 $taskSources=@(Get-ChildItem -LiteralPath 'extension/src/main','extension/src/test' -Recurse -File -Filter '*.java' | ForEach-Object FullName)
 & (Join-Path $taskJdk 'bin\javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskClasspath -d $taskClasses $taskSources
 if($LASTEXITCODE){throw 'Java-Quellen/Tests kompilieren nicht.'}
 foreach($taskTest in @('LauncherFileImportTest','GraphTest','LaterReadbackTest','ClipPlayRangeBindingsTest','CommandEvidenceTest')) {
  $taskArgs=@('-classpath',($taskClasses+';'+$taskClasspath),('de.jextcy.bitwigmcp.'+$taskTest))
  if($taskTest -eq 'ClipPlayRangeBindingsTest'){$taskArgs+='docs/clip-play-range-java-fixtures.json'}
  if($taskTest -eq 'LauncherFileImportTest'){$taskArgs+='docs/launcher-file-java-fixtures.json'}
  & (Join-Path $taskJdk 'bin\java.exe') @taskArgs
  if($LASTEXITCODE){throw "Java-Prüfung fehlgeschlagen: $taskTest"}
 }
 [pscustomobject]@{Status='LAUNCHER_FILE_JAVA_COMPILE_AND_TARGETED_TESTS_PASS';SourceFiles=$taskSources.Count;CompiledClasses=$taskClasses;JavaTestsRun=5;NativeBitwigUsed=$false} | ConvertTo-Json
} finally {Pop-Location}
