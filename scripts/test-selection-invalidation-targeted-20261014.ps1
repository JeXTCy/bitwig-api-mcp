$ErrorActionPreference='Stop'
$devRoot=Join-Path $PSScriptRoot '..\release-candidates\note-preflight-evidence-20261010'
$devRoot=[IO.Path]::GetFullPath($devRoot)
$taskOut=Join-Path $devRoot ('checks\selection-invalidation-'+[guid]::NewGuid().ToString('N'))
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
& (Join-Path $taskJdk 'java.exe') -cp ($taskOut+';'+$taskCp) de.jextcy.bitwigmcp.SelectionInvalidationEvidenceTest docs/selection-invalidation-evidence-fixtures.json
if($LASTEXITCODE){throw 'SelectionInvalidationEvidenceTest failed'}
& (Join-Path $taskJdk 'java.exe') -cp ($taskOut+';'+$taskCp) de.jextcy.bitwigmcp.SelectionWindowTest docs/selection-window-fixtures.json docs/selection-window-service-inputs.json
if($LASTEXITCODE){throw 'SelectionWindowTest failed'}
& (Join-Path $taskJdk 'java.exe') -cp ($taskOut+';'+$taskCp) de.jextcy.bitwigmcp.MasterWindowTest docs/master-window-runtime.json docs/master-window-fixtures.json
if($LASTEXITCODE){throw 'MasterWindowTest failed'}
} finally {Pop-Location}


