import{DomainError,failure}from'./core.mjs';import{equivalentContent as same}from'./tracks.mjs';
import{projectIdentity,checkProject}from'./project-identity.mjs';
const ok=r=>{if(!r?.success)throw new DomainError(r?.error?.code||'READBACK_FAILED','Scene-Inventur oder Teilphase nicht bestätigt.',{result:r});return r;};
const metadata=r=>({name:r.name,color:r.color,clipCount:r.clipCount}),activity=['isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued'];
const slot=r=>({name:r.hasContent?r.name:null,color:r.hasContent?r.color:null,hasContent:r.hasContent,...Object.fromEntries(activity.map(k=>[k,r[k]]))});
const empty=()=>({name:null,color:null,hasContent:false,...Object.fromEntries(activity.map(k=>[k,false]))});
export function scenePermutation(count,source,action){const order=Array.from({length:count},(_,i)=>i);if(action==='move')order.splice(source,1);order.push(source);return order;}
async function capture(s,list,listClips,project){
 await checkProject(s,project);
 const count=(await s.read('scenes.itemCount')).value,scenes=ok(await list(s,{offset:0,limit:count})),tracks=await s.listTracks(),clips={};
 if(!scenes.complete||scenes.totalItems!==count||scenes.items.length!==count)throw new DomainError('SNAPSHOT_INCOMPLETE','Vollständige Scene-Inventur erforderlich.');
 for(const t of tracks.tracks){const r=ok(await listClips(s,{id:t.id}));if(!r.complete||r.totalItems!==count||r.items.length!==count)throw new DomainError('SNAPSHOT_INCOMPLETE','Unvollständige Track-/Launcher-Matrix.');clips[t.id]=r.items;}
 await checkProject(s,project);if((await s.read('scenes.itemCount')).value!==count)throw new DomainError('SNAPSHOT_INCOMPLETE','Scene-Anzahl während Inventur geändert.');
 for(let i=0;i<count;i++)if(Object.values(clips).filter(rows=>rows[i].hasContent===true).length!==scenes.items[i].clipCount)throw new DomainError('SNAPSHOT_INCOMPLETE','Scene-Clip-Anzahl passt nicht zur Track-/Slot-Matrix.');return{scenes,tracks,clips};
}
function sameOwners(a,b){return same(a.tracks.tracks.map(t=>t.id),b.tracks.tracks.map(t=>t.id))&&a.tracks.master.id===b.tracks.master.id;}
export function sceneDifference(before,after,source,action,intermediate=false){
 const order=scenePermutation(before.scenes.totalItems,source,intermediate?'copy':action),scenes=order.map(i=>metadata(before.scenes.items[i]));if(intermediate&&action==='move')scenes[source]={...scenes[source],clipCount:0};
 if(!after.scenes.complete||after.scenes.totalItems!==order.length||!sameOwners(before,after)||!same(after.scenes.items.map(metadata),scenes))return false;
 return Object.keys(before.clips).every(id=>{const expected=order.map(i=>slot(before.clips[id][i]));if(intermediate&&action==='move')expected[source]=empty();return same(after.clips[id]?.map(slot),expected);});
}
async function bind(s,key,index,scene,count,project){await checkProject(s,project);await s.page(key+'.bank.scrollPosition',index);const r=ok(await s.call({op:'sceneScopeState',scope:key})).data;if(r.project!==project.project||r.projectRootId!==project.projectRootId||r.sceneCount!==count||r.offset!==index||r.sceneIndex!==index||r.exists!==true||!same(metadata(r),metadata(scene)))throw new DomainError('STALE_TARGET','Separate Scene-Bank passt nicht zur vollständigen Inventur.');return r;}
export async function mutateSceneStructure(s,a,list,listClips,sceneMutation,{timeoutMs=5000,now=Date.now,wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const effects=[];let submitted=false,uncertain=false,createdScene;
 const send=async(phase,fn)=>{submitted=true;uncertain=true;const result=await fn();uncertain=result.executed===null||result.executionUnknown===true;effects.push({phase,result});return result;};
 const resultFields=()=>({effects,createdScene,executed:effects.some(e=>e.result.executed===true)?true:uncertain?null:false,executionUnknown:uncertain,contentVerified:false,noAutomaticRetry:true});
 try{
  if(!['copy','move'].includes(a.action))throw new DomainError('INVALID_VALUE','Nur Duplizieren oder Verschieben ans Projektende.');
  const project=await projectIdentity(s);if((await s.read('transport.isPlaying')).value!==false)throw new DomainError('TRANSPORT_ACTIVE','Gestoppter Transport erforderlich.');
  const before=await capture(s,list,listClips,project),source=before.scenes.items[a.sceneIndex];if(before.scenes.totalItems!==a.expectedCount||source?.name!==a.expectedName)throw new DomainError('STALE_TARGET','Quelle oder Scene-Anzahl geändert.');
  if(a.action==='move'&&a.sceneIndex===before.scenes.totalItems-1)throw new DomainError('SAME_SCENE_POSITION','Quelle ist bereits die letzte Scene.');
  if(Object.values(before.clips).some(rows=>rows.some(r=>activity.some(k=>r[k]!==false))))throw new DomainError('CLIP_ACTIVE','Alle Launcher-Slots müssen eindeutig inaktiv sein.');
  const sourceState=await bind(s,'sceneSource',a.sceneIndex,source,before.scenes.totalItems,project);
  if(a.dryRun)return await s.call({op:'validateSceneAppend',beforeSource:sourceState,confirm:a.confirm,action:a.action});
  await checkProject(s,project);
  const creation=await send('append_empty_scene',()=>sceneMutation(s,{action:'create',projectIdentity:project,expectedCount:before.scenes.totalItems,confirm:a.confirm,dryRun:false},list));ok(creation);createdScene=creation.scene;
  const staged=await capture(s,list,listClips,project),count=staged.scenes.totalItems,last=count-1;
  if(count!==before.scenes.totalItems+1||!sameOwners(before,staged)||!same(staged.scenes.items.slice(0,-1).map(metadata),before.scenes.items.map(metadata))||staged.scenes.items[last].clipCount!==0||Object.keys(before.clips).some(id=>!same(staged.clips[id].slice(0,-1).map(slot),before.clips[id].map(slot))||staged.clips[id][last].hasContent))throw new DomainError('CONCURRENT_CHANGE','Neu angehängte leere Scene oder Originale nicht eindeutig; keine Inhaltsübertragung.');
  const src=await bind(s,'sceneSource',a.sceneIndex,source,count,project),target=await bind(s,'sceneTarget',last,staged.scenes.items[last],count,project);
  const receipt=await send('transfer_to_empty_scene_and_metadata',()=>s.call({op:'mutateSceneStructure',action:a.action,beforeSource:src,beforeTarget:target,confirm:a.confirm}));if(receipt.executed!==true)throw new DomainError(receipt.error?.code||'EXECUTION_UNKNOWN','Scene-Übertragung nicht eindeutig ausgeführt.',{result:receipt});
  const later=async intermediate=>{const deadline=now()+timeoutMs;let after,matched=false;do{try{after=await capture(s,list,listClips,project);matched=sceneDifference(before,after,a.sceneIndex,a.action,intermediate);}catch(e){if(e.code!=='SNAPSHOT_INCOMPLETE')throw e;}if(matched||now()>=deadline)break;await wait(Math.min(100,Math.max(0,deadline-now())));}while(now()<=deadline);if(!matched)throw new DomainError('READBACK_MISMATCH','Vollständige Scene-/Clip-Matrix bestätigt Teilphase nicht; nicht wiederholen.',{actualCount:after?.scenes.totalItems});return after;};
  let after=await later(a.action==='move');
  if(a.action==='move'){
   if(after.scenes.items[a.sceneIndex].clipCount!==0)throw new DomainError('SCENE_CONTAINS_CLIPS','Quell-Scene vor Entfernung nicht leer.');
   await checkProject(s,project);
   const deletion=await send('remove_verified_empty_source_scene',()=>sceneMutation(s,{action:'delete',projectIdentity:project,sceneIndex:a.sceneIndex,expectedName:source.name,expectedCount:count,allowContentDeletion:false,confirm:a.confirm,dryRun:false},list));ok(deletion);after=await later(false);
  }
  return{...resultFields(),projectIdentity:project,success:true,verified:true,state:'TARGET_STATE_VERIFIED',verifiedScope:'complete_scene_and_regular_track_launcher_metadata_permutation',beforeCount:before.scenes.totalItems,actualCount:after.scenes.totalItems,sourceIndex:a.sceneIndex,destinationIndex:after.scenes.totalItems-1,scene:after.scenes.items.at(-1),order:scenePermutation(before.scenes.totalItems,a.sceneIndex,a.action),originalRowsPreserved:true,identityStability:'global_index_and_observed_metadata; resolve after structural changes',flow:'append_empty_scene; transfer_and_metadata; optional_verified_empty_source_delete'};
 }catch(e){const out={...failure(e),...resultFields(),partialEffects:effects.length>0};if(uncertain||submitted&&!effects.length){out.executionUnknown=true;out.state='EXECUTION_UNKNOWN';if(!effects.length)out.executed=null;}return out;}
}
