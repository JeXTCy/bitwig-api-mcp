import {DomainError,failure} from './core.mjs';
import {readDeviceBank,pickDeviceBankItem} from './traversal.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
const ok=r=>{if(!r?.success)throw new DomainError(r.error?.code||'READBACK_FAILED',r.error?.message||'Verschieben nicht bestätigt.',{result:r});return r;};
const context=async(s,path)=>ok(await s.call({op:'inspect',path})).data.context;
const label=d=>[d.name,d.type,d.enabled,d.isPlugin];
const complete=bank=>bank.count===bank.items.length&&bank.items.every(d=>d.exists&&d.kind==='device');
const equal=(a,b)=>JSON.stringify(a.map(label))===JSON.stringify(b.map(label));
const routeKey=route=>route.map(({index,name,type,container})=>({index,name,type,...(container?{container:Object.fromEntries(['kind','index','name','channelId'].filter(k=>container[k]!==undefined).map(k=>[k,container[k]]))}:{})}));
export function movePlan(source,destination,index,insertionIndex,sameChain){
 if(!complete(source)||!complete(destination))throw new DomainError('SNAPSHOT_INCOMPLETE','Chain-Inventur unvollständig.');
 if(!Number.isInteger(index)||index<0||index>=source.count||!Number.isInteger(insertionIndex)||insertionIndex<0||insertionIndex>destination.count)throw new DomainError('STALE_TARGET','Quell- oder Einfügeindex nicht vorhanden.');
 if(sameChain&&!equal(source.items,destination.items))throw new DomainError('SNAPSHOT_INCOMPLETE','Dieselbe Chain hat widersprüchliche Inventuren.');
 const resultIndex=sameChain&&insertionIndex>index?insertionIndex-1:insertionIndex;
 const sourceExpected=[...source.items],device=sourceExpected.splice(index,1)[0];
 const destinationExpected=sameChain?sourceExpected:[...destination.items];destinationExpected.splice(resultIndex,0,device);
 return {sourceExpected:sameChain?destinationExpected:sourceExpected,destinationExpected,resultIndex,unchanged:sameChain&&resultIndex===index};
}
async function selectContainer(s,key,container){
 const owner=await context(s,key+'.owner');
 if(container?.kind==='slot'){
  ok(await s.call({op:'moveSelectSlot',scope:key,slotName:container.name,ownerContext:owner}));
  return {path:key+'.slot.devices',end:key+'.slot.endOfDeviceChainInsertionPoint',owner,ownerPath:key+'.owner',container};
 }
 if(container?.kind==='layer'||container?.kind==='pad'){
  const channel=await pickDeviceBankItem(s,key+(container.kind==='layer'?'.layers':'.pads'),container.index,owner);
  if(channel.channelId!==container.channelId||channel.name!==container.name)throw new DomainError('STALE_TARGET','Layer/Pad-ID oder Name geändert.');
  return {path:channel.handle+'.devices',end:channel.handle+'.endOfDeviceChainInsertionPoint',owner,ownerPath:key+'.owner',container};
 }
 throw new DomainError('INVALID_TARGET','Zielcontainer fehlt.');
}
async function bindParent(s,key,track,route){
 await s.focusTrack({id:track.id});ok(await s.call({op:'moveBindTrack',scope:key,trackId:track.id}));
 let chain={path:key+'.devices',end:key+'.track.endOfDeviceChainInsertionPoint'};
 for(let depth=0;depth<route.length;depth++){
  const segment=route[depth];if(depth)chain=await selectContainer(s,key,segment.container);
  const device=await pickDeviceBankItem(s,chain.path,segment.index,chain.owner);
  if(device.name!==segment.name||device.type!==segment.type)throw new DomainError('STALE_TARGET','Elternroute geändert.');
  ok(await s.call({op:'captureDevice',path:device.handle,context:device.context}));
  ok(await s.call({op:'moveCaptureDevice',cursorPath:key+'.owner',path:'deviceProbe',context:await context(s,'deviceProbe')}));
 }
}
async function prepareChain(s,key,track,parentRoute,container){
 await bindParent(s,key,track,parentRoute);
 const chain=parentRoute.length?await selectContainer(s,key,container):{path:key+'.devices',end:key+'.track.endOfDeviceChainInsertionPoint'};
 if(parentRoute.length){
  chain.identity={name:(await s.read(key+'.owner.name')).value,type:(await s.read(key+'.owner.deviceType')).value,channelId:(await s.read(key+'.owner.channel.channelId')).value};
 }
 chain.key=key;chain.trackId=track.id;chain.before=await readDeviceBank(s,chain.path,chain.owner,chain.ownerPath);return chain;
}
async function readChain(s,chain,{afterMove=false}={}){
 if(!(await s.read(chain.key+'.track.exists')).value||(await s.read(chain.key+'.track.channelId')).value!==chain.trackId)throw new DomainError('STALE_TARGET','Move-Track-Bindung geändert.');
 let owner;
 if(chain.identity){
  for(const [property,expected]of [['isPinned',true],['exists',true],['name',chain.identity.name],['deviceType',chain.identity.type],['channel.channelId',chain.identity.channelId]])if((await s.read(chain.key+'.owner.'+property)).value!==expected)throw new DomainError('STALE_TARGET','Move-Elterncontainer geändert.');
  owner=await context(s,chain.ownerPath);
  if(chain.container.kind==='slot'&&(await s.read(chain.key+'.slot.name')).value!==chain.container.name)throw new DomainError('STALE_TARGET','Move-Slot geändert.');
  if(chain.container.kind!=='slot'){
   const handle=chain.path.slice(0,-'.devices'.length);
   if((await s.read(handle+'.channelId')).value!==chain.container.channelId||!afterMove&&(await s.read(handle+'.name')).value!==chain.container.name)throw new DomainError('STALE_TARGET','Move-Layer/Pad geändert.');
  }
 }
 return readDeviceBank(s,chain.path,owner,chain.ownerPath);
}
export async function moveDevice(s,a){
 s=navigationEvidence(s);
 const original=s,diagnostic=Object.create(original);diagnostic.call=async command=>{
  const result=await original.call(command);
  return result?.success?result:{...result,error:{...result?.error,operation:command.op,handle:command.path||command.cursorPath||command.scope}};
 };s=diagnostic;
 let result,executed=false,submitted=false;const pins={};
 try{
  const sourceTrack=await s.track(a.track),targetTrack=await s.track(a.destination.track),project=(await s.read('application.projectName')).value;
  const sourceKey=routeKey(a.route),parentKey=routeKey(a.destination.parentRoute);
  if(sourceTrack.id===targetTrack.id&&parentKey.length>=sourceKey.length&&JSON.stringify(parentKey.slice(0,sourceKey.length))===JSON.stringify(sourceKey))throw new DomainError('CYCLIC_DEVICE_MOVE','Ein Gerät darf nicht in seinen eigenen Nachfahren verschoben werden.');
  // These track cursors were created with shouldFollowSelection=false. Bind
  // existing tracks first; their channel IDs, not a UI pin setter, guard them.
  for(const [key,track]of [['moveOrigin',sourceTrack],['moveTarget',targetTrack]]){await s.focusTrack({id:track.id});ok(await s.call({op:'moveBindTrack',scope:key,trackId:track.id}));}
  const needsParents=a.route.length>1||a.destination.parentRoute.length>0;
  for(const path of ['deviceProbe.isPinned','moveOrigin.owner.isPinned','moveTarget.owner.isPinned','moveReference.isPinned']){
   pins[path]=(await s.read(path)).value;
   const required=path==='moveReference.isPinned'||path==='deviceProbe.isPinned'&&needsParents||path==='moveOrigin.owner.isPinned'&&a.route.length>1||path==='moveTarget.owner.isPinned'&&a.destination.parentRoute.length>0;
   if(required&&!pins[path])ok(await s.set(path,true));
  }
  const source=await prepareChain(s,'moveOrigin',sourceTrack,a.route.slice(0,-1),a.route.at(-1).container);
  let candidate=await pickDeviceBankItem(s,source.path,a.route.at(-1).index,source.owner);
  if(candidate.name!==a.route.at(-1).name||candidate.type!==a.route.at(-1).type)throw new DomainError('STALE_TARGET','Move-Quelle geändert.');
  ok(await s.call({op:'moveCaptureDevice',cursorPath:'moveReference',path:candidate.handle,context:candidate.context}));
  const destination=await prepareChain(s,'moveTarget',targetTrack,a.destination.parentRoute,a.destination.container);
  const bothRoot=!source.identity&&!destination.identity,bothNested=source.identity&&destination.identity;
  const sameContainer=bothRoot||bothNested&&(await s.read('moveOrigin.owner.equals.moveTarget.owner')).value===true&&JSON.stringify(source.container.kind==='slot'?['slot',source.container.name]:[source.container.kind,source.container.channelId])===JSON.stringify(destination.container.kind==='slot'?['slot',destination.container.name]:[destination.container.kind,destination.container.channelId]);
  const sameChain=sourceTrack.id===targetTrack.id&&!!sameContainer;
  const plan=movePlan(source.before,destination.before,candidate.index,a.destination.index,sameChain);
  // Destination preparation may change the general cursor. Re-read source binding/context now.
  const sourceNow=await readChain(s,source),destinationNow=await readChain(s,destination);
  if(!equal(source.before.items,sourceNow.items)||!equal(destination.before.items,destinationNow.items))throw new DomainError('CONCURRENT_CHANGE','Chain vor Move verändert.');
  candidate=await pickDeviceBankItem(s,source.path,candidate.index,source.identity?await context(s,source.ownerPath):undefined);
  if(!(await s.read('moveReference.equals.'+candidate.handle)).value)throw new DomainError('STALE_TARGET','Move-Quellobjekt nicht mehr dasselbe.');
  let insertion=destination.end,target;
  if(a.destination.index<destination.before.count){target=await pickDeviceBankItem(s,destination.path,a.destination.index,destination.identity?await context(s,destination.ownerPath):undefined);insertion=target.handle+'.beforeDeviceInsertionPoint';}
  const guards=[{path:'application.projectName',value:project},{path:'moveOrigin.track.channelId',value:sourceTrack.id},{path:'moveTarget.track.channelId',value:targetTrack.id},{path:source.path+'.itemCount',value:source.before.count},{path:destination.path+'.itemCount',value:destination.before.count},{path:'moveReference.isPinned',value:true},{path:'moveReference.equals.'+candidate.handle,value:true}];
  for(const device of [candidate,...(target?[target]:[])])for(const [property,value]of [['exists',true],['name',device.name],['deviceType',device.type],['position',device.index]])guards.push({path:device.handle+'.'+property,value});
  for(const chain of [source,destination]){guards.push({path:chain.key+'.track.exists',value:true});if(chain.identity)guards.push({path:chain.key+'.owner.isPinned',value:true});}
  const commandArgs={op:'invoke',path:insertion,method:'moveDevices',args:[[{handle:candidate.handle}]],context:await context(s,insertion),preconditions:guards,confirm:true,dryRun:a.dryRun};
  if(plan.unchanged&&!a.dryRun){
   const current=await pickDeviceBankItem(s,destination.path,plan.resultIndex,destination.identity?await context(s,destination.ownerPath):undefined);
   if(!(await s.read('moveReference.equals.'+current.handle)).value)throw new DomainError('READBACK_MISMATCH','Unverändertes Zielobjekt nicht bestätigt.');
   return result={success:true,verified:true,executed:false,state:'UNCHANGED',sameChain:true,resultIndex:plan.resultIndex};
  }
  submitted=!a.dryRun;const command=await s.call(commandArgs);submitted=false;
  if(a.dryRun||command.executed!==true)return result={...command};executed=true;
  const deadline=Date.now()+5000;let actualSource,actualDestination,identity=false;
  do{
   if((await s.read('application.projectName')).value!==project)throw new DomainError('STALE_TARGET','Projekt während Move gewechselt.');
   try{
    // Bitwig can automatically rename an empty layer after insertion, and
    // rename it again after removing its last device. The native channel ID
    // must stay identical; display names remain strict before the mutation.
    actualSource=await readChain(s,source,{afterMove:true});actualDestination=await readChain(s,destination,{afterMove:true});
    if(equal(actualSource.items,plan.sourceExpected)&&equal(actualDestination.items,plan.destinationExpected)){
     const current=await pickDeviceBankItem(s,destination.path,plan.resultIndex,destination.identity?await context(s,destination.ownerPath):undefined);
     identity=(await s.read('moveReference.equals.'+current.handle)).value===true;if(identity)break;
    }
   }catch(e){if(!['SNAPSHOT_INCOMPLETE','STALE_TARGET'].includes(e.code))throw e;}
   await new Promise(r=>setTimeout(r,80));
  }while(Date.now()<deadline);
  if(!identity||!actualSource||!actualDestination||!equal(actualSource.items,plan.sourceExpected)||!equal(actualDestination.items,plan.destinationExpected))throw new DomainError('READBACK_TIMEOUT','Move ausgeführt, Quell-/Ziel-Chain oder Objektgleichheit nicht bestätigt. Nicht wiederholen.');
  return result={success:true,verified:true,executed:true,state:'TARGET_STATE_VERIFIED',sourceTrackId:sourceTrack.id,targetTrackId:targetTrack.id,sameChain,resultIndex:plan.resultIndex,sourceCount:actualSource.count,targetCount:actualDestination.count,verification:'independent_source_destination_order_properties_and_moved_object_equality',note:'Einfügeindex bezieht sich auf die Chain vor Move; bei Verschieben nach rechts in derselben Chain wird er um 1 reduziert. Routen nach Strukturänderung neu inventarisieren. Keine vollständige Plugin-/Routing-State-Prüfung oder Undo-Zusage.'};
 }catch(e){if(submitted&&e.details?.result?.executed===true)executed=true;const uncertain=submitted||navigationUnknown(s);return result={...failure(e),executed:uncertain&&!executed?null:executed,mainCommandExecutionKnown:executed,executionUnknown:uncertain&&!executed,noAutomaticRetry:uncertain||executed,state:uncertain&&!executed?'EXECUTION_UNKNOWN':'FAILED'};}
 finally{
  if(submitted||navigationUnknown(s))Object.assign(result,{cursorRestore:{state:'RESTORE_SKIPPED_UNKNOWN_EXECUTION',executed:false,verified:false,noAutomaticRetry:true}});
  else{const errors=[];for(const [path,previous]of Object.entries(pins)){if(navigationUnknown(s))break;try{const current=await s.read(path);if(current.value!==previous)ok(await s.set(path,previous,{expectedCurrent:current.value}));}catch(e){errors.push({path,...failure(e).error});}}
  if(errors.length)Object.assign(result,{success:false,verified:false,state:'CURSOR_RESTORE_FAILED',cursorRestoreErrors:errors,executed:executed,executionUnknown:navigationUnknown(s),noAutomaticRetry:navigationUnknown(s),error:result.error||{code:'CURSOR_RESTORE_FAILED',message:'Cursor-Pin-Restore nicht bestätigt.'}});}
 }
}
