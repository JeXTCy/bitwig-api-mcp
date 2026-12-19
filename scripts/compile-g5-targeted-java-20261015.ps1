param([string]$Stage='baseline')
$ErrorActionPreference='Stop'
$scopeRoot=Split-Path $PSScriptRoot -Parent
$scopeDev=Join-Path $scopeRoot 'release-candidates/note-preflight-evidence-20261010'
$scopeJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10'
$scopeOut=Join-Path $scopeRoot ('builds/g5-java-targeted-'+$Stage+'-20261015')
if(Test-Path -LiteralPath $scopeOut){throw 'Gezielter Compilerpfad existiert bereits'}
New-Item -ItemType Directory -Path (Join-Path $scopeOut 'classes'),(Join-Path $scopeOut 'tests')|Out-Null
$scopeCp='C:\Program Files\Bitwig Studio\bin\bitwig.jar;C:\Program Files\Bitwig Studio\bin\libs.jar;C:\Program Files\Bitwig Studio\bin'
$scopeMain=@(Get-ChildItem -LiteralPath (Join-Path $scopeDev 'extension/src/main') -Recurse -Filter '*.java'|ForEach-Object FullName)
& (Join-Path $scopeJdk 'bin/javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $scopeCp -d (Join-Path $scopeOut 'classes') $scopeMain
if($LASTEXITCODE){throw 'Gezielter Java-Produktcompiler fehlgeschlagen'}
$scopeTests=@(Get-ChildItem -LiteralPath (Join-Path $scopeDev 'extension/src/test') -Recurse -Filter '*.java'|ForEach-Object FullName)
$scopeRuntimeCp=(Join-Path $scopeOut 'tests')+';'+(Join-Path $scopeOut 'classes')+';'+$scopeCp
& (Join-Path $scopeJdk 'bin/javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath ((Join-Path $scopeOut 'classes')+';'+$scopeCp) -d (Join-Path $scopeOut 'tests') $scopeTests
if($LASTEXITCODE){throw 'Gezielter Java-Testcompiler fehlgeschlagen'}
@{timestamp=[DateTime]::UtcNow.ToString('o');stage=$Stage;java=(Join-Path $scopeJdk 'bin/java.exe');classpath=$scopeRuntimeCp;mainSources=$scopeMain.Count;testSources=$scopeTests.Count;fullBuild=$false;nativeVerified=$false}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $scopeOut 'compile-result.json') -Encoding utf8
Write-Output ('TARGETED_JAVA_COMPILE_PASS stage='+$Stage+' main='+$scopeMain.Count+' tests='+$scopeTests.Count+' fullBuild=false')
