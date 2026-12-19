$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskOutput=Join-Path $taskRoot 'builds/track-clip-context-coupling-probe-20261018'
if(Test-Path -LiteralPath $taskOutput){throw 'Probe already exists; preserve original execution evidence'}
New-Item -ItemType Directory -Path $taskOutput | Out-Null
$taskJavac=Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe'
$taskSources=@((Join-Path $taskDev 'extension/src/main/java/de/jextcy/bitwigmcp/Graph.java'),(Join-Path $taskDev 'extension/src/main/java/de/jextcy/bitwigmcp/NoteCursorScope.java'),(Join-Path $taskRoot 'drafts/independent-note-parent-20261018/TrackClipContextCouplingProbe.java'))
$taskLog=Join-Path $taskRoot 'docs/TRACK_CLIP_CONTEXT_COUPLING_PROBE_20261018.log'
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskOutput $taskSources *> $taskLog
if($LASTEXITCODE){throw 'Actual Graph dependency probe compilation failed'}
& $taskRuntime.java -classpath ($taskOutput+';'+$taskRuntime.classpath) de.jextcy.bitwigmcp.TrackClipContextCouplingProbe (Join-Path $taskRoot 'docs/TRACK_CLIP_CONTEXT_COUPLING_REPRODUCED_20261018.json') >> $taskLog
if($LASTEXITCODE){throw 'Actual Graph dependency probe failed'}
Get-Content -LiteralPath $taskLog | Select-Object -Last 1
