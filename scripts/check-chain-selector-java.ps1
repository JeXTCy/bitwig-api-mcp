$ErrorActionPreference='Stop'
$taskDev=Join-Path $PSScriptRoot '..\release-candidates\note-preflight-evidence-20261010'
$taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin'
$taskCp='C:\Program Files\Bitwig Studio\bin\bitwig.jar;C:\Program Files\Bitwig Studio\bin\libs.jar;C:\Program Files\Bitwig Studio\bin'
$taskClasses=Join-Path $taskDev ('build\chain-selector-check-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskClasses | Out-Null
$taskSources=@(Get-ChildItem -LiteralPath (Join-Path $taskDev 'extension\src') -Recurse -Filter '*.java' -File | ForEach-Object FullName)
$taskArgumentFile=Join-Path $taskClasses 'sources.args'
[IO.File]::WriteAllLines($taskArgumentFile,@($taskSources | ForEach-Object {'"'+$_.Replace('\','/')+'"'}),[Text.UTF8Encoding]::new($false))
& (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskCp -d $taskClasses ('@'+$taskArgumentFile)
if($LASTEXITCODE){throw 'Chain-Selector-Java-Kompilierung fehlgeschlagen'}
Push-Location $taskDev
try{
 [IO.File]::WriteAllText((Join-Path $taskDev 'docs/chain-selector-runtime.json'),([ordered]@{java=(Join-Path $taskJdk 'java.exe');classpath=($taskClasses+';'+$taskCp);mainClass='de.jextcy.bitwigmcp.ChainSelectorPipelineTest'} | ConvertTo-Json),[Text.UTF8Encoding]::new($false))
 & (Join-Path $taskJdk 'java.exe') -classpath ($taskClasses+';'+$taskCp) de.jextcy.bitwigmcp.ChainSelectorPipelineTest 'docs/chain-selector-fixtures.json'
 if($LASTEXITCODE){throw 'Chain-Selector-Java-Test fehlgeschlagen'}
}finally{Pop-Location}
