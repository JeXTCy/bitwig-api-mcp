param([switch]$Regression,[switch]$AnchorFix)
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskDev=Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010'
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/launcher-inventory-paging-runtime.json') -Raw | ConvertFrom-Json
$taskOverlay=Join-Path $taskRoot $(if($AnchorFix){'builds/independent-note-owner-anchor-overlay-20261018'}else{'builds/independent-note-owner-overlay-20261018'})
New-Item -ItemType Directory -Path $taskOverlay -Force | Out-Null
$taskJavac=Join-Path (Split-Path -Parent $taskRuntime.java) 'javac.exe'
$taskNames=@('Graph','Extension','NoteOwnerScope','NoteBinding','NoteBindingNavigation','NoteCursorScope')
$taskSources=@($taskNames | ForEach-Object {Join-Path $taskDev ('extension/src/main/java/de/jextcy/bitwigmcp/'+$_+'.java')})+@(Join-Path $taskDev 'extension/src/test/java/de/jextcy/bitwigmcp/IndependentNoteOwnerTest.java')
if($AnchorFix){$taskSources+=Join-Path $taskDev 'extension/src/test/java/de/jextcy/bitwigmcp/IndependentOwnerRenameAnchorTest.java'}
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskOverlay $taskSources
if($LASTEXITCODE){throw 'Independent owner targeted compilation failed'}
& $taskRuntime.java -classpath ($taskOverlay+';'+$taskRuntime.classpath) de.jextcy.bitwigmcp.IndependentNoteOwnerTest (Join-Path $taskRoot 'docs/INDEPENDENT_NOTE_OWNER_DISPATCHER_FIXTURES_20261018.json')
if($LASTEXITCODE){throw 'Independent owner dispatcher regression failed'}
if($AnchorFix){
 & $taskRuntime.java -classpath ($taskOverlay+';'+$taskRuntime.classpath) de.jextcy.bitwigmcp.IndependentOwnerRenameAnchorTest (Join-Path $taskRoot 'docs/INDEPENDENT_OWNER_RENAME_ANCHOR_FIXTURES_20261018.json')
 if($LASTEXITCODE){throw 'Independent owner rename anchor regression failed'}
}
Copy-Item -LiteralPath (Join-Path $taskRoot 'docs/INDEPENDENT_NOTE_OWNER_DISPATCHER_FIXTURES_20261018.json') -Destination (Join-Path $taskDev 'docs/independent-note-owner-fixtures.json')
if($Regression){
 foreach($taskMain in @('GraphTest','NoteGridScopesTest','NoteBindingTransitionTest','ClipSemanticPagingTest')){
  & $taskRuntime.java -classpath ($taskOverlay+';'+$taskRuntime.classpath) ('de.jextcy.bitwigmcp.'+$taskMain) (Join-Path $taskRoot ('docs/INDEPENDENT_NOTE_OWNER_'+$taskMain+'_REGRESSION_20261018.json'))
  if($LASTEXITCODE){throw ('Independent owner existing regression failed: '+$taskMain)}
 }
}
