[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRepo=Split-Path $PSScriptRoot -Parent
$taskWork=Join-Path $taskRepo 'builds/note-reader-integration-workspace-20261019'
$taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10'
Push-Location $taskRepo
try {
  & node scripts/verify-note-reader-java-reuse-20261019.mjs
  if($LASTEXITCODE){throw 'Java-source reuse verification failed'}
  $taskFirst=Get-Content docs/NOTE_READER_RELEASE_FIRST_BUILD_COMPLETION_20261019.json -Raw | ConvertFrom-Json
  if($taskFirst.exitCode -ne 1 -or $taskFirst.nodeFail -ne 12){throw 'First build terminal proof missing'}
} finally {Pop-Location}
Push-Location $taskWork
try {
  & node scripts/build-info.mjs
  if($LASTEXITCODE){throw 'Build metadata failed'}
  $taskInfo=Get-Content build-info.json -Raw | ConvertFrom-Json
  $taskRuntime=Get-Content docs/note-reader-test-runtime.json -Raw | ConvertFrom-Json
  $taskPaths=$taskRuntime.classpath.Split(';')
  foreach($taskPath in $taskPaths[0..1]) {if(!([IO.Path]::GetFullPath($taskPath)).StartsWith([IO.Path]::GetFullPath((Join-Path $taskWork 'build'))+[IO.Path]::DirectorySeparatorChar)){throw 'Compiled test/production directory escaped own workspace'}}
  Copy-Item -LiteralPath build-info.json -Destination (Join-Path $taskPaths[1] 'build-info.json')
  $taskRun=Join-Path $taskWork ('docs/note-reader-final-fixtures-'+[guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $taskRun | Out-Null
  foreach($taskMain in @('ProjectSaveObservationTest','ProjectSaveDispatcherTest')) {
    $taskOutput=Join-Path $taskRun ($taskMain+'.json')
    & (Join-Path $taskJdk 'bin/java.exe') ('-Dbitwig.testBuild='+$taskInfo.buildId) -classpath $taskRuntime.classpath ('de.jextcy.bitwigmcp.'+$taskMain) $taskOutput
    if($LASTEXITCODE){throw ($taskMain+' failed against new build identity')}
  }
  & (Join-Path $taskJdk 'bin/java.exe') -classpath $taskRuntime.classpath de.jextcy.bitwigmcp.NoteReadFailureTest fixed (Join-Path $taskRun 'getter.json')
  if($LASTEXITCODE){throw 'Getter regression failed'}
  & (Join-Path $taskJdk 'bin/java.exe') -classpath $taskRuntime.classpath de.jextcy.bitwigmcp.NoteReadTerminalScopeTest fixed (Join-Path $taskRun 'terminal.json')
  if($LASTEXITCODE){throw 'Scope regression failed'}
  $taskRuntime.fixtureDirectory=$taskRun
  [IO.File]::WriteAllText((Join-Path $taskWork 'docs/note-reader-test-runtime.json'),($taskRuntime | ConvertTo-Json -Depth 20),[Text.UTF8Encoding]::new($false))
  $taskSave=Get-Content docs/project-save-test-runtime.json -Raw | ConvertFrom-Json
  $taskSave.buildId=$taskInfo.buildId
  $taskSave.fixtureDirectory=$taskRun
  [IO.File]::WriteAllText((Join-Path $taskWork 'docs/project-save-test-runtime.json'),($taskSave | ConvertTo-Json -Depth 20),[Text.UTF8Encoding]::new($false))
  & (Join-Path $taskJdk 'bin/jar.exe') --create --file dist/Bitwig-API-MCP.bwextension -C $taskPaths[1] .
  if($LASTEXITCODE){throw 'Metadata repackaging failed'}
  & npm.cmd run check
  if($LASTEXITCODE){throw 'Syntax check failed'}
  & npm.cmd test
  if($LASTEXITCODE){throw 'Complete repaired Node suite failed'}
  & node scripts/verify-source.mjs
  if($LASTEXITCODE){throw 'Final source identity failed'}
  Get-FileHash -LiteralPath dist/Bitwig-API-MCP.bwextension -Algorithm SHA256
} finally {Pop-Location}
