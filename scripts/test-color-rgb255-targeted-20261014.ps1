$ErrorActionPreference='Stop'
$devRoot=Join-Path $PSScriptRoot '..\release-candidates\note-preflight-evidence-20261010'
$devRoot=[IO.Path]::GetFullPath($devRoot)
$taskOut=Join-Path $devRoot ('checks\color-rgb255-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskOut | Out-Null
$taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin'
$taskCp='C:\Program Files\Bitwig Studio\bin\bitwig.jar;C:\Program Files\Bitwig Studio\bin\libs.jar;C:\Program Files\Bitwig Studio\bin'
$taskSources=@(Get-ChildItem -LiteralPath (Join-Path $devRoot 'extension\src') -Recurse -File -Filter '*.java' | ForEach-Object FullName)
$taskArgs=Join-Path $taskOut 'javac-sources.txt'
[IO.File]::WriteAllLines($taskArgs,@($taskSources | ForEach-Object { '"'+$_.Replace('\','/')+'"' }),[Text.UTF8Encoding]::new($false))
& (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskCp -d $taskOut ('@'+$taskArgs)
if($LASTEXITCODE){throw 'Targeted Java compile failed'}
Push-Location $devRoot
try {
& (Join-Path $taskJdk 'java.exe') -cp ($taskOut+';'+$taskCp) de.jextcy.bitwigmcp.ColorRgb255Test docs/color-rgb255-runtime.json docs/color-rgb255-fixtures.json
if($LASTEXITCODE){throw 'ColorRgb255Test failed'}
& (Join-Path $taskJdk 'java.exe') -cp ($taskOut+';'+$taskCp) de.jextcy.bitwigmcp.SetValuePreflightTest
if($LASTEXITCODE){throw 'SetValuePreflightTest failed'}
& (Join-Path $taskJdk 'java.exe') -cp ($taskOut+';'+$taskCp) de.jextcy.bitwigmcp.LaterReadbackTest
if($LASTEXITCODE){throw 'LaterReadbackTest failed'}
} finally {Pop-Location}
