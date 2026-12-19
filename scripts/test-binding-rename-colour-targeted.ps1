param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskWork=Join-Path $taskRoot 'release-candidates\note-preflight-evidence-20261010'
$taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin'
$taskTarget=Join-Path $taskWork ('build\targeted-binding-rename-colour-'+[guid]::NewGuid().ToString('N'))
$taskClasses=Join-Path $taskTarget 'classes';$taskTests=Join-Path $taskTarget 'tests'
New-Item -ItemType Directory -Path $taskClasses,$taskTests|Out-Null
$taskCp='C:\Program Files\Bitwig Studio\bin\bitwig.jar;C:\Program Files\Bitwig Studio\bin\libs.jar;C:\Program Files\Bitwig Studio\bin'
$taskSources=@(Get-ChildItem -LiteralPath (Join-Path $taskWork 'extension\src\main') -Recurse -File -Filter '*.java'|ForEach-Object FullName)
& (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskCp -d $taskClasses $taskSources
if($LASTEXITCODE){throw 'Gezielte Java-Kompilation fehlgeschlagen'}
$taskTestSources=@(Get-ChildItem -LiteralPath (Join-Path $taskWork 'extension\src\test') -Recurse -File -Filter '*.java'|ForEach-Object FullName)
& (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath ($taskClasses+';'+$taskCp) -d $taskTests $taskTestSources
if($LASTEXITCODE){throw 'Gezielte Java-Test-Kompilation fehlgeschlagen'}
Push-Location $taskWork
try{
 & (Join-Path $taskJdk 'java.exe') -classpath ($taskTests+';'+$taskClasses+';'+$taskCp) de.jextcy.bitwigmcp.GraphTest 'docs/bank-getter-evidence-fixtures.json' 'docs/note-binding-evidence-fixtures.json'
 if($LASTEXITCODE){throw 'Graph-/Binding-/Scene-Tests fehlgeschlagen'}
 & (Join-Path $taskJdk 'java.exe') -classpath ($taskTests+';'+$taskClasses+';'+$taskCp) de.jextcy.bitwigmcp.CommandEvidenceTest
 if($LASTEXITCODE){throw 'Color-Dispatch-Evidence fehlgeschlagen'}
}finally{Pop-Location}
