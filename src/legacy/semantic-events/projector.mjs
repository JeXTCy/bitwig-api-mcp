import {createHash} from 'node:crypto';
export const EVENT_NAMES=Object.freeze(['transport.position_changed','transport.play_state_changed','track.selected','track.volume_changed','track.mute_changed','track.playing_notes_changed','track.added','track.removed','device.selected','device.parameter_changed','clip.started','clip.stopped','clip.recording','browser.selection_changed','project.changed']);
const text=x=>typeof x==='string'&&x.length>0;
const revision=x=>Number.isSafeInteger(x)&&x>0;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const scalar=x=>typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x);
const SOURCES=new Set(['public_api_observer_and_current_getters','public_selection_observer','public_selected_device_cursor_observer','public_direct_parameter_observer','public_api_complete_inventory']);
function context(data){try{const parts=JSON.parse(data.context);return Array.isArray(parts)&&parts.length<=128?parts:null;}catch{return null;}}
function channel(parts,path){return parts.find(p=>Array.isArray(p)&&p.length===2&&text(p[0])&&text(p[1])&&(path===p[0]||path.startsWith(p[0]+'.')));}

/** Consumes trusted internal API observations, never a public caller payload. */
export class EventProjector {
 constructor({maxCachedValues=4096}={}){if(!Number.isInteger(maxCachedValues)||maxCachedValues<1)throw Error('Ungültige Ereigniscache-Grenze.');this.limit=maxCachedValues;this.values=new Map();this.project=null;this.inventory=null;this.lastReadAt=0;this.sequence=0;this.rejected=0;}
 #scope(data,out){
  if(data?.scopeVerified!==true||data.atomic!==false||data.schemaVersion!==1||!SOURCES.has(data.source)||!text(data.projectRootId)||typeof data.projectName!=='string'||!Number.isSafeInteger(data.readAt)||data.readAt<0){this.rejected++;return false;}
  const next={rootId:data.projectRootId,name:data.projectName};
  // Independent callback queues may arrive after a more recent transport read.
  // Reject an older project switch, but assess same-scope values per entity.
  if(data.readAt<this.lastReadAt&&JSON.stringify(this.project)!==JSON.stringify(next)){this.rejected++;return false;}
  if(this.project&&JSON.stringify(this.project)!==JSON.stringify(next)){
   out.push(this.#event('project.changed',{previous:this.project,actual:next},data));
   if(this.project.rootId!==next.rootId){this.values.clear();this.inventory=null;}
  }
  this.project=next;this.lastReadAt=Math.max(this.lastReadAt,data.readAt);return true;
 }
 #event(event,body,data){return {event,data:{sequence:++this.sequence,project:{rootId:data.projectRootId,name:data.projectName},readAt:data.readAt,source:data.source,...body,coalesced:true,atomic:false}};}
 #change(key,value,rev,data,out){
  if(!revision(rev)){this.rejected++;return null;}
  const old=this.values.get(key);
  if(old?.revisions.has(data.target)&&rev<=old.revisions.get(data.target)){this.rejected++;return null;}
  if(old&&data.readAt<old.readAt){this.rejected++;return null;}
  if(!old&&this.values.size>=this.limit){this.values.delete(this.values.keys().next().value);out.push(this.#event('stream.gap',{reason:'CACHE_EVICTION',baselineRequired:true},data));}
  const revisions=new Map(old?.revisions);revisions.set(data.target,rev);
  if(revisions.size>64){this.values.delete(key);out.push(this.#event('stream.gap',{reason:'ALIAS_REVISION_LIMIT',baselineRequired:true},data));return null;}
  this.values.delete(key);this.values.set(key,{value,revisions,readAt:data.readAt});
  return old&&JSON.stringify(old.value)!==JSON.stringify(value)?{previous:old.value,actual:value}:null;
 }
 ingest(message){
  const out=[],d=message?.data;if(!this.#scope(d,out))return out;
  if(message.event==='stream.gap'){
   if(d.source!=='public_api_observer_and_current_getters'||d.reason!=='NATIVE_EVENT_OBSERVATION_GAP'||d.baselineRequired!==true){this.rejected++;return out;}
   // Observer loss invalidates callback baselines. The independent complete
   // inventory is a separate read channel and remains a valid prior snapshot.
   // #scope already drops it on a different root; explicit/Unknown resets
   // still clear it and cannot be undone by an observer message.
   this.values.clear();out.push(this.#event('stream.gap',{reason:d.reason,baselineRequired:true,inventoryBaselineRetained:this.inventory!==null,inventorySource:'public_api_complete_inventory'},d));return out;
  }
  if(message.event==='track.selection_changed'){
   if(!Array.isArray(d.updates)||d.updates.length>32){this.rejected++;return out;}
   for(const item of d.updates){
    if(!text(item.id)||item.source!=='public_selection_observer')continue;
    for(const mode of ['editor','mixer']){const value=item[mode+'Selected'];if(typeof value!=='boolean')continue;
     const key=JSON.stringify(['selection',item.id,mode]),delta=this.#change(key,value,item[mode+'Revision'],{...d,target:item.binding},out);
     if(delta&&value)out.push(this.#event('track.selected',{target:{trackId:item.id,selectionMode:mode},...delta,observedRevision:item[mode+'Revision']},d));
    }
   }return out;
  }
  if(message.event==='device.selection_changed'){
   if(d.source!=='public_selected_device_cursor_observer'||d.followMode!=='FOLLOW_SELECTION'||d.pinned!==false||typeof d.selected!=='boolean'||!text(d.deviceContext)||!text(d.trackId)){this.rejected++;return out;}
   // A follow-selection cursor can change device while exists remains true.
   // Keep its selection in one observed binding, rather than starting a baseline per device.
   if(!text(d.cursorBinding)){this.rejected++;return out;}
   if(Object.hasOwn(d,'position')&&(d.selected? !Number.isSafeInteger(d.position)||d.position<0:d.position!==null)){this.rejected++;return out;}
   const target={trackId:d.trackId,deviceContextHash:hash(d.deviceContext)},actual={...target,selected:d.selected,...(Object.hasOwn(d,'position')?{position:d.position,positionKnown:d.selected}:{})};
   const delta=this.#change(JSON.stringify(['device-selection',d.cursorBinding]),actual,d.observedRevision,{...d,target:d.cursorBinding},out);
   if(delta)out.push(this.#event('device.selected',{target,...delta,observedRevision:d.observedRevision},d));return out;
  }
  if(message.event==='device.direct_parameter_changed'){
   if(d.source!=='public_direct_parameter_observer'||!text(d.parameterId)||!text(d.deviceContext)||!text(d.trackId)||!Number.isFinite(d.normalized)||d.normalized<0||d.normalized>1){this.rejected++;return out;}
   const target={trackId:d.trackId,deviceContextHash:hash(d.deviceContext),parameterId:d.parameterId},delta=this.#change(JSON.stringify(['direct-parameter',target]),d.normalized,d.observedRevision,{...d,target:d.deviceContext+'/'+d.parameterId},out);
   if(delta)out.push(this.#event('device.parameter_changed',{target,...delta,normalized:d.normalized,observedRevision:d.observedRevision},d));return out;
  }
  if(message.event?.endsWith('.value_changed')&&d.target?.endsWith('.playingNotes')){
   const parts=context(d),ch=parts&&channel(parts,d.target),int=x=>Number.isSafeInteger(x)&&x>=-2147483648&&x<=2147483647;
   if(d.source!=='public_api_observer_and_current_getters'||!ch||d.trackId!==ch[1]||d.pitchVelocityOnly!==true||d.noteIdentityVerified!==false||d.clipContentVerified!==false||!Array.isArray(d.value)||d.value.some(n=>!n||typeof n!=='object'||Array.isArray(n)||Object.keys(n).sort().join(',')!=='pitch,velocity'||!int(n.pitch)||!int(n.velocity))){this.rejected++;return out;}
   const target={trackId:ch[1],property:'playingNotes'},copy=notes=>notes.map(n=>({pitch:n.pitch,velocity:n.velocity})),delta=this.#change(JSON.stringify(target),copy(d.value),d.observedRevision,d,out);
   if(delta)out.push(this.#event('track.playing_notes_changed',{target,previous:copy(delta.previous),actual:copy(delta.actual),observedRevision:d.observedRevision,pitchVelocityOnly:true,noteIdentityVerified:false,clipContentVerified:false},d));return out;
  }
  if(!message.event?.endsWith('.value_changed')||d.source!=='public_api_observer_and_current_getters'||!text(d.target)||!scalar(d.value)){this.rejected++;return out;}
  const parts=context(d);if(!parts){this.rejected++;return out;}let event,target,key;
  if(d.target==='transport.playPosition'&&typeof d.value==='number'){event='transport.position_changed';target={path:d.target};key=d.target;}
  else if(d.target==='transport.isPlaying'&&typeof d.value==='boolean'){event='transport.play_state_changed';target={path:d.target};key=d.target;}
  else{
   const ch=channel(parts,d.target),track=d.target.match(/^(tracks\.\d+|cursorTrack|master)\.(volume|mute)$/),clip=d.target.match(/^(tracks\.\d+|cursorTrack)\.clips\.\d+\.(isPlaying|isRecording)$/);
   if(track&&ch&&(track[2]==='mute'?typeof d.value==='boolean':typeof d.value==='number'&&d.value>=0&&d.value<=1)){event='track.'+(track[2]==='volume'?'volume_changed':'mute_changed');target={trackId:ch[1],property:track[2]};key=JSON.stringify(target);}
   else if(clip&&ch&&typeof d.value==='boolean'){
    const slot=parts.find(p=>Array.isArray(p)&&p[0]===d.target.slice(0,d.target.lastIndexOf('.'))&&Number.isSafeInteger(p[1])&&p[1]>=0);
    if(!slot){this.rejected++;return out;}event=clip[2]==='isRecording'?'clip.recording':d.value?'clip.started':'clip.stopped';
    target={trackId:ch[1],sceneIndex:slot[1],clipContextHash:hash([slot[1],slot[2]])};key=JSON.stringify([target,clip[2]]);
   }else if(/^(?:popupBrowser\..+|browserResults\.\d+|browserFilters\.[a-zA-Z]+\.\d+)\.isSelected$/.test(d.target)&&typeof d.value==='boolean'){
    event='browser.selection_changed';target={binding:d.target,contextHash:hash(parts),itemIdentityKnown:false};key=JSON.stringify(target);
   }else{this.rejected++;return out;}
  }
  const delta=this.#change(key,d.value,d.observedRevision,d,out);
  if(delta)out.push(this.#event(event,{target,...delta,observedRevision:d.observedRevision},d));return out;
 }
 ingestInventory(d){
  // Completeness is supplied only by the internal independently read inventory.
  const out=[];
  if(d?.complete!==true||d.verified!==true||d.source!=='public_api_complete_inventory'||!Array.isArray(d.tracks)||d.count!==d.tracks.length||d.tracks.some(t=>!text(t.id))||new Set(d.tracks.map(t=>t.id)).size!==d.count){this.rejected++;return out;}
  if(!this.#scope(d,out))return out;
  const next=new Map(d.tracks.map(t=>[t.id,{id:t.id,index:t.index}]));
  if(this.inventory){for(const[id,t]of next)if(!this.inventory.has(id))out.push(this.#event('track.added',{target:{trackId:id},actual:t},d));for(const[id,t]of this.inventory)if(!next.has(id))out.push(this.#event('track.removed',{target:{trackId:id},previous:t},d));}
  this.inventory=next;return out;
 }
 get status(){return {cachedValues:this.values.size,rejectedObservations:this.rejected,sequence:this.sequence,projectKnown:this.project!==null,completeInventoryKnown:this.inventory!==null};}
 reset(reason='EXPLICIT_STATE_RESYNC'){
  if(!['EXTENSION_DISCONNECTED','EXTENSION_RECONNECTED','EXTENSION_SCOPE_CHANGED','CLIENT_RESUBSCRIBED','EXPLICIT_STATE_RESYNC','EVENT_INVENTORY_EXECUTION_UNKNOWN'].includes(reason))throw Error('Unbekannter Resync-Grund.');
  this.values.clear();this.inventory=null;this.project=null;this.lastReadAt=0;
  return {event:'stream.gap',data:{sequence:++this.sequence,reason,baselineRequired:true,atomic:false}};
 }
}
