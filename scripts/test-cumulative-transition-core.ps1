[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'cumulative-transition-core.ps1')
$coreChecks=0
function Check($Condition,[string]$Reason){$script:coreChecks++;if(!$Condition){throw $Reason}}
function Fixture([string]$FailAt=''){
 $events=[Collections.Generic.List[string]]::new();$context=@{events=$events;fail=$FailAt;states=[Collections.Generic.List[object]]::new()}
 $ops=@{}
 $ops.Guard={param($phase)$context.events.Add($phase);if($context.fail -eq $phase){throw 'FIXTURE_GUARD_REJECTION'}}.GetNewClosure()
 foreach($name in @('Copy','VerifyCopy','Stop','VerifyStop','Select','VerifySelect','Start','VerifyStart')){
  $operationName=$name;$ops[$name]={ $context.events.Add($operationName);if($context.fail -eq $operationName){throw 'FIXTURE_SIDE_EFFECT_OR_POSTCONDITION_UNKNOWN'} }.GetNewClosure()
 }
 $ops.Save={param($state)$context.states.Add(($state|ConvertTo-Json -Depth 5|ConvertFrom-Json))}.GetNewClosure()
 $state=[ordered]@{status='PREPARED';phase='PREPARED';copyAttempted=$false;copyReturned=$false;installedHashVerified=$false;stopAttempted=$false;stopReturned=$false;ownProcessExitVerified=$false;selectionAttempted=$false;selectionReturned=$false;manifestHashVerified=$false;startAttempted=$false;startReturned=$false;newHttpVerified=$false;nativeVerified=$false;fullGoalComplete=$false}
 return @{operations=$ops;state=$state;context=$context}
}
$sequence=@('before-copy','Copy','VerifyCopy','before-stop','Stop','VerifyStop','before-select','Select','VerifySelect','before-start','Start','VerifyStart')
$f=Fixture;$r=Invoke-CumulativeTransition -Operations $f.operations -State $f.state
Check (($f.context.events -join ',') -eq ($sequence -join ',')) 'Tatsächliche Phasenreihenfolge'
Check ($r.newHttpVerified -and $r.manifestHashVerified -and $r.ownProcessExitVerified -and $r.installedHashVerified) 'Vollständige Modellpostconditions'
Check (!$r.nativeVerified -and !$r.fullGoalComplete) 'Kein Native-/Gesamtbeweis aus Modell'
foreach($phase in $sequence){
 $f=Fixture $phase;$rejected=$false
 try{Invoke-CumulativeTransition -Operations $f.operations -State $f.state|Out-Null}catch{$rejected=$true}
 Check $rejected ('Fehler nicht abgebrochen: '+$phase)
 $index=[Array]::IndexOf($sequence,$phase);Check (($f.context.events -join ',') -eq (($sequence[0..$index]) -join ',')) ('Weiterer Schritt/Reclaim/Retry nach Fehler: '+$phase)
 Check ($f.state.status -eq 'TRANSITION_STOPPED_AT_PARTIAL_OR_UNCERTAIN_STATE') 'Teilzustand gespeichert'
 Check (!$f.state.newHttpVerified) 'Kein verifizierter Neustart nach Fehler'
 Check (!$f.state.nativeVerified) 'Kein Native-Success aus Teilzustand'
}
$f=Fixture 'VerifyCopy';try{Invoke-CumulativeTransition -Operations $f.operations -State $f.state|Out-Null}catch{}
Check ($f.state.copyAttempted -and $f.state.copyReturned -and !$f.state.installedHashVerified -and !$f.state.stopAttempted) 'Copy-Rückkehr ist kein Hash-/Stopbeweis'
$f=Fixture 'VerifyStop';try{Invoke-CumulativeTransition -Operations $f.operations -State $f.state|Out-Null}catch{}
Check ($f.state.stopAttempted -and $f.state.stopReturned -and !$f.state.ownProcessExitVerified -and !$f.state.selectionAttempted) 'Stop-Rückkehr ist kein Exitbeweis'
$f=Fixture 'VerifyStart';try{Invoke-CumulativeTransition -Operations $f.operations -State $f.state|Out-Null}catch{}
Check ($f.state.startAttempted -and $f.state.startReturned -and !$f.state.newHttpVerified) 'Start-Rückkehr ist kein HTTPbeweis'
[ordered]@{status='CUMULATIVE_TRANSITION_REAL_CONTROL_FLOW_FIXTURES_PASS';checks=$coreChecks;failurePositions=12;sideEffectsMocked=$true;actualProcessesStopped=0;actualFilesCopied=0;nativeBitwigVerified=$false}|ConvertTo-Json -Compress
