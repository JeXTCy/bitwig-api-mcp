$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskOutput=Join-Path $taskRoot 'builds/independent-note-parent-api-probe-20261018'
if(Test-Path -LiteralPath $taskOutput){throw 'Probe output already exists; retain it instead of overwriting'}
New-Item -ItemType Directory -Path $taskOutput | Out-Null
$taskSource=Join-Path $taskRoot 'drafts/independent-note-parent-20261018/IndependentNoteParentApiProbe.java'
$taskJavac=Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe'
$taskJavap=Join-Path (Split-Path -Parent $taskRuntime.java) 'javap.exe'
$taskLog=Join-Path $taskRoot 'docs/INDEPENDENT_NOTE_PARENT_API_COMPILE_20261018.log'
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskOutput $taskSource *> $taskLog
if($LASTEXITCODE){throw 'Independent parent API probe did not compile'}
$taskBytes=& $taskJavap -classpath $taskOutput -c -p de.jextcy.bitwigmcp.design.IndependentNoteParentApiProbe
if($LASTEXITCODE){throw 'Independent parent bytecode inspection failed'}
$taskBytes | Add-Content -LiteralPath $taskLog
$taskText=$taskBytes -join "`n"
if(!$taskText.Contains('ControllerHost.createCursorTrack:') -or !$taskText.Contains('CursorTrack.createLauncherCursorClip:')){throw 'Compiled calls missing'}
$taskClass=Join-Path $taskOutput 'de/jextcy/bitwigmcp/design/IndependentNoteParentApiProbe.class'
$taskDocs=Join-Path 'C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api' ''
$taskProof=[ordered]@{
 timestamp=[DateTime]::UtcNow.ToString('o');status='COMPILE_ONLY_API_SHAPE_VERIFIED_NO_NATIVE_EXECUTION';apiVersion=25;javaRelease=21
 source=$taskSource;sourceSha256=(Get-FileHash -LiteralPath $taskSource -Algorithm SHA256).Hash.ToLowerInvariant()
 compiledClass=$taskClass;compiledSha256=(Get-FileHash -LiteralPath $taskClass -Algorithm SHA256).Hash.ToLowerInvariant()
 localJavadocs=@('ControllerHost.html','CursorTrack.html','CursorClip.html') | ForEach-Object { $taskFile=Join-Path $taskDocs $_; @{path=$taskFile;sha256=(Get-FileHash -LiteralPath $taskFile -Algorithm SHA256).Hash.ToLowerInvariant()} }
 actualCompiledApiCalls=@('ControllerHost.createCursorTrack(String,String,int,int,boolean)','CursorTrack.createLauncherCursorClip(String,String,int,int)')
 nativeExecution=$false;runtimeCursorIndependenceVerified=$false;productSourcesChanged=$false;packaged=$false;installed=$false
 ownFactoryInvocations=0;bitwigActions=0;secondBrainSynced=$false
}
$taskProof | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $taskRoot 'docs/INDEPENDENT_NOTE_PARENT_API_COMPILE_VERIFIED_20261018.json') -Encoding utf8
Write-Output 'COMPILE_ONLY_API_SHAPE_VERIFIED; native execution=0; product unchanged'
