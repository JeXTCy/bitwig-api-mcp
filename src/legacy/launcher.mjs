import {DomainError,failure} from './core.mjs';
import {equivalentContent} from './tracks.mjs';
const ok=r=>{if(!r?.success)throw new DomainError(r?.error?.code||'READBACK_FAILED',r?.error?.message||'Launcher-Zustand nicht bestätigt.',{result:r});return r;};
const inactive=n=>!['isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued'].some(k=>n[k]===true);
const metadata=n=>({name:n.name,color:n.color,hasContent:n.hasContent});
const contents=n=>{const {isSelected,...rest}=n;return rest;};
export function launcherDifference(source,target,beforeSource,beforeTarget,sourceIndex,targetIndex,action,sameTrack){
 if(source.totalItems!==beforeSource.totalItems||target.totalItems!==beforeTarget.totalItems||!source.complete||!target.complete)return false;
 const src=source.items.find(n=>n.sceneIndex===sourceIndex),dst=target.items.find(n=>n.sceneIndex===targetIndex),old=beforeSource.items.find(n=>n.sceneIndex===sourceIndex);
 if(!src||!dst||!old||!inactive(src)||!inactive(dst)||!equivalentContent(metadata(dst),metadata(old)))return false;
 if(action==='copy'&&!equivalentContent(contents(src),contents(old))||action==='move'&&src.hasContent!==false)return false;
 const exempt=n=>n.sceneIndex===sourceIndex||(sameTrack&&n.sceneIndex===targetIndex);
 if(!equivalentContent(source.items.filter(n=>!exempt(n)).map(contents),beforeSource.items.filter(n=>!exempt(n)).map(contents)))return false;
 const targetExempt=n=>n.sceneIndex===targetIndex||(sameTrack&&n.sceneIndex===sourceIndex);
 return equivalentContent(target.items.filter(n=>!targetExempt(n)).map(contents),beforeTarget.items.filter(n=>!targetExempt(n)).map(contents));
}
export async function mutateLauncher(s,a,inventory){
 let submitted=false,executed=false,receipt,sourceTrack,targetTrack,beforeSource,beforeTarget;
 try{
  sourceTrack=await s.track(a.track);targetTrack=await s.track(a.destination.track);
  if(sourceTrack.isMaster||targetTrack.isMaster)throw new DomainError('CLIP_NOT_AVAILABLE','Master hat keine adressierbare Launcher-Clip-Fixture.');
  const same=sourceTrack.id===targetTrack.id;if(same&&a.sceneIndex===a.destination.sceneIndex)throw new DomainError('SAME_CLIP_TARGET','Quelle und Ziel sind derselbe Slot.');
  const project=(await s.read('application.projectName')).value;
  beforeSource=await inventory({id:sourceTrack.id});beforeTarget=same?beforeSource:await inventory({id:targetTrack.id});
  if(!beforeSource.complete||!beforeTarget.complete)throw new DomainError('SNAPSHOT_INCOMPLETE','Vollständige Quell-/Zielslot-Inventur erforderlich.');
  const source=beforeSource.items.find(n=>n.sceneIndex===a.sceneIndex),target=beforeTarget.items.find(n=>n.sceneIndex===a.destination.sceneIndex);
  if(!source?.hasContent||!target)throw new DomainError('CLIP_NOT_FOUND','Quelle leer oder Zielszene fehlt.');
  if(source.name!==a.expectedName)throw new DomainError('STALE_TARGET','Quellname entspricht nicht dem gelesenen Auftrag.');
  if(target.hasContent)throw new DomainError('CLIP_OVERWRITE_FORBIDDEN','Ziel enthält bereits einen Clip.');
  if(!inactive(source)||!inactive(target))throw new DomainError('CLIP_ACTIVE','Laufende oder vorgemerkte Clips zunächst ausdrücklich stoppen.');
  const states=[];
  for(const [scope,track,index,entry,count]of [['launcherSource',sourceTrack,a.sceneIndex,source,beforeSource.totalItems],['launcherTarget',targetTrack,a.destination.sceneIndex,target,beforeTarget.totalItems]]){
   await s.focusTrack({id:track.id});ok(await s.call({op:'launcherBindTrack',scope,trackId:track.id}));
   // Explicit cursor pinning prevents later destination focus from rebinding
   // the source. These internal cursors retain their pins for future requests.
   ok(await s.set(`${scope}.track.isPinned`,true));await s.page(`${scope}.bank.scrollPosition`,index);
   const state=ok(await s.call({op:'launcherSlotState',scope})).data;
   if(state.trackPinned!==true||state.project!==project||state.trackId!==track.id||state.sceneIndex!==index||state.offset!==index||state.slotCount!==count||state.exists!==true||!equivalentContent(metadata(state),metadata(entry))||!inactive(state))throw new DomainError('STALE_TARGET','Separate Launcher-Bindung entspricht nicht der unabhängigen Inventur oder ist nicht gepinnt.');states.push(state);
  }
  submitted=true;executed=null;receipt=await s.call({op:'mutateLauncherClip',action:a.action,beforeSource:states[0],beforeTarget:states[1],confirm:a.confirm,dryRun:a.dryRun});executed=receipt.executed;
  if(a.dryRun||!receipt.verified)return {...receipt,source:{trackId:sourceTrack.id,sceneIndex:a.sceneIndex},destination:{trackId:targetTrack.id,sceneIndex:a.destination.sceneIndex},beforeSource:states[0],beforeTarget:states[1]};
  if((await s.read('application.projectName')).value!==project)throw new DomainError('STALE_TARGET','Projekt nach Slot-Mutation gewechselt.');
  const afterSource=await inventory({id:sourceTrack.id}),afterTarget=same?afterSource:await inventory({id:targetTrack.id});
  if((await s.read('application.projectName')).value!==project||!launcherDifference(afterSource,afterTarget,beforeSource,beforeTarget,a.sceneIndex,a.destination.sceneIndex,a.action,same))throw new DomainError('READBACK_MISMATCH','Unabhängige Slot-Inventur bestätigt Mutation oder Erhalt weiterer Slots nicht.');
  return {...receipt,success:true,verified:true,state:'TARGET_STATE_VERIFIED',verifiedScope:'slot_metadata_and_independent_inventory_difference',contentVerified:false,source:{trackId:sourceTrack.id,sceneIndex:a.sceneIndex},destination:{trackId:targetTrack.id,sceneIndex:a.destination.sceneIndex},actualSource:afterSource.items.find(n=>n.sceneIndex===a.sceneIndex),actualTarget:afterTarget.items.find(n=>n.sceneIndex===a.destination.sceneIndex),otherSlotsPreserved:true,note:'Bestätigt sind Slot-Identität, Inhaltsexistenz, Name/Farbe und struktureller Effekt; interne Audio-/Noten-/Automation-Daten nicht vollständig verglichen.'};
 }catch(error){const out=failure(error);out.executed=submitted?(executed===true?true:executed===false?false:null):false;if(out.executed===null){out.executionUnknown=true;out.state='EXECUTION_UNKNOWN';}if(receipt)out.nativeResult=receipt;return out;}
}
