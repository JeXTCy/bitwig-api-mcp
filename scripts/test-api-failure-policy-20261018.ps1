param([switch]$Regression)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskOverlay=Join-Path $taskRoot 'builds/api-failure-policy-overlay-20261018'
$taskSources=@('ApiFailurePolicy','Extension','CommandEvidence' | ForEach-Object {Join-Path $taskDev ('extension/src/main/java/de/jextcy/bitwigmcp/'+$_+'.java')})
$taskSources+=Join-Path $taskDev 'extension/src/test/java/de/jextcy/bitwigmcp/ApiFailurePolicyTest.java'
& (Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskOverlay $taskSources
if($LASTEXITCODE){throw 'Targeted policy compilation failed'}
$taskCp=$taskOverlay+';'+$taskRuntime.classpath
& $taskRuntime.java -classpath $taskCp de.jextcy.bitwigmcp.ApiFailurePolicyTest (Join-Path $taskRoot 'docs/API_FAILURE_POLICY_DISPATCHER_FIXTURES_20261018.json')
if($LASTEXITCODE){throw 'Policy dispatcher regression failed'}
Copy-Item -LiteralPath (Join-Path $taskRoot 'docs/API_FAILURE_POLICY_DISPATCHER_FIXTURES_20261018.json') -Destination (Join-Path $taskDev 'docs/api-failure-policy-fixtures.json')
if($Regression){
 foreach($taskMain in @('CommandEvidenceTest','LaterReadbackTest','MethodArgumentsTest','SetValuePreflightTest','GraphTest','NotePreflightEvidenceTest','IndependentNoteOwnerTest','IndependentOwnerRenameAnchorTest')){
  & $taskRuntime.java -classpath $taskCp ('de.jextcy.bitwigmcp.'+$taskMain) (Join-Path $taskRoot ('docs/API_FAILURE_POLICY_'+$taskMain+'_REGRESSION_20261018.json'))
  if($LASTEXITCODE){throw ('Existing policy regression failed: '+$taskMain)}
 }
}
