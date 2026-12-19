import {DomainError,failure,matches} from './core.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
const ok=r=>{if(!r?.success)throw new DomainError(r.error?.code||'READBACK_FAILED',r.error?.message||'Track-Kopie nicht bestätigt.',{result:r});return r;};
const ids=list=>list.tracks.map(t=>t.id);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function equivalentContent(a,b){
 if(typeof a==='number'||typeof b==='number')return matches(a,b,1e-6);
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equivalentContent(v,b[i]));
 if(a&&b&&typeof a==='object'&&typeof b==='object'){const keys=Object.keys(a).sort();return same(keys,Object.keys(b).sort())&&keys.every(k=>equivalentContent(a[k],b[k]));}
 return a===b;
}
export function trackCopyDifference(before,after,source,sourceIds=[source.id]){
 if(after.count!==before.count+sourceIds.length||after.master.id!==before.master.id)return null;
 const added=after.tracks.filter(t=>!before.tracks.some(b=>b.id===t.id));
 const original=before.tracks.filter(t=>sourceIds.includes(t.id));
 if(added.length!==sourceIds.length||!same(original.map(t=>t.id),sourceIds)||added.some((t,i)=>t.type!==original[i].type)||!same(ids(after).filter(id=>!added.some(t=>t.id===id)),ids(before)))return null;
 const at=after.tracks.findIndex(t=>t.id===source.id);if(at<0||!same(after.tracks.slice(at,at+sourceIds.length).map(t=>t.id),sourceIds)||!same(after.tracks.slice(at+sourceIds.length,at+sourceIds.length*2).map(t=>t.id),added.map(t=>t.id)))return null;
 for(const previous of before.tracks){const current=after.tracks.find(t=>t.id===previous.id);if(!current||!['name','type','volume','pan','mute','solo'].every(k=>equivalentContent(previous[k],current[k])))return null;}
 return added[0];
}
export function copyComparable(content){
 const result=structuredClone(content);delete result.properties.arm;
 for(const child of result.children||[]){delete child.id;child.content=copyComparable(child.content);}
 return result;
}
export async function duplicateTrack(s,a,capture){
 s=navigationEvidence(s);
 let executed=false,submitted=false,renameExecuted=false,renameSubmitted=false,renameExecutionUnknown=false,createdTrack;
 try{
  const before=await s.listTracks(),source=await s.track(a.track),project=(await s.read('application.projectName')).value;
  if(source.isMaster)throw new DomainError('MASTER_DUPLICATE_FORBIDDEN','Master wird nicht dupliziert.');
  if(source.name!==a.expectedName)throw new DomainError('STALE_TARGET','Quellname stimmt nicht mit dem gelesenen Vorwert überein.');
  const sourceContent=await capture(s,{id:source.id});
  if(sourceContent.properties.isGroup&&!Array.isArray(sourceContent.children))throw new DomainError('SOURCE_CONTENT_INCOMPLETE','Group-Kopie benötigt eine vollständige Child-Track-Inventur.');
  const descendants=content=>(content.children||[]).flatMap(child=>[child.id,...descendants(child.content)]);
  const sourceIds=[source.id,...descendants(sourceContent)];
  if(new Set(sourceIds).size!==sourceIds.length)throw new DomainError('SOURCE_CONTENT_INCOMPLETE','Group-Kind-IDs nicht eindeutig.');
  const sourceStart=before.tracks.findIndex(t=>t.id===source.id);if(!same(before.tracks.slice(sourceStart,sourceStart+sourceIds.length).map(t=>t.id),sourceIds))throw new DomainError('SOURCE_CONTENT_INCOMPLETE','Group-Unterbaum stimmt nicht mit flacher Track-Reihenfolge überein.');
  const fresh=await s.focusTrack({id:source.id});
  if(fresh.name!==source.name||fresh.type!==source.type)throw new DomainError('STALE_TARGET','Quelltrack geändert.');
  const path='cursorTrack.afterTrackInsertionPoint',context=ok(await s.call({op:'inspect',path})).data.context;
  const preconditions=[{path:'application.projectName',value:project},{path:'tracks.itemCount',value:before.bankItemCount},{path:'cursorTrack.channelId',value:source.id},{path:'cursorTrack.exists',value:true},{path:'cursorTrack.name',value:a.expectedName},{path:'cursorTrack.trackType',value:source.type}];
  if(before.projectScope)preconditions.push({path:'project.getRootTrackGroup.channelId',value:before.projectScope.projectRootId,observedRevision:before.projectScope.rootRevision});
  for(const property of ['volume','pan','mute','solo','arm','isActivated','monitorMode','color','canHoldAudioData','canHoldNoteData','isGroup'])if(property in sourceContent.properties)preconditions.push({path:'cursorTrack.'+property,value:sourceContent.properties[property]});
  // These guards validate the exact native source immediately in the controller thread.
  // The later source inventory additionally refuses a concurrent content change.
  submitted=!a.dryRun;const command=await s.call({op:'invoke',path,method:'copyTracks',args:[[{handle:'cursorTrack'}]],context,preconditions,confirm:true,dryRun:a.dryRun});submitted=false;
  if(a.dryRun||command.executed!==true)return command;executed=true;
  const deadline=Date.now()+5000;let after;
  do{
   if((await s.read('application.projectName')).value!==project)throw new DomainError('STALE_TARGET','Projekt während Track-Kopie gewechselt.');
   try{after=await s.listTracks();createdTrack=trackCopyDifference(before,after,source,sourceIds);if(createdTrack)break;}catch(e){if(e.code!=='SNAPSHOT_INCOMPLETE')throw e;}
   await new Promise(r=>setTimeout(r,80));
  }while(Date.now()<deadline);
  if(!createdTrack)throw new DomainError('READBACK_TIMEOUT','Neue Track-ID/Reihenfolge nicht bestätigt. Kopierbefehl nicht wiederholen.');
  const expected=copyComparable(sourceContent);
  let actual,sourceAfter;
  const contentsDeadline=Date.now()+5000;
  do{
   if((await s.read('application.projectName')).value!==project)throw new DomainError('STALE_TARGET','Projekt während Inhaltsvergleich gewechselt.');
   sourceAfter=await capture(s,{id:source.id});const sourceComparable=copyComparable(sourceAfter);
   if(!same(descendants(sourceAfter),sourceIds.slice(1))||!equivalentContent(expected,sourceComparable))throw new DomainError('CONCURRENT_CHANGE','Quellinhalt oder Child-Identität nach Kopie geändert; keine Bestätigung.');
   actual=await capture(s,{id:createdTrack.id});const copy=copyComparable(actual);
   if(equivalentContent(expected,copy))break;
   await new Promise(r=>setTimeout(r,80));
  }while(Date.now()<contentsDeadline);
  const copy=copyComparable(actual);
  const actualIds=[createdTrack.id,...descendants(actual)],addedIds=after.tracks.filter(t=>!before.tracks.some(b=>b.id===t.id)).map(t=>t.id);
  if(!same(actualIds,addedIds))throw new DomainError('READBACK_MISMATCH','Kopierte Child-IDs stimmen nicht mit eigenständiger neuer ID-Inventur überein.');
  if(!equivalentContent(expected,copy))throw new DomainError('READBACK_MISMATCH','Neuer Track besitzt abweichende beobachtete Eigenschaften, Geräte oder Clip-Slots.');
  if(a.name){
   const target=await s.track({id:createdTrack.id}),path=target.handle+'.name',current=ok(await s.read(path));
   if(current.value!==target.name)throw new DomainError('STALE_TARGET','Kopiename änderte sich vor dem Rename.');
   renameSubmitted=true;
   const rename=await s.call({op:'set',path,value:a.name,context:current.context,expectedCurrent:target.name,confirm:true,dryRun:false});
   renameSubmitted=false;
   if(rename?.executionUnknown===true||rename?.executed===null||![true,false].includes(rename?.executed)){renameExecutionUnknown=true;throw new DomainError('EXECUTION_UNKNOWN','Rename-Ausführung ohne eindeutigen Receipt; nicht wiederholen.',{result:rename});}
   renameExecuted=rename.executed===true;ok(rename);
   if(rename.verified!==true||rename.executed!==true)throw new DomainError('COMMAND_NOT_EXECUTED','Rename wurde nicht bestätigt ausgeführt.',{result:rename});
   createdTrack=await s.track({id:createdTrack.id});if(createdTrack.name!==a.name)throw new DomainError('READBACK_MISMATCH','Kopiename nicht bestätigt.');
  }
  const final=await s.listTracks();if(!trackCopyDifference(before,final,source,sourceIds))throw new DomainError('CONCURRENT_CHANGE','Track-Reihenfolge oder bestehende Tracks nach Inhaltsprüfung geändert.');
  return {success:true,verified:true,executed:true,state:'TARGET_STATE_VERIFIED',mainCommandExecutionKnown:true,renameCommandExecutionKnown:renameExecuted,sourceTrackId:source.id,track:createdTrack,beforeCount:before.count,actualCount:final.count,existingArmChanges:before.tracks.flatMap(b=>{const current=final.tracks.find(t=>t.id===b.id);return current.arm===b.arm?[]:[{id:b.id,previous:b.arm,actual:current.arm}];}),copiedArm:actual.properties.arm,verification:'independent_new_channel_id_exact_order_source_unchanged_and_observed_content_comparison',verifiedScope:{trackProperties:Object.keys(expected.properties),rootDevices:actual.devices.length,clipSlots:actual.clips.length,childTracks:sourceIds.length-1,recursiveObservedChildContent:true,directParameterValues:true},note:'Native copyTracks nach Quelle; Names/IDs neu auflösen. Arm-Umschaltung sichtbar gemeldet. Verglichen: Mixer/Track-Properties einschließlich vollständiger beobachteter Group-Kinderhierarchie, rekursive Geräte samt direkten Parametern und Launcher-Slot-Name/Farbe/Content. Kein vollständiger Plugin-State-, Arranger-, Audio-Event-, Noten-/Automation-/Routing-State- oder Undo-Nachweis.'};
 }catch(e){if(submitted&&e.details?.result?.executed===true)executed=true;if(renameSubmitted&&e.details?.result?.executed===true)renameExecuted=true;const uncertain=submitted||renameSubmitted||renameExecutionUnknown||navigationUnknown(s),executionUnknown=submitted||renameSubmitted||renameExecutionUnknown||(navigationUnknown(s)&&!executed),anyExecuted=executed||renameExecuted;return {...failure(e),executed:executionUnknown&&!anyExecuted?null:anyExecuted,mainCommandExecutionKnown:executed,renameCommandExecutionKnown:renameSubmitted||renameExecutionUnknown?null:renameExecuted,executionUnknown,noAutomaticRetry:uncertain||anyExecuted,createdTrack,state:executionUnknown?'EXECUTION_UNKNOWN':'FAILED'};}
}
