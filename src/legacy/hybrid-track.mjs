import {DomainError} from './core.mjs';
// Only enable data kinds on a newly created, independently identified track.
// Disabling a kind may discard content and is deliberately outside this helper.
export async function enableHybridTrack(s,created,project,bankItemCount,projectScope){
 const readKinds=async()=>{
  const target=await s.track({id:created.id});
  if(target.isMaster||target.name!==created.name)throw new DomainError('STALE_TARGET','Neuer Track wurde vor der Hybrid-Prüfung geändert.');
  if((await s.read('application.projectName')).value!==project)throw new DomainError('STALE_TARGET','Projekt während Hybrid-Erzeugung gewechselt.');
  const audio=await s.read(target.handle+'.canHoldAudioData'),notes=await s.read(target.handle+'.canHoldNoteData');
  if(typeof audio.value!=='boolean'||typeof notes.value!=='boolean')throw new DomainError('OBSERVATION_NOT_READY','Track-Datentypen noch nicht beobachtet.');
  if((await s.read(target.handle+'.channelId')).value!==created.id)throw new DomainError('STALE_TARGET','Track-Fenster während Hybrid-Prüfung geändert.');
  return {target,audio,notes};
 };
 for(const [property,kind] of [['canHoldAudioData','audio'],['canHoldNoteData','notes']]){
  const state=await readKinds();
  if(state[kind].value===true)continue;
  const path=state.target.handle+'.'+property;
  const result=await s.call({op:'set',path,value:true,expectedCurrent:false,context:state[kind].context,preconditions:[
   {path:'application.projectName',value:project},{path:'tracks.itemCount',value:bankItemCount},
   ...(projectScope?[{path:'project.getRootTrackGroup.channelId',value:projectScope.projectRootId,observedRevision:projectScope.rootRevision}]:[]),
   {path:state.target.handle+'.channelId',value:created.id},{path:state.target.handle+'.exists',value:true},
   {path:state.target.handle+'.name',value:created.name},{path,value:false}
  ]});
  if(result.success!==true||result.verified!==true)throw new DomainError(result.error?.code||'READBACK_FAILED','Hybrid-Datentyp wurde nicht bestätigt.',{result});
 }
 const actual=await readKinds();
 if(actual.audio.value!==true||actual.notes.value!==true)throw new DomainError('READBACK_MISMATCH','Hybrid-Track bestätigt nicht beide Datentypen.');
 return {...actual.target,canHoldAudioData:true,canHoldNoteData:true};
}
