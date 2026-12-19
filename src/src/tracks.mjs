import {DomainError,failure,matches} from './core.mjs';
const ok=r=>{if(!r?.success)throw new DomainError(r.error?.code||'READBACK_FAILED',r.error?.message||'Track-Kopie nicht bestätigt.',{result:r});return r;};
const ids=list=>list.tracks.map(t=>t.id);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function equivalentContent(a,b){
 if(typeof a==='number'||typeof b==='number')return matches(a,b,1e-6);
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>equivalentContent(v,b[i]));
 if(a&&b&&typeof a==='object'&&typeof b==='object'){const keys=Object.keys(a).sort();return same(keys,Object.keys(b).sort())&&keys.every(k=>equivalentContent(a[k],b[k]));}
 return a===b;
}
export function trackCopyDifference(before,after,source){
 if(after.count!==before.count+1||after.master.id!==before.master.id)return null;
 const added=after.tracks.filter(t=>!before.tracks.some(b=>b.id===t.id));
 if(added.length!==1||added[0].type!==source.type||!same(ids(after).filter(id=>id!==added[0].id),ids(before)))return null;
 const at=after.tracks.findIndex(t=>t.id===source.id);if(at<0||after.tracks[at+1]?.id!==added[0].id)return null;
 for(const previous of before.tracks){const current=after.tracks.find(t=>t.id===previous.id);if(!current||!['name','type','volume','pan','mute','solo'].every(k=>equivalentContent(previous[k],current[k])))return null;}
 return added[0];
}
export async function duplicateTrack(s,a,capture){
 let executed=false,submitted=false,createdTrack;
 try{
  const before=await s.listTracks(),source=await s.track(a.track),project=(await s.read('application.projectName')).value;
  if(source.isMaster)throw new DomainError('MASTER_DUPLICATE_FORBIDDEN','Master wird nicht dupliziert.');
  if(source.name!==a.expectedName)throw new DomainError('STALE_TARGET','Quellname stimmt nicht mit dem gelesenen Vorwert überein.');
  const sourceContent=await capture(s,{id:source.id});
  if(sourceContent.properties.isGroup)throw new DomainError('SOURCE_CONTENT_INCOMPLETE','Group-Kopie benötigt noch eine vollständige Child-Track-Inventur; kein API-Verbot.');
  const fresh=await s.focusTrack({id:source.id});
  if(fresh.name!==source.name||fresh.type!==source.type)throw new DomainError('STALE_TARGET','Quelltrack geändert.');
  const path='cursorTrack.afterTrackInsertionPoint',context=ok(await s.call({op:'inspect',path})).data.context;
  const preconditions=[{path:'application.projectName',value:project},{path:'tracks.itemCount',value:before.bankItemCount},{path:'cursorTrack.channelId',value:source.id},{path:'cursorTrack.exists',value:true},{path:'cursorTrack.name',value:a.expectedName},{path:'cursorTrack.trackType',value:source.type}];
  for(const property of ['volume','pan','mute','solo','arm','isActivated','monitorMode','color','canHoldAudioData','canHoldNoteData','isGroup'])if(property in sourceContent.properties)preconditions.push({path:'cursorTrack.'+property,value:sourceContent.properties[property]});
  // These guards validate the exact native source immediately in the controller thread.
  // The later source inventory additionally refuses a concurrent content change.
  submitted=!a.dryRun;const command=await s.call({op:'invoke',path,method:'copyTracks',args:[[{handle:'cursorTrack'}]],context,preconditions,confirm:true,dryRun:a.dryRun});submitted=false;
  if(a.dryRun||command.executed!==true)return command;executed=true;
  const deadline=Date.now()+5000;let after;
  do{
   if((await s.read('application.projectName')).value!==project)throw new DomainError('STALE_TARGET','Projekt während Track-Kopie gewechselt.');
   try{after=await s.listTracks();createdTrack=trackCopyDifference(before,after,source);if(createdTrack)break;}catch(e){if(e.code!=='SNAPSHOT_INCOMPLETE')throw e;}
   await new Promise(r=>setTimeout(r,80));
  }while(Date.now()<deadline);
  if(!createdTrack)throw new DomainError('READBACK_TIMEOUT','Neue Track-ID/Reihenfolge nicht bestätigt. Kopierbefehl nicht wiederholen.');
  const expected=structuredClone(sourceContent);delete expected.properties.arm;
  let actual,sourceAfter;
  const contentsDeadline=Date.now()+5000;
  do{
   if((await s.read('application.projectName')).value!==project)throw new DomainError('STALE_TARGET','Projekt während Inhaltsvergleich gewechselt.');
   sourceAfter=await capture(s,{id:source.id});const sourceComparable=structuredClone(sourceAfter);delete sourceComparable.properties.arm;
   if(!equivalentContent(expected,sourceComparable))throw new DomainError('CONCURRENT_CHANGE','Quellinhalt nach Kopie geändert; keine Bestätigung.');
   actual=await capture(s,{id:createdTrack.id});const copyComparable=structuredClone(actual);delete copyComparable.properties.arm;
   if(equivalentContent(expected,copyComparable))break;
   await new Promise(r=>setTimeout(r,80));
  }while(Date.now()<contentsDeadline);
  const copyComparable=structuredClone(actual);delete copyComparable.properties.arm;
  if(!equivalentContent(expected,copyComparable))throw new DomainError('READBACK_MISMATCH','Neuer Track besitzt abweichende beobachtete Eigenschaften, Geräte oder Clip-Slots.');
  if(a.name){const target=await s.track({id:createdTrack.id});ok(await s.set(target.handle+'.name',a.name,{expectedCurrent:target.name,context:target.context}));createdTrack=await s.track({id:createdTrack.id});if(createdTrack.name!==a.name)throw new DomainError('READBACK_MISMATCH','Kopiename nicht bestätigt.');}
  const final=await s.listTracks();if(!trackCopyDifference(before,final,source))throw new DomainError('CONCURRENT_CHANGE','Track-Reihenfolge oder bestehende Tracks nach Inhaltsprüfung geändert.');
  return {success:true,verified:true,executed:true,state:'TARGET_STATE_VERIFIED',sourceTrackId:source.id,track:createdTrack,beforeCount:before.count,actualCount:final.count,existingArmChanges:before.tracks.flatMap(b=>{const current=final.tracks.find(t=>t.id===b.id);return current.arm===b.arm?[]:[{id:b.id,previous:b.arm,actual:current.arm}];}),copiedArm:actual.properties.arm,verification:'independent_new_channel_id_exact_order_source_unchanged_and_observed_content_comparison',verifiedScope:{trackProperties:Object.keys(expected.properties),rootDevices:actual.devices.length,clipSlots:actual.clips.length,directParameterValues:true},note:'Native copyTracks nach Quelle; Names/IDs neu auflösen. Arm-Umschaltung sichtbar gemeldet. Verglichen: Mixer/Track-Properties, rekursive Geräte samt direkten Parametern und Launcher-Slot-Name/Farbe/Content. Kein vollständiger Plugin-State-, Arranger-, Audio-Event-, Noten-/Automation-/Routing-State- oder Undo-Nachweis.'};
 }catch(e){return {...failure(e),executed:submitted?null:executed,executionUnknown:submitted,createdTrack,state:submitted?'EXECUTION_UNKNOWN':'FAILED'};}
}
