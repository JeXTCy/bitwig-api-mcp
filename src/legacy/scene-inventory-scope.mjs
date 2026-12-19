import {DomainError} from './core.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {restorePage} from './paging.mjs';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function sceneInventoryScope(service,list){
 const s=navigationEvidence(service),scope=await inventoryScope(s,s.bridge),identity={project:scope.anchor.project,projectRootId:scope.anchor.projectRootId};let bounds,terminal=false;
 const stop=error=>{if(['STALE_TARGET','CONCURRENT_CHANGE','GUARD_READ_UNKNOWN'].includes(error.code))terminal=true;};
 async function inventory(){
  await scope.check();const count=(await s.read('scenes.itemCount')).value,r=await list(s,{offset:0,limit:count});await scope.check();
  if(!r?.success)throw new DomainError(r?.error?.code||'READBACK_FAILED','Scene-Inventur fehlgeschlagen.',{result:r});
  const b=r.bankWindow;
  if(!r.verified||!r.complete||r.totalItems!==count||r.items.length!==count||!same(r.projectScope,scope.anchor)||!Number.isSafeInteger(b?.size)||!Number.isSafeInteger(b?.capacity)||b.size<0||b.size>16||b.size>b.capacity||b.capacity>256||count>0&&b.size===0||r.items.some((row,i)=>row.sceneIndex!==i))throw new DomainError('SNAPSHOT_INCOMPLETE','Bestätigte vollständige Scene-Inventur samt tatsächlicher Bankgröße und Projektscope erforderlich.');
  if(bounds&&!same(bounds,b))throw new DomainError('CONCURRENT_CHANGE','Scene-Bankgröße während Operation geändert.');bounds={...b};return r;
 }
 async function page(path,offset){await scope.check();await s.page(path,offset);await scope.check();}
 async function restore(previous){
  if(terminal||scope.lost||navigationUnknown(s))return;
  await scope.check();const restored=await restorePage(p=>s.read(p),(p,v)=>page(p,v),'scenes',previous);await scope.check();
  if((await s.read('scenes.scrollPosition')).value!==restored.actual)throw new DomainError('VIEWPORT_RESTORE_FAILED','Scene-Viewport unabhängig nicht bestätigt.');
 }
 return {s,scope,identity,inventory,page,restore,stop};
}
