import {DomainError,failure} from './core.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
const ok=r=>{if(!r?.success)throw new DomainError(r.error?.code||'READBACK_FAILED',r.error?.message||'Verschachtelte Bindung nicht bestätigt.',{result:r});return r;};
const context=async(s,path='cursorDevice')=>ok(await s.call({op:'inspect',path})).data.context;
async function bank(s,path,owner,ownerPath='cursorDevice'){
 s=navigationEvidence(s);
 const count=(await s.read(path+'.itemCount')).value,previous=(await s.read(path+'.scrollPosition')).value,items=[];
 if(!Number.isInteger(count)||count<0)throw new DomainError('SNAPSHOT_INCOMPLETE','Bank-Anzahl nicht bereit.');
 let capacity;
 try{
  for(let offset=0;offset<count;offset+=capacity){
   await s.page(path+'.scrollPosition',offset);
   const page=ok(await s.call({op:'deviceBankItems',path,expectedCount:count,...(owner?{ownerContext:owner}:{})})).data;
   capacity=page.capacity;if(!Number.isInteger(capacity)||capacity<1||page.offset!==offset||page.totalItems!==count)throw new DomainError('SNAPSHOT_INCOMPLETE','Device-/Channel-Bankfenster stimmt nicht.');
   const size=Math.min(capacity,count-offset);if(page.items.length!==size||page.items.some((item,i)=>item.index!==offset+i))throw new DomainError('SNAPSHOT_INCOMPLETE','Bank-Indizes unvollständig.');
   items.push(...page.items);
  }
  if((await s.read(path+'.itemCount')).value!==count||owner&&await context(s,ownerPath)!==owner)throw new DomainError('STALE_TARGET','Bank oder Container während Inventur geändert.');
 }finally{
  if(!navigationUnknown(s)&&(!owner||await context(s,ownerPath)===owner)){const currentCount=(await s.read(path+'.itemCount')).value;await s.page(path+'.scrollPosition',Math.min(previous,Math.max(0,currentCount-1)));}
 }
 return {items,count};
}
async function pick(s,path,index,owner){
 const capacity=ok(await s.call({op:'query',path,method:'getCapacityOfBank',args:[]})).data;
 if(!Number.isInteger(capacity)||capacity<1)throw new DomainError('INVALID_BANK','Bankkapazität fehlt.');
 const count=(await s.read(path+'.itemCount')).value;if(index>=count)throw new DomainError('STALE_TARGET','Bank-Index nicht mehr vorhanden.');
 await s.page(path+'.scrollPosition',Math.floor(index/capacity)*capacity);
 const page=ok(await s.call({op:'deviceBankItems',path,expectedCount:count,...(owner?{ownerContext:owner}:{})})).data;
 const found=page.items.find(item=>item.index===index&&item.exists);if(!found)throw new DomainError('STALE_TARGET','Bank-Ziel existiert nicht.');return found;
}
async function capture(s,item){
 ok(await s.call({op:'captureDevice',path:item.handle,context:item.context}));
 ok(await s.invoke('cursorDevice','selectDevice',[{handle:'deviceProbe'}],'cursorDevice.equals.deviceProbe',true));
 // The probe stays pinned while the owner's former banks rebind to the child.
 if(!(await s.read('cursorDevice.equals.deviceProbe')).value)throw new DomainError('READBACK_MISMATCH','Unabhängige Cursor-Objektgleichheit fehlt.');
 const name=(await s.read('cursorDevice.name')).value,type=(await s.read('cursorDevice.deviceType')).value;
 if(name!==item.name||type!==item.type)throw new DomainError('STALE_TARGET','Gebundenes Gerät stimmt nicht mit dem Inventurziel überein.');
}
async function selectSlot(s,name,owner){
 if(!(await s.read('cursorDevice.slotNames')).value.includes(name))throw new DomainError('STALE_TARGET','Slotname nicht mehr vorhanden.');
 const result=await s.call({op:'selectDeviceSlot',slotName:name,ownerContext:owner});ok(result);
 if(await context(s)!==owner||(await s.read('deviceSlot.name')).value!==name)throw new DomainError('STALE_TARGET','Slot gehört nicht mehr zum erwarteten Container.');
}
export async function locateDeviceChain(s,track,route,{captureTarget=true}={}){
 s=navigationEvidence(s);
 if(!route.length)throw new DomainError('INVALID_TARGET','Geräteroute fehlt.');
 if((await s.read('cursorTrack.channelId')).value!==track.id)await s.focusTrack({id:track.id});
 const segment=route.at(-1);let path='devices',owner;
 if(route.length>1){
  await bindRoute(s,track,route.slice(0,-1));owner=await context(s);const container=segment.container;
  if(container?.kind==='slot'){await selectSlot(s,container.name,owner);path='deviceSlot.devices';}
  else if(container?.kind==='layer'||container?.kind==='pad'){
   const channel=await pick(s,container.kind==='layer'?'layers':'drumPads',container.index,owner);
   if(channel.channelId!==container.channelId||channel.name!==container.name)throw new DomainError('STALE_TARGET','Layer/Pad geändert.');path=channel.handle+'.devices';
  }else throw new DomainError('INVALID_TARGET','Kind-Container fehlt.');
 }
 const before=await bank(s,path,owner),candidate=await pick(s,path,segment.index,owner);
 if(candidate.kind!=='device'||candidate.name!==segment.name||candidate.type!==segment.type)throw new DomainError('STALE_TARGET','Geräteroute geändert.');
 const captured=captureTarget?ok(await s.call({op:'captureDevice',path:candidate.handle,context:candidate.context})):undefined;
 return {path,owner,before,candidate,probeContext:captured?.probeContext};
}
export async function parkDeviceCursors(s,track,route,prepared){
 s=navigationEvidence(s);
 if(route.length>1){await bindRoute(s,track,route.slice(0,-1));return;}
 const survivor=prepared.before.items.find(d=>d.exists&&d.kind==='device'&&d.index!==prepared.candidate.index);
 if(survivor)await bindRoute(s,track,[{index:survivor.index,name:survivor.name,type:survivor.type}]);
 else for(const path of ['cursorDevice.isPinned','deviceProbe.isPinned'])if((await s.read(path)).value)ok(await s.set(path,false));
}
export {bank as readDeviceBank,pick as pickDeviceBankItem};
export async function bindRoute(s,track,route){
 s=navigationEvidence(s);
 if(!route.length)throw new DomainError('INVALID_TARGET','Device-Route fehlt.');
 if((await s.read('cursorTrack.channelId')).value!==track.id)await s.focusTrack({id:track.id});
 for(let depth=0;depth<route.length;depth++){
  const segment=route[depth];let path='devices',owner;
  if(depth){
   owner=await context(s);const container=segment.container;if(!container)throw new DomainError('INVALID_TARGET','Kind-Container fehlt.');
   if(container.kind==='slot'){await selectSlot(s,container.name,owner);path='deviceSlot.devices';}
   else{
    const prefix=container.kind==='layer'?'layers':'drumPads';const channel=await pick(s,prefix,container.index,owner);
    if(channel.channelId!==container.channelId||channel.name!==container.name)throw new DomainError('STALE_TARGET','Layer/Pad-ID oder Name geändert.');path=channel.handle+'.devices';
   }
  }
  const candidate=await pick(s,path,segment.index,owner);
  if(candidate.kind!=='device'||candidate.name!==segment.name||candidate.type!==segment.type)throw new DomainError('STALE_TARGET','Geräteroute geändert.');
  await capture(s,candidate);
 }
 return {path:'cursorDevice',context:await context(s),route};
}
export async function selectDeviceRoute(s,a){
 s=navigationEvidence(s);
 const track=await s.focusTrack(a.track),pins={};let selected=false;
 try{
  for(const path of ['cursorDevice.isPinned','deviceProbe.isPinned']){pins[path]=(await s.read(path)).value;if(!pins[path])ok(await s.set(path,true));}
  const binding=await bindRoute(s,track,a.route);
  selected=true;
  return {success:true,verified:true,state:'TARGET_STATE_VERIFIED',trackId:track.id,...binding,primaryCursorPinned:true,previousPrimaryPin:pins['cursorDevice.isPinned'],note:'Interner Cursor bleibt auf dem geprüften Ziel gepinnt. Kontext vor jedem Schreiben frisch lesen; keine persistente Geräte-UUID.'};
 }finally{
  if(!navigationUnknown(s))for(const path of ['deviceProbe.isPinned',...(!selected?['cursorDevice.isPinned']:[])])if(path in pins&&(await s.read(path)).value!==pins[path])ok(await s.set(path,pins[path]));
 }
}
export async function listDeviceTree(s,a){
 s=navigationEvidence(s);
 const track=await s.focusTrack(a.track),roots=await bank(s,'devices'),nodes=[],limits=[],errors=[];
 if(roots.count===0)return {success:true,verified:true,complete:true,trackId:track.id,tree:[],visitedDevices:0,rootCount:0,limits:[],errors:[]};
 const originalPins={};
 const originalPosition=(await s.read('devices.scrollPosition')).value;
 const checkTrack=async()=>{if((await s.read('cursorTrack.channelId')).value!==track.id)throw new DomainError('STALE_TARGET','Zieltrack während Traversierung geändert.');};
 async function walk(route,depth){
  if(nodes.length>=a.maxNodes){limits.push({reason:'NODE_LIMIT',route});return;}
  await checkTrack();const binding=await bindRoute(s,track,route),node={route,name:route.at(-1).name,type:route.at(-1).type,depth,children:[],containers:[]};nodes.push(node);
  for(const key of ['hasLayers','hasDrumPads','hasSlots','isPlugin','isEnabled','presetName','presetCategory','presetCreator'])node[key]=(await s.read('cursorDevice.'+key)).value;
  if(a.includeParameters)node.parameters=ok(await s.call({op:'boundParameters',path:'cursorDevice'})).data.parameters;
  const branches=[];
  for(const [flag,prefix,kind]of [['hasLayers','layers','layer'],['hasDrumPads','drumPads','pad']])if(node[flag]){
   const channels=await bank(s,prefix,binding.context);
   for(const channel of channels.items){
    if(!channel.exists){node.containers.push({kind,index:channel.index,exists:false});continue;}
    const container={kind,index:channel.index,name:channel.name,channelId:channel.channelId,exists:true};
    const devices=await bank(s,channel.handle+'.devices',binding.context);container.deviceCount=devices.count;node.containers.push(container);
    for(const child of devices.items){if(!child.exists)throw new DomainError('SNAPSHOT_INCOMPLETE','Gemeldetes Child-Device fehlt.');branches.push([...route,{index:child.index,name:child.name,type:child.type,container}]);}
   }
  }
  if(node.hasSlots){
   const slots=(await s.read('cursorDevice.slotNames')).value;
   for(const name of slots){await selectSlot(s,name,binding.context);const devices=await bank(s,'deviceSlot.devices',binding.context);const container={kind:'slot',name,exists:true,deviceCount:devices.count};node.containers.push(container);for(const child of devices.items){if(!child.exists)throw new DomainError('SNAPSHOT_INCOMPLETE','Slot-Device fehlt.');branches.push([...route,{index:child.index,name:child.name,type:child.type,container}]);}}
  }
  if(depth>=a.maxDepth&&branches.length){limits.push({reason:'DEPTH_LIMIT',route,unvisitedChildren:branches.length});return node;}
  for(const child of branches){const entry=await walk(child,depth+1);if(entry)node.children.push(entry);}
  return node;
 }
 const tree=[];
 try{for(const path of ['cursorDevice.isPinned','deviceProbe.isPinned']){originalPins[path]=(await s.read(path)).value;if(!originalPins[path])ok(await s.set(path,true));}for(const root of roots.items){if(!root.exists)throw new DomainError('SNAPSHOT_INCOMPLETE','Gemeldetes Root-Device fehlt.');const item=await walk([{index:root.index,name:root.name,type:root.type}],0);if(item)tree.push(item);}await checkTrack();if((await s.read('devices.itemCount')).value!==roots.count)throw new DomainError('SNAPSHOT_INCOMPLETE','Root-Device-Anzahl geändert.');}
 catch(e){errors.push(failure(e).error);}
 finally{if(!navigationUnknown(s)){for(const [path,previous]of Object.entries(originalPins)){if(navigationUnknown(s))break;try{const current=await s.read(path);if(current.value!==previous)ok(await s.set(path,previous,{expectedCurrent:current.value}));}catch(e){errors.push({code:'CURSOR_RESTORE_FAILED',details:failure(e).error});}}if(!navigationUnknown(s))try{await s.page('devices.scrollPosition',originalPosition);}catch(e){errors.push({code:'VIEWPORT_RESTORE_FAILED',details:failure(e).error});}}}
 const uncertain=navigationUnknown(s);
 return {success:errors.length===0&&!uncertain,verified:errors.length===0&&!uncertain,complete:errors.length===0&&limits.length===0&&!uncertain,...(uncertain?{executed:null,executionUnknown:true,noAutomaticRetry:true,state:'EXECUTION_UNKNOWN',cursorRestore:{state:'RESTORE_SKIPPED_UNKNOWN_EXECUTION',verified:false,executed:false}}:{}),trackId:track.id,tree:uncertain?[]:tree,visitedDevices:nodes.length,rootCount:roots.count,limits,errors,idStability:'Routes are contextual, not persistent Bitwig UUIDs. Rebind and read fresh context before writes.',note:'Beobachtete Inventur mit interner Cursor-/Banknavigation, keine Änderung von Projektinhalten. Keine atomare Gesamtprojektaufnahme.'};
}
