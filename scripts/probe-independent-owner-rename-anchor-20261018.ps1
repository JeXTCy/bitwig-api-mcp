$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskOutput=Join-Path $taskRoot 'builds/independent-owner-rename-anchor-probe-20261018'
if(Test-Path -LiteralPath $taskOutput){throw 'Probe already exists; inspect its evidence instead of rerunning'}
New-Item -ItemType Directory -Path $taskOutput | Out-Null
$taskJavac=Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe'
$taskClasspath=(Join-Path $taskRoot 'builds/independent-note-owner-overlay-20261018')+';'+$taskRuntime.classpath
$taskLog=Join-Path $taskRoot 'docs/INDEPENDENT_OWNER_RENAME_ANCHOR_PROBE_20261018.log'
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskClasspath -d $taskOutput (Join-Path $taskRoot 'drafts/independent-note-parent-20261018/IndependentOwnerRenameAnchorProbe.java') *> $taskLog
if($LASTEXITCODE){throw 'Rename anchor probe compilation failed'}
& $taskRuntime.java -classpath ($taskOutput+';'+$taskClasspath) de.jextcy.bitwigmcp.IndependentOwnerRenameAnchorProbe (Join-Path $taskRoot 'docs/INDEPENDENT_OWNER_RENAME_ANCHOR_REPRODUCED_20261018.json') >> $taskLog
if($LASTEXITCODE){throw 'Rename anchor coupling not reproduced'}
Get-Content -LiteralPath $taskLog | Select-Object -Last 1
