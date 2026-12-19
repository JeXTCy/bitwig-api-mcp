function Invoke-CumulativeTransition {
 param([System.Collections.IDictionary]$Operations,[System.Collections.IDictionary]$State)
 foreach($name in @('Guard','Copy','VerifyCopy','Stop','VerifyStop','Select','VerifySelect','Start','VerifyStart','Save')){if($Operations[$name] -isnot [scriptblock]){throw 'TRANSITION_OPERATION_MISSING'}}
 try{
  & $Operations.Guard 'before-copy';$State.phase='COPY_REQUESTED';$State.copyAttempted=$true;& $Operations.Save $State
  & $Operations.Copy;$State.copyReturned=$true
  & $Operations.VerifyCopy;$State.installedHashVerified=$true;$State.phase='ARCHIVE_INSTALLED_HASH_VERIFIED';& $Operations.Save $State
  & $Operations.Guard 'before-stop';$State.phase='OWN_STOP_REQUESTED';$State.stopAttempted=$true;& $Operations.Save $State
  & $Operations.Stop;$State.stopReturned=$true
  & $Operations.VerifyStop;$State.ownProcessExitVerified=$true;$State.phase='OWN_HTTP_EXIT_VERIFIED';& $Operations.Save $State
  & $Operations.Guard 'before-select';$State.selectionAttempted=$true;$State.phase='MANIFEST_SELECTION_REQUESTED';& $Operations.Save $State
  & $Operations.Select;$State.selectionReturned=$true
  & $Operations.VerifySelect;$State.manifestHashVerified=$true;$State.phase='MANIFEST_SELECTED_HASH_VERIFIED';& $Operations.Save $State
  & $Operations.Guard 'before-start';$State.startAttempted=$true;$State.phase='OWN_START_REQUESTED';& $Operations.Save $State
  & $Operations.Start;$State.startReturned=$true
  & $Operations.VerifyStart;$State.newHttpVerified=$true;$State.phase='INSTALLED_SELECTED_OWN_HTTP_VERIFIED';$State.status='LOCAL_DEPLOYMENT_VERIFIED_NATIVE_NOT_LOADED';& $Operations.Save $State
 }catch{
  $State.status='TRANSITION_STOPPED_AT_PARTIAL_OR_UNCERTAIN_STATE';$State.failurePhase=$State.phase;$State.errorType=$_.Exception.GetType().FullName
  & $Operations.Save $State
  throw
 }
 return $State
}
