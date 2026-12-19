param([string]$LogName='clip-semantic-java-targeted-20261012.log')
$ErrorActionPreference='Stop'
$taskDev=Join-Path (Split-Path $PSScriptRoot -Parent) 'release-candidates\note-preflight-evidence-20261010'
$taskRuntime=Get-Content (Join-Path $taskDev 'docs\clip-slot-paging-runtime.json') -Raw | ConvertFrom-Json
$taskCp=$taskRuntime.classpath.Split(';')[1]+';C:\Program Files\Bitwig Studio\bin\bitwig.jar;C:\Program Files\Bitwig Studio\bin\libs.jar;C:\Program Files\Bitwig Studio\bin'
$taskTests=Join-Path $taskDev ('build\test-clip-semantic-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskTests | Out-Null
$taskSources=@(Get-ChildItem -LiteralPath (Join-Path $taskDev 'extension\src\test') -Recurse -File -Filter '*.java' | ForEach-Object FullName)
$taskLog=Join-Path (Join-Path $taskDev 'logs') $LogName
& 'C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin\javac.exe' -proc:none --release 21 -encoding UTF-8 -classpath $taskCp -d $taskTests $taskSources > $taskLog 2>&1
if($LASTEXITCODE){Get-Content $taskLog -Tail 15;throw 'Java-Testkompilierung fehlgeschlagen'}
& 'C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin\java.exe' -cp ($taskTests+';'+$taskCp) de.jextcy.bitwigmcp.ClipSemanticPagingTest (Join-Path $taskDev 'docs\clip-semantic-paging-runtime.json') >> $taskLog 2>&1
if($LASTEXITCODE){Get-Content $taskLog -Tail 15;throw 'ClipSemanticPagingTest fehlgeschlagen'}
Get-Content $taskLog -Tail 3
