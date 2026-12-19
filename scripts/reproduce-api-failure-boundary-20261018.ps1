$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010/docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskOverlay=Join-Path $taskRoot 'builds/api-failure-boundary-baseline-20261018'
if(Test-Path -LiteralPath $taskOverlay){throw 'Baseline probe already compiled; preserve existing evidence'}
New-Item -ItemType Directory -Path $taskOverlay | Out-Null
& (Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskOverlay (Join-Path $taskRoot 'drafts/api-failure-boundary-20261018/ApiFailureBoundaryProbe.java')
if($LASTEXITCODE){throw 'Baseline reproduction compilation failed'}
& $taskRuntime.java -classpath ($taskOverlay+';'+$taskRuntime.classpath) de.jextcy.bitwigmcp.ApiFailureBoundaryProbe (Join-Path $taskRoot 'docs/API_FAILURE_BOUNDARY_BASELINE_20261018.json')
if($LASTEXITCODE){throw 'Baseline reproduction failed'}
