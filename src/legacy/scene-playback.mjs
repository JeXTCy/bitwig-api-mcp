import{DomainError,failure}from'./core.mjs';import{projectIdentity,checkProject}from'./project-identity.mjs';import{equivalentContent as same}from'./tracks.mjs';
import{navigationEvidence,navigationUnknown}from'./navigation-evidence.mjs';
import{inventoryScope}from'./inventory-scope.mjs';
import{trackBankMetadata,confirmedTrackBankState}from'./track-bank-paging.mjs';
import{confirmedLauncherWindow}from'./launcher-window-evidence.mjs';
import{isDeepStrictEqual}from'node:util';
import{bridgeKnownSequenceFailure}from'./bridge-dispatch-scope.mjs';
const completeCalls=e=>e?.available===true&&Number.isSafeInteger(e.entered)&&e.entered>=0&&e.returned===e.entered&&e.untrackedMutationPossible===false;
const ok=r=>{if(!r?.success){const known=r?.executed===false&&r.executionUnknown===false&&r.guardExecutionUnknown===false&&completeCalls(r.nativeCallEvidence)&&completeCalls(r.guardCallEvidence),error=known?bridgeKnownSequenceFailure:((code,message,details)=>new DomainError(code,message,details));throw error(r?.error?.code||'READBACK_FAILED','Scene-Playback-Zustand nicht bestätigt.',{result:r});}return r;};
const activity=['isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued'],sceneMeta=s=>Object.fromEntries(['sceneIndex','name','color','clipCount'].map(k=>[k,s[k]])),slotMeta=s=>({sceneIndex:s.sceneIndex,hasContent:s.hasContent,name:s.hasContent?s.name:null,color:s.hasContent?s.color:null}),trackMeta=t=>Object.fromEntries(['id','index','name','type','mute','solo','arm'].map(k=>[k,t[k]]));
// Volume/pan can move under existing read automation. They are observations,
// not clip identity or proof of a launch. Report differences explicitly.
const mixerChanges=(a,b)=>[...a.tracks,a.master].flatMap(t=>{const next=[...b.tracks,b.master].find(n=>n.id===t.id);return next?['volume','pan'].flatMap(property=>same(t[property],next[property])?[]:[{trackId:t.id,property,previous:t[property],actual:next[property]}]):[];});
const allRows=r=>Object.values(r.clips).flat(),inactive=r=>allRows(r).every(s=>activity.every(k=>s[k]===false));
async function restoreIdentity(s){try{return await projectIdentity(s);}catch(error){if(navigationUnknown(s))throw error;return null;}}
async function scope(s){return ok(await s.call({op:'scenePlaybackScope'})).data;}
const need=(ok,code='SNAPSHOT_INCOMPLETE')=>{if(!ok)throw new DomainError(code,'Playback-Inventur, Bankgröße oder Zielbindung ist nicht vollständig bestätigt.');};
const sameBank=(a,b)=>a.size===b.size&&a.capacity===b.capacity&&a.totalItems===b.totalItems;
const restoreAllowed=(s,b)=>!navigationUnknown(s)&&!b.scope.lost&&!b.stopRestore;
function failedBinding(b,error){if(['STALE_TARGET','GUARD_READ_UNKNOWN'].includes(error.code))b.stopRestore=true;}
async function bank(s,identity,path,kind,count,binding,owner={},trackWindow){
 const options={valueFreshness:'stableGetters',kind,bank:path,anchor:binding.scope.anchor,bridge:s.bridge,owner:kind==='clips'?owner:undefined,trackWindow};
 const metadata=async()=>confirmedLauncherWindow(ok(await s.call({op:'launcherWindow',valueFreshness:'stableGetters',...identity,...owner,kind,expectedCount:count})),{...options,items:false});
 await binding.scope.check();const before=await metadata(),items=[];need(before.totalItems===count);
 try{for(let offset=0;offset<count;offset+=before.size){await binding.scope.check();await s.page(path+'.scrollPosition',offset);await binding.scope.check();const limit=Math.min(before.size,count-offset),receipt=ok(await s.call({op:'launcherPlaybackItems',valueFreshness:'stableGetters',...identity,...owner,kind,offset,limit,expectedCount:count})),r=confirmedLauncherWindow(receipt,{...options,items:true,offset,limit});
   need(sameBank(before,r)&&r.items.every(v=>kind!=='clips'||activity.every(k=>typeof v[k]==='boolean')));items.push(...r.items);
  }await binding.scope.check();need(sameBank(before,await metadata()),'CONCURRENT_CHANGE');
 }catch(error){failedBinding(binding,error);throw error;}
 finally{if(restoreAllowed(s,binding)){try{await binding.scope.check();const current=await restoreIdentity(s);if(!same(current,identity)){binding.stopRestore=true;need(false,'STALE_TARGET');}await s.page(path+'.scrollPosition',before.offset);await binding.scope.check();const after=await metadata();need(sameBank(before,after)&&after.offset===before.offset,'CONCURRENT_CHANGE');}catch(error){binding.stopRestore=true;throw error;}}}
 return items;
}
export async function getScenePlayback(s){
 s=navigationEvidence(s);
 const binding={scope:await inventoryScope(s,s.bridge),stopRestore:false},identity=await projectIdentity(s),beforeScope=await scope(s);await binding.scope.check();
 need(same(identity,{project:binding.scope.anchor.project,projectRootId:binding.scope.anchor.projectRootId}),'STALE_TARGET');
 const count=beforeScope.sceneCount,scenes=await bank(s,identity,'scenes','scenes',count,binding),tracks=await s.listTracks(),clips={};
 need(tracks.success===true&&tracks.verified===true&&isDeepStrictEqual(tracks.projectScope,binding.scope.anchor)&&Number.isSafeInteger(tracks.bankWindow?.size)&&tracks.bankWindow.size>0&&Array.isArray(tracks.bankItems)&&tracks.bankItems.length===tracks.bankItemCount&&tracks.bankItems.every((t,i)=>t.bankIndex===i)&&new Set(tracks.bankItems.map(t=>t.id)).size===tracks.bankItemCount&&tracks.tracks.every(t=>tracks.bankItems.some(row=>row.id===t.id&&row.bankIndex===t.bankIndex)));
 const {actual:beforeBank}=await trackBankMetadata(s.call,s.bridge,'tracks',{anchor:binding.scope.anchor});need(tracks.bankItemCount===beforeScope.trackBankCount&&beforeBank.count===tracks.bankItemCount&&beforeBank.size===tracks.bankWindow.size&&beforeBank.capacity===tracks.bankWindow.capacity);
 try{let windowOffset,window=[],nativeWindow;for(const t of tracks.tracks){await binding.scope.check();const offset=Math.floor(t.bankIndex/beforeBank.size)*beforeBank.size;
   if(offset!==windowOffset){await s.page('tracks.scrollPosition',offset,{anchor:binding.scope.anchor});await binding.scope.check();const receipt=ok(await s.call({op:'tracks'}));nativeWindow=confirmedTrackBankState(receipt,'tracks',{items:true,bridge:s.bridge,anchor:binding.scope.anchor});window=receipt.data;
    need(nativeWindow.count===beforeBank.count&&nativeWindow.size===beforeBank.size&&nativeWindow.capacity===beforeBank.capacity&&nativeWindow.offset===offset&&Array.isArray(window)&&window.length===Math.min(beforeBank.size,beforeBank.count-offset)&&new Set(window.map(row=>row.id)).size===window.length&&window.every((row,i)=>row.bankIndex===offset+i&&row.windowIndex===i&&row.id===tracks.bankItems[offset+i].id&&Object.entries(nativeWindow.items[i]??{}).every(([key,value])=>isDeepStrictEqual(row[key],value))));windowOffset=offset;}
   const matches=window.filter(row=>row.id===t.id),target=matches[0];
   if(matches.length!==1||target.handle!=='tracks.'+(t.bankIndex-offset)||!same(trackMeta(target),trackMeta(t)))throw new DomainError('CONCURRENT_CHANGE','Track-Bindung oder Eigenschaften während Inventur geändert.');
   clips[t.id]=await bank(s,identity,target.handle+'.clipLauncherSlotBank','clips',count,binding,{trackId:t.id,trackPath:target.handle},nativeWindow);}
 }catch(error){failedBinding(binding,error);throw error;}
 finally{if(restoreAllowed(s,binding)){await binding.scope.check();const current=await restoreIdentity(s);need(same(current,identity),'STALE_TARGET');await s.page('tracks.scrollPosition',beforeBank.offset,{anchor:binding.scope.anchor});await binding.scope.check();}}
 const afterScope=await scope(s),afterTracks=await s.listTracks(),afterScenes=await bank(s,identity,'scenes','scenes',count,binding);await binding.scope.check();
 need(afterTracks.success===true&&afterTracks.verified===true&&isDeepStrictEqual(afterTracks.projectScope,binding.scope.anchor)&&isDeepStrictEqual(tracks.bankItems,afterTracks.bankItems)&&isDeepStrictEqual(tracks.bankWindow,afterTracks.bankWindow),'CONCURRENT_CHANGE');
 if(!same(identity,{project:beforeScope.project,projectRootId:beforeScope.projectRootId})||!same(identity,{project:afterScope.project,projectRootId:afterScope.projectRootId})||afterScope.sceneCount!==count||afterScope.trackBankCount!==beforeScope.trackBankCount||!same(tracks.tracks.map(trackMeta),afterTracks.tracks.map(trackMeta))||!same(trackMeta(tracks.master),trackMeta(afterTracks.master))||!same(scenes.map(sceneMeta),afterScenes.map(sceneMeta)))throw new DomainError('CONCURRENT_CHANGE','Projekt-/Track-/Scene-Struktur während kompletter Inventur geändert.');
 return{success:true,verified:true,complete:true,identity,sceneCount:count,tracks,scenes,clips,playback:afterScope,observedMixerChanges:mixerChanges(tracks,afterTracks),mixerValuesVerifiedUnchanged:false,source:'public_slot_activity_values_with_global_track_and_scene_paging',snapshot:'time_observed_not_atomic',note:'Alle regulären Tracks der flachen Bank einschließlich verschachtelter Tracks; Master separat. Zeitlich beobachtete Matrix, kein atomarer Projektzustand. Volume/Pan sind zeitabhängige Beobachtungen, kein Unverändertheitsnachweis. Leere Stop-Slot-Einstellungen sind über diese API nicht direkt beobachtbar.'};
}
export function playbackStructureSame(a,b){return same(a.identity,b.identity)&&a.sceneCount===b.sceneCount&&same(a.tracks.tracks.map(trackMeta),b.tracks.tracks.map(trackMeta))&&same(trackMeta(a.tracks.master),trackMeta(b.tracks.master))&&same(a.scenes.map(sceneMeta),b.scenes.map(sceneMeta))&&same(Object.keys(a.clips),Object.keys(b.clips))&&Object.keys(a.clips).every(id=>same(a.clips[id].map(slotMeta),b.clips[id].map(slotMeta)));}
function recordGuard(r){if(['isArrangerRecordEnabled','isArrangerAutomationWriteEnabled','isClipLauncherAutomationWriteEnabled'].some(k=>r.playback[k]!==false)||allRows(r).some(s=>s.isRecording!==false||s.isRecordingQueued!==false))throw new DomainError('RECORD_OR_AUTOMATION_ACTIVE','Aufnahme oder Automation aktiv/vorgemerkt; erst ausdrücklich klären.');}
export function sceneLaunchMatch(before,after,index){
 if(!playbackStructureSame(before,after)||after.playback.isPlaying!==true)return false;
 recordGuard(after);const targets=Object.keys(before.clips).flatMap(id=>before.clips[id][index]?.hasContent?[{id,previous:before.clips[id][index],actual:after.clips[id][index]}]:[]);
 return targets.length>0&&targets.every(t=>t.actual.isPlaying===true&&t.actual.isPlaybackQueued===false&&t.actual.isStopQueued===false)&&targets.some(t=>t.previous.isPlaying===false);
}
export async function controlScenePlayback(s,a,{capture=getScenePlayback,now=Date.now,wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 s=navigationEvidence(s);
 let submitted=false,receipt,before,after;
 try{
  before=await capture(s);recordGuard(before);const identity=before.identity;
  if(before.sceneCount!==a.expectedCount)throw new DomainError('STALE_TARGET','Scene-Anzahl passt nicht.');
  const request={op:'scenePlayback',action:a.action,beforePlayback:before.playback,confirm:a.confirm,dryRun:a.dryRun},ids=before.tracks.tracks.map(t=>t.id);
  if(a.action==='launch'){
   const scene=before.scenes[a.sceneIndex];if(!scene||scene.name!==a.expectedName)throw new DomainError('STALE_TARGET','Globale Scene oder erwarteter Name passt nicht.');
   await checkProject(s,identity);await s.page('sceneSource.bank.scrollPosition',a.sceneIndex);const bound=ok(await s.call({op:'sceneScopeState',scope:'sceneSource'})).data;
   if(bound.project!==identity.project||bound.projectRootId!==identity.projectRootId||bound.sceneCount!==before.sceneCount||bound.offset!==a.sceneIndex||bound.exists!==true||!same(sceneMeta(bound),sceneMeta(scene)))throw new DomainError('STALE_TARGET','Separate native Scene-Bank passt nicht zur vollständigen Inventur.');request.beforeScene=bound;if(a.options)request.options=a.options;
  }else if(a.action==='stopLauncher'){
   if(!Array.isArray(a.expectedTrackIds)||new Set(a.expectedTrackIds).size!==a.expectedTrackIds.length||!same([...a.expectedTrackIds].sort(),[...ids].sort()))throw new DomainError('STALE_TARGET','Launcher-Stop betrifft alle regulären Tracks; vollständige frische Channel-ID-Liste erforderlich.');
  }else throw new DomainError('INVALID_VALUE','Launch oder expliziter Launcher-Stop erforderlich.');
  const alreadyStopped=a.action==='stopLauncher'&&inactive(before);request.dryRun=a.dryRun||alreadyStopped;
  await checkProject(s,identity);submitted=!request.dryRun;receipt=await s.call(request);submitted=false;
  if(a.dryRun)return{...receipt,before,scope:a.action==='stopLauncher'?'all_regular_tracks_launcher':'scene_content_slots'};
  if(alreadyStopped){ok(receipt);after=await capture(s);await checkProject(s,identity);if(!playbackStructureSame(before,after)||!inactive(after))throw new DomainError('CONCURRENT_CHANGE','Launcher bei No-op-Readback nicht mehr inaktiv.');return{success:true,verified:true,executed:false,state:'TARGET_STATE_VERIFIED',alreadyStopped:true,before,after,dispatchReceipt:receipt};}
  if(receipt.executed!==true)return{...receipt,before,noAutomaticRetry:true};
  const deadline=now()+(a.waitMs??8000);let matched=false;
  do{await checkProject(s,identity);after=await capture(s);await checkProject(s,identity);if(!playbackStructureSame(before,after))throw new DomainError('CONCURRENT_CHANGE','Track-/Scene-/Slot-Metadaten nach Playback-Aufruf geändert.');recordGuard(after);
   matched=a.action==='launch'?sceneLaunchMatch(before,after,a.sceneIndex):inactive(after);if(matched||now()>=deadline)break;await wait(100);
  }while(now()<=deadline);
  if(!matched)throw new DomainError('READBACK_MISMATCH','Tatsächlicher neuer Playback-/Stop-Zustand nicht bestätigt. Queued oder bereits laufende Clips beweisen keinen neuen Start; Befehl nicht wiederholen.');
  const changedPlayback=Object.keys(before.clips).flatMap(id=>before.clips[id].flatMap((row,i)=>activity.some(k=>row[k]!==after.clips[id][i][k])?[{trackId:id,sceneIndex:i,previous:Object.fromEntries(activity.map(k=>[k,row[k]])),actual:Object.fromEntries(activity.map(k=>[k,after.clips[id][i][k]]))}]:[]));
  return{...receipt,success:true,verified:true,state:'TARGET_STATE_VERIFIED',before,after,sceneIndex:a.sceneIndex,scope:a.action==='launch'?'all_observed_scene_content_slots_playing':'all_regular_tracks_launcher_inactive',changedPlayback,observedMixerChanges:mixerChanges(before.tracks,after.tracks),mixerValuesVerifiedUnchanged:false,restartVerified:false,emptySlotBehaviorVerified:false,contentVerified:false,transportStopIssued:false,note:'Track-/Scene-/Slot-Identität, Arm/Mute/Solo und tatsächliche Slot-Aktivität bestätigt. Volume/Pan-Differenzen separat beobachtet; kein unveränderter Mixer, akustischer Nachweis, Clip-Neustart oder interner Audio-/MIDI-Inhalt bestätigt.'};
 }catch(e){const uncertain=submitted||receipt?.executionUnknown===true||navigationUnknown(s);return{...failure(e),executed:receipt?.executed===true?true:uncertain?null:false,executionUnknown:uncertain,state:uncertain?'EXECUTION_UNKNOWN':'READBACK_FAILED',dispatchReceipt:receipt,before,actual:after,noAutomaticRetry:true};}
}
