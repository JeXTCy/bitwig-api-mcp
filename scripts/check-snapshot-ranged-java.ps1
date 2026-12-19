$ErrorActionPreference='Stop'
$taskDir=Join-Path (Split-Path $PSScriptRoot -Parent) 'release-candidates\snapshot-ranged-20261010'
$taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin'
$taskClasses=Join-Path $taskDir ('build\snapshot-check-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskClasses | Out-Null
$taskCp='C:\Program Files\Bitwig Studio\bin\bitwig.jar;C:\Program Files\Bitwig Studio\bin\libs.jar;C:\Program Files\Bitwig Studio\bin'
$taskSources=@(Get-ChildItem -LiteralPath (Join-Path $taskDir 'extension\src') -Recurse -Filter '*.java' -File|ForEach-Object FullName)
& (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskCp -d $taskClasses $taskSources
if($LASTEXITCODE){throw 'Compile failed'}
& (Join-Path $taskJdk 'java.exe') -classpath ($taskClasses+';'+$taskCp) de.jextcy.bitwigmcp.SessionSnapshotRangedTest (Join-Path $taskDir 'docs\session-snapshot-ranged-fixtures.json')
if($LASTEXITCODE){throw 'SessionSnapshotRangedTest failed'}
