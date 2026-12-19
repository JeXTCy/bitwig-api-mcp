import {equivalentContent as same} from '../../src/tracks.mjs';
import {eventEnvelopeMatches} from '../event-origin.mjs';
import {navigationEvidence,navigationUnknown} from '../navigation-evidence.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,hex=/^[0-9a-f]{64}$/;

/** Inventories use the mutation executor; cache generations follow native bridge identity. */
export function createSemanticFeed({bridge,service,stream,inventoryEveryMs=5000,pollEveryMs=500,now=Date.now,startTimer=true,automaticInventoryAllowed=()=>true}){
 if(!bridge?.on||!bridge?.off||!service?.serial?.run||!stream?.publish||!stream?.inventory||!stream?.reset||!Number.isInteger(inventoryEveryMs)||inventoryEveryMs<1000||!Number.isInteger(pollEveryMs)||pollEveryMs<100||typeof now!=='function'||typeof automaticInventoryAllowed!=='function')throw Error('Ungültige interne Ereignis-Anbindung.');
 let closed=false,connected=false,scope=null,epoch=0,inFlight=null,lastInventory=0,lastAttempt=0,lastSuccess=0,lastSuccessScope=null,inventoryPasses=0,inventoryFailures=0,scopeAborts=0,rejectedScopeEvents=0,acceptedScopedEvents=0,lastError=null,blockedScope=null;
 const availableScope=()=>{
  const s=bridge.state;if(closed||bridge.connected!==true||bridge.compatible!==true||!uuid.test(s?.extensionInstanceId??'')||!hex.test(s?.buildId??''))return null;
  return {extensionInstanceId:s.extensionInstanceId,buildId:s.buildId};
 };
 const sync=()=>{
  const next=availableScope(),actual=next!==null;
  if(next&&service.nativeSafety?.isBlocked()){if(!blockedScope||!same(blockedScope,next))stream.reset('EVENT_INVENTORY_EXECUTION_UNKNOWN');blockedScope={...next};lastError='EVENT_INVENTORY_EXECUTION_UNKNOWN';lastSuccess=0;lastSuccessScope=null;}
  if(blockedScope&&next&&!same(blockedScope,next))blockedScope=null;
  if(actual!==connected||!same(next,scope)){
   const reason=!actual?'EXTENSION_DISCONNECTED':connected?'EXTENSION_SCOPE_CHANGED':'EXTENSION_RECONNECTED';
   connected=actual;scope=next;epoch++;lastInventory=0;lastAttempt=0;lastSuccess=0;lastSuccessScope=null;lastError=blockedScope&&same(blockedScope,next)?'EVENT_INVENTORY_EXECUTION_UNKNOWN':null;stream.reset(reason);
  }return actual;
 };
 const observed=async(nav,path,guard)=>{
  guard();const r=await nav.read(path);guard();
  if(r?.success!==true||r.verified!==true||!Number.isSafeInteger(r.observedRevision)||r.observedRevision<1)throw Error('EVENT_INVENTORY_VALUE_NOT_OBSERVED');return r;
 };
 const identity=async(nav,guard)=>{
  const root=await observed(nav,'project.getRootTrackGroup.channelId',guard),name=await observed(nav,'application.projectName',guard),exists=await observed(nav,'project.getRootTrackGroup.exists',guard),end=await observed(nav,'project.getRootTrackGroup.channelId',guard);
  if(root.value!==end.value||root.observedRevision!==end.observedRevision)throw Error('EVENT_INVENTORY_CONCURRENT_CHANGE');
  if(typeof root.value!=='string'||!root.value||typeof name.value!=='string'||exists.value!==true)throw Error('EVENT_PROJECT_NOT_READY');return {rootId:root.value,name:name.value,rootRevision:root.observedRevision,nameRevision:name.observedRevision};
 };
 const tracks=async(nav,guard)=>{
  guard();const r=await nav.listTracks();guard();
  if(r?.success!==true||r.verified!==true||!Array.isArray(r.tracks)||r.count!==r.tracks.length||typeof r.master?.id!=='string'||!r.master.id||!Number.isInteger(r.bankItemCount)||r.bankItemCount<r.count)throw Error('EVENT_INVENTORY_INCOMPLETE');
  const items=[...r.tracks,r.master].map(t=>({id:t.id,index:t.index}));
  if(items.some(t=>typeof t.id!=='string'||!t.id||!Number.isInteger(t.index)||t.index<0)||new Set(items.map(t=>t.id)).size!==items.length)throw Error('EVENT_INVENTORY_DUPLICATE_OR_INVALID_ID');return {items,masterId:r.master.id,bankItemCount:r.bankItemCount};
 };
 async function refresh(){
  if(closed||!sync())return false;if(blockedScope&&same(blockedScope,scope))return false;if(inFlight)return inFlight;if(service.serial.pending!==0)return false;
  const startedEpoch=epoch,startedScope={...scope};
  const guard=()=>{if(closed||!sync()||epoch!==startedEpoch)throw Error('EVENT_INVENTORY_SCOPE_CHANGED');};
  inFlight=service.serial.run(async()=>{
   const nav=navigationEvidence(service);
   try{
    guard();lastAttempt=now();lastInventory=lastAttempt;
    const before=await identity(nav,guard),first=await tracks(nav,guard),second=await tracks(nav,guard),after=await identity(nav,guard);
    if(!same(before,after)||!same(first,second)||first.masterId!==after.rootId)throw Error('EVENT_INVENTORY_CONCURRENT_CHANGE');guard();
    const completedAt=now();if(!Number.isSafeInteger(completedAt)||completedAt<1)throw Error('EVENT_INVENTORY_READ_FAILED');
    stream.inventory({source:'public_api_complete_inventory',projectName:after.name,projectRootId:after.rootId,projectRootRevision:after.rootRevision,projectNameRevision:after.nameRevision,scopeVerified:true,atomic:false,schemaVersion:1,readAt:completedAt,verified:true,complete:true,count:second.items.length,tracks:second.items,bridgeScope:{...startedScope,generation:startedEpoch}});
    inventoryPasses++;lastInventory=completedAt;lastSuccess=completedAt;lastSuccessScope={...startedScope,generation:startedEpoch};lastError=null;return true;
   }catch(error){
    if(navigationUnknown(nav)){
     inventoryFailures++;blockedScope={...startedScope};
     if(sync()&&same(scope,startedScope)){lastError='EVENT_INVENTORY_EXECUTION_UNKNOWN';lastSuccess=0;lastSuccessScope=null;stream.reset('EVENT_INVENTORY_EXECUTION_UNKNOWN');}else scopeAborts++;
     return false;
    }
    if(error.message==='EVENT_INVENTORY_SCOPE_CHANGED'||closed||!sync()||epoch!==startedEpoch){scopeAborts++;return false;}
    inventoryFailures++;lastError=['EVENT_INVENTORY_VALUE_NOT_OBSERVED','EVENT_PROJECT_NOT_READY','EVENT_INVENTORY_INCOMPLETE','EVENT_INVENTORY_DUPLICATE_OR_INVALID_ID','EVENT_INVENTORY_CONCURRENT_CHANGE'].includes(error.message)?error.message:'EVENT_INVENTORY_READ_FAILED';return false;
   }
  }).finally(()=>{inFlight=null;});return inFlight;
 }
 const onEvent=message=>{
  if(closed||!sync()||blockedScope&&same(blockedScope,scope)||typeof message?.event!=='string')return;if(message.event==='state')return;
  if(!eventEnvelopeMatches(message,scope)){rejectedScopeEvents++;return;}
  acceptedScopedEvents++;
  stream.publish(message);
 };
 bridge.on('event',onEvent);sync();
 const tick=()=>{if(closed||!sync()||!automaticInventoryAllowed())return;if(now()-lastInventory>=inventoryEveryMs)void refresh();};
 const timer=startTimer?setInterval(tick,pollEveryMs):null;timer?.unref();
 return {refresh,tick,get status(){return {connected,scope:scope?{...scope,generation:epoch}:null,inventoryInFlight:inFlight!==null,inventorySuspendedForUnknown:blockedScope!==null,inventoryBlockedScope:blockedScope?{...blockedScope}:null,automaticRetryAllowed:blockedScope===null,inventoryPasses,inventoryFailures,inventoryAbortedForScopeChange:scopeAborts,rejectedScopeEvents,acceptedScopedEvents,eventEnvelopeRequired:true,lastInventoryAt:lastInventory,lastInventoryAttemptAt:lastAttempt,lastSuccessfulInventoryAt:lastSuccess,lastSuccessfulInventoryScope:lastSuccessScope?{...lastSuccessScope}:null,lastInventoryError:lastError,nativeEventPayloadIdentityVerified:false};},async close(){if(closed)return;closed=true;clearInterval(timer);bridge.off('event',onEvent);sync();await inFlight;}};
}
