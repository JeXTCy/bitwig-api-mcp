import {DomainError,failure} from './core.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {confirmedLauncherWindow} from './launcher-window-evidence.mjs';
const marker=Symbol('clipTargetScope');
const bank='cursorTrack.clipLauncherSlotBank',root='project.getRootTrackGroup.channelId';
const need=(condition,code='STALE_TARGET')=>{if(!condition)throw new DomainError(code,'Clip-Slot, tatsächliche Bankgröße oder Projektbindung nicht bestätigt.');};
// The scope and terminal navigation latch belong to one semantic request. They
// are private and never become bridge request fields or serialized tool output.
export function clipTargetService(service){
 if(service[marker])return service;
 const base=navigationEvidence(service),wrapped=Object.create(base);let pending;
 const scope=()=>pending??=inventoryScope(base,base.bridge);
 Object.defineProperty(wrapped,marker,{value:scope});
 for(const name of ['read','call','invoke','set','page','focusTrack'])if(typeof base[name]==='function')wrapped[name]=async(...args)=>{
  const bound=await scope();await bound.check();const result=await base[name](...args);
  try{await bound.check();}catch(error){
   const mutation=['invoke','set'].includes(name)||name==='call'&&args[0]?.op==='bindNoteCursor';
   if(mutation&&[true,false].includes(result?.executed))return {...failure(error),executed:result.executed,executionUnknown:navigationUnknown(base),mainCommandExecutionKnown:result.executed===true,dispatchReceipt:result,followingReadback:error.details?.result??null,noAutomaticRetry:true,state:'READBACK_FAILED'};
   throw error;
  }
  return result;
 };
 return wrapped;
}
export async function bindClipSlot(service,track,index){
 const s=clipTargetService(service),scope=await s[marker](),resolved=await s.focusTrack(track);
 const owner={trackPath:'cursorTrack',trackId:resolved.id},identity={project:scope.anchor.project,projectRootId:scope.anchor.projectRootId},options={valueFreshness:'stableGetters',kind:'clips',bank,owner,anchor:scope.anchor,bridge:s.bridge};
 const before=confirmedLauncherWindow(await s.call({op:'launcherWindow',valueFreshness:'stableGetters',kind:'clips',...owner,...identity}),{...options,items:false});
 need(Number.isSafeInteger(index)&&index>=0,'INVALID_ARGUMENTS');need(index<before.totalItems,'CLIP_NOT_FOUND');
 const offset=Math.floor(index/before.size)*before.size;
 await s.page(bank+'.scrollPosition',offset);
 const page=confirmedLauncherWindow(await s.call({op:'launcherItems',valueFreshness:'stableGetters',kind:'clips',...owner,...identity,offset:index,limit:1,expectedCount:before.totalItems}),{...options,items:true,windowOffset:offset,offset:index,limit:1});
 need(page.size===before.size&&page.capacity===before.capacity&&page.totalItems===before.totalItems,'CONCURRENT_CHANGE');
 const path=`cursorTrack.clips.${index-offset}`,scene=await s.read(path+'.sceneIndex'),channel=await s.read('cursorTrack.channelId');
 need(scene.value===index&&channel.value===resolved.id);
 const inspected=await s.call({op:'inspect',path});need(inspected?.success===true,'READBACK_FAILED');
 return {path,context:inspected.data.context,bankWindow:{size:page.size,capacity:page.capacity,totalItems:page.totalItems,offset},projectScope:scope.anchor,preconditions:[
  {path:'cursorTrack.channelId',value:resolved.id,context:channel.context},{path:'cursorTrack.exists',value:true},{path:path+'.sceneIndex',value:index,context:scene.context},{path:path+'.exists',value:true},
  {path:root,value:scope.anchor.projectRootId,observedRevision:scope.anchor.rootRevision},{path:'application.projectName',value:scope.anchor.project,observedRevision:scope.anchor.nameRevision},
  {path:bank+'.itemCount',value:page.totalItems},{path:bank+'.scrollPosition',value:offset}
 ]};
}
