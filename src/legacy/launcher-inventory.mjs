import {DomainError} from './core.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {confirmedLauncherWindow} from './launcher-window-evidence.mjs';
import {confirmedTrackBankState} from './track-bank-paging.mjs';
const need=(value,code='SNAPSHOT_INCOMPLETE')=>{if(!value)throw new DomainError(code,'Launcher-Inventur, Bankgröße oder Zielbindung nicht vollständig bestätigt.');};
const ok=r=>{if(!r?.success)throw new DomainError(r?.error?.code||r?.state||'READBACK_FAILED','Launcher-Inventur fehlgeschlagen.',{result:r});return r;};
const sameBank=(a,b)=>a.size===b.size&&a.capacity===b.capacity&&a.totalItems===b.totalItems;

export async function listLauncherItems(service,kind,{offset=0,limit=128},identity={}){
 const s=navigationEvidence(service),scope=await inventoryScope(s,s.bridge),nativeIdentity={project:scope.anchor.project,projectRootId:scope.anchor.projectRootId};
 need(['scenes','clips'].includes(kind)&&Number.isSafeInteger(offset)&&offset>=0&&Number.isSafeInteger(limit)&&limit>=0,'INVALID_ARGUMENTS');
 need((!identity.project||identity.project===nativeIdentity.project)&&(!identity.projectRootId||identity.projectRootId===nativeIdentity.projectRootId),'STALE_TARGET');
 const owner=kind==='clips'?{trackId:identity.trackId,trackPath:identity.trackPath||'cursorTrack'}:undefined,bank=owner?owner.trackPath+'.clipLauncherSlotBank':'scenes';
 let trackWindow;
 if(owner?.trackPath.startsWith('tracks.')){
  const receipt=ok(await s.call({op:'tracks'}));trackWindow=confirmedTrackBankState(receipt,'tracks',{items:true,bridge:s.bridge,anchor:scope.anchor});
  need(Array.isArray(receipt.data)&&receipt.data.filter(row=>row.handle===owner.trackPath&&row.id===owner.trackId).length===1,'STALE_TARGET');
 }
 const options={valueFreshness:'stableGetters',kind,bank,owner,trackWindow,anchor:scope.anchor,bridge:s.bridge};
 const metadata=async()=>confirmedLauncherWindow(ok(await s.call({op:'launcherWindow',valueFreshness:'stableGetters',kind,...owner,...nativeIdentity})),{...options,items:false});
 await scope.check();const before=await metadata(),count=before.totalItems,end=Math.min(count,offset+limit),items=[],windows=[];let stopRestore=false;
 try{
  for(let start=before.size>0?Math.floor(offset/before.size)*before.size:0;start<end;start+=before.size){
   await scope.check();await s.page(bank+'.scrollPosition',start);await scope.check();
   const first=Math.max(offset,start),size=Math.min(end,start+before.size)-first;
   const receipt=ok(await s.call({op:'launcherItems',valueFreshness:'stableGetters',kind,...owner,...nativeIdentity,offset:first,limit:size,expectedCount:count}));
   const page=confirmedLauncherWindow(receipt,{...options,items:true,windowOffset:start,offset:first,limit:size});
   need(sameBank(before,page),'CONCURRENT_CHANGE');await scope.check();items.push(...page.items);
   windows.push({offset:start,first,returned:page.items.length,context:page.context,sampleTicks:receipt.samples.map(sample=>sample.sampleTick)});
  }
  await scope.check();need(sameBank(before,await metadata()),'CONCURRENT_CHANGE');
 }catch(error){if(['STALE_TARGET','GUARD_READ_UNKNOWN','CONCURRENT_CHANGE'].includes(error.code))stopRestore=true;throw error;}
 finally{
  if(!navigationUnknown(s)&&!scope.lost&&!stopRestore){
   await scope.check();const current=await metadata();need(sameBank(before,current),'CONCURRENT_CHANGE');
   await s.page(bank+'.scrollPosition',before.offset);await scope.check();const restored=await metadata();
   need(sameBank(before,restored)&&restored.offset===before.offset,'CONCURRENT_CHANGE');
  }
 }
 need(items.length===Math.max(0,end-offset));
 return {success:true,verified:true,...identity,items,totalItems:count,offset,returned:items.length,complete:offset===0&&end===count,bankWindow:{size:before.size,capacity:before.capacity},projectScope:scope.anchor,windows,atomic:false,note:'Zeitlich nacheinander beobachtete Zustände; kein atomarer Gesamtprojekt-Snapshot.'};
}
