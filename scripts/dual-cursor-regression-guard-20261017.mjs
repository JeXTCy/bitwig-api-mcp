// Root test harness guard. Does not import or invoke any runtime transport.
import assert from 'node:assert/strict';
import {requireDualCursorBudgetFits} from './dual-cursor-setter-budget-20261016.mjs';
export function validateRegressionAuthorization(auth,plan,hash){
 assert.equal(auth.status,'EXPLICIT_HUMAN_DUAL_CURSOR_REGRESSION_13_AUTHORIZATION');assert.equal(auth.source,'direct_human_async_reply');assert.match(auth.questionItemId,/request_user_input_async/);assert.equal(auth.planSha256,hash);assert.equal(auth.project,plan.project);assert.equal(auth.buildId,plan.buildId);assert.equal(auth.projectRootId,plan.projectRootId);
 for(const k of ['maximumFunctionalWrites','maximumDisarmWrites','maximumTotalSetterRequests','maximumExplicitClipBindings','maximumNativeClipBindingsIncludingRename','maximumOwnHostReplacements','maximumOwnHostStarts','maximumProjectOpens'])assert.equal(auth[k],plan[k],k);
 assert.equal(plan.maximumTotalSetterRequests,13);assert.equal(plan.maximumFunctionalWrites,4);assert.equal(plan.maximumDisarmWrites,3);assert.equal(plan.maximumNativeClipBindingsIncludingRename,4);assert.equal(plan.maximumExplicitClipBindings,3);assert.equal(plan.maximumOwnHostStarts,1);assert.equal(plan.maximumOwnHostReplacements,1);assert.equal(plan.maximumProjectOpens,1);assert.equal(plan.maximumBitwigStarts,0);assert.equal(plan.maximumExtensionChanges,0);assert.equal(plan.new1MustRemainOpenAndUntouched,true);requireDualCursorBudgetFits(plan);
 for(const k of ['openFreshTestAuthorized','controlledOwnHostReplacementAuthorized','knownOwnSelectionArmObservationAuthorized','pinAndInternalCopyCursorSetRequestsAuthorized','new1MustRemainOpenAndUntouched'])assert.equal(auth[k],true,k);
 for(const k of ['bitwigRestartAuthorized','extensionChangeAuthorized','saveDeleteMovePlaybackRecordAuthorized','globalSettingsAuthorized','retryUndoRollbackCleanupAuthorized','oldUnsafeChainReuseAuthorized'])assert.equal(auth[k],false,k);
}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function bindRegressionIdentity(plan,samples){
 assert.equal(samples.length,2);const bindings=samples.map(h=>{assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.pendingCommands,0);assert.equal(h.nativeSafety.quarantined,false);assert.equal(h.state.projectName,plan.project);assert.equal(h.state.buildId,plan.buildId);assert.match(h.state.extensionInstanceId,UUID);assert.ok(Date.now()-h.state.observedAt>=0&&Date.now()-h.state.observedAt<=3000);return {project:plan.project,projectRootId:plan.projectRootId,buildId:plan.buildId,extensionInstanceId:h.state.extensionInstanceId,generation:h.bridgeLifecycle.generation,scopeGeneration:h.bridgeLifecycle.scopeGeneration};});assert.deepEqual(bindings[0],bindings[1]);assert.ok(Number.isSafeInteger(bindings[0].generation));assert.ok(Number.isSafeInteger(bindings[0].scopeGeneration));return bindings[0];
}
export function createNativeRegressionBudget(plan){
 const state={charged:0,setRequests:0,clipBindings:0,pinReservations:0,copyRequests:0,noteEditRequests:0,durationRequests:0,renameRequests:0,disarms:0,held:false,reservations:[]};
 function before(command){
  assert.equal(state.held,false,'NATIVE_BUDGET_HELD');let cost=0,pin=false;const {op,path}=command;
  if(op==='set'){
   assert.ok(['tracks.3.arm','launcherSource.track.isPinned','launcherTarget.track.isPinned','launcherSource.bank.scrollPosition','launcherTarget.bank.scrollPosition'].includes(path),'UNAUTHORIZED_RAW_SET_PATH');
   if(path==='tracks.3.arm'){assert.equal(command.value,false);assert.ok(state.disarms<3);}
   else if(path.endsWith('.isPinned'))assert.equal(command.value,true);
   else assert.equal(command.value,path.includes('launcherSource')?1:2);
   cost=1;
  }else if(op==='bindNoteCursor'){
   assert.equal(command.trackId,plan.ownTargetTrackId);assert.ok(state.clipBindings<4);
   if(command.cursor==='track'){assert.equal(command.sceneIndex,1);assert.equal(state.pinReservations,0);cost=2;pin=true;}
   else {assert.equal(command.cursor,'selection');assert.ok([1,2].includes(command.sceneIndex));}
  }else if(op==='mutateLauncherClip'){assert.equal(command.action,'copy');assert.equal(state.copyRequests,0);assert.equal(command.beforeSource.trackId,plan.ownTargetTrackId);assert.equal(command.beforeTarget.trackId,plan.ownTargetTrackId);assert.equal(command.beforeSource.sceneIndex,1);assert.equal(command.beforeTarget.sceneIndex,2);cost=1;}
  else if(op==='invoke'){assert.equal(path,'launcherSelection');assert.equal(command.method,'setName');assert.deepEqual(command.args,[plan.newName]);assert.equal(state.renameRequests,0);cost=1;}
  else if(op==='editNotes'){assert.equal(command.cursor,'selection');assert.equal(state.noteEditRequests,0);assert.equal(command.notes.length,1);assert.equal(command.notes[0].step,0);assert.equal(command.notes[0].pitch,60);assert.deepEqual(Object.keys(command.notes[0].changes).sort(),['duration','velocity']);cost=1;}
  else if(op==='moveNoteOnsets'){assert.equal(state.noteEditRequests,1);assert.equal(state.durationRequests,0);assert.equal(command.action,'durationTargets');assert.equal(command.cursor,'selection');assert.equal(command.notes.length,1);const n=command.notes[0];assert.equal(n.step,0);assert.equal(n.pitch,60);assert.equal(n.dx,0);assert.equal(n.dy,0);assert.equal(n.targetDuration,.5);assert.equal(command.requireGenerationGuards,true);cost=1;}
  else assert.ok(['read','inspect','notes','trackBankWindow','tracks','master','launcherWindow','launcherItems','targetTrack','launcherBindTrack','launcherSlotState'].includes(op),'UNREVIEWED_NATIVE_OPERATION '+op);
  assert.ok(state.charged+cost<=13,'RAW_BUDGET_EXHAUSTED_BEFORE_NATIVE_DISPATCH');
  const reservation={index:state.reservations.length,op,path,cost,pin,settled:false};state.charged+=cost;state.reservations.push(reservation);
  if(op==='set'){state.setRequests++;if(path==='tracks.3.arm')state.disarms++;}if(op==='bindNoteCursor'){state.clipBindings++;if(pin)state.pinReservations++;}if(op==='mutateLauncherClip')state.copyRequests++;if(op==='invoke')state.renameRequests++;if(op==='editNotes')state.noteEditRequests++;if(op==='moveNoteOnsets')state.durationRequests++;
  return reservation;
 }
 function after(reservation,result){
  assert.equal(state.held,false);assert.equal(reservation.settled,false);assert.equal(state.reservations[reservation.index],reservation);
  if(result?.success!==true||result.executed===null||result.executionUnknown===true){state.held=true;throw Error('NATIVE_RECEIPT_UNCONFIRMED_NO_BUDGET_REFUND');}
  if(reservation.pin){const e=result.nativeCallEvidence;assert.equal(e?.available,true);assert.equal(e.effectsTruncated,false);assert.equal(e.untrackedMutationPossible,false);assert.equal(e.entered,e.returned);assert.equal(e.effects.length,e.entered);const pins=e.effects.filter(v=>v.target==='clip.isPinned'&&/^SettableBooleanValue\.set\((true|false)\)$/.test(v.apiCall));assert.ok(pins.length===1||pins.length===2);assert.ok(pins.every(p=>p.returned));state.charged-=2-pins.length;reservation.actualPinEffects=pins.length;}
  reservation.settled=true;
 }
 return {state,before,after,hold(){state.held=true;}};
}
