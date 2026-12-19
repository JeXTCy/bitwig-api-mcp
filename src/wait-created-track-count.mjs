import {isDeepStrictEqual} from 'node:util';
import {DomainError} from './legacy/core.mjs';
import {inventoryScope} from './legacy/inventory-scope.mjs';

// Poll only successful public scalar getters before the first structural bank
// read. No retry of an error, failed bank operation, mutation or lost scope.
export async function waitCreatedTrackCount(s,before,{timeoutMs=4000,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}) {
 const fail=(code,message)=>{throw new DomainError(code,message);};
 if(!Number.isSafeInteger(before?.bankItemCount)||before.bankItemCount<0||!before.projectScope)fail('SNAPSHOT_INCOMPLETE','Bestätigter Vorzustand der Trackbank fehlt.');
 const expected=before.bankItemCount+1,deadline=now()+timeoutMs;
 const generation=s.bridge?.connectionGeneration,scopeGeneration=s.bridge?.scopeGeneration;
 if(!Number.isSafeInteger(generation)||generation<1||!Number.isSafeInteger(scopeGeneration)||scopeGeneration<0)fail('STALE_TARGET','Bestätigte Lifecycle-Generation fehlt.');
 const live=()=>{if(s.bridge?.connected!==true||s.bridge?.compatible!==true||s.bridge.connectionGeneration!==generation||s.bridge.scopeGeneration!==scopeGeneration)fail('STALE_TARGET','Verbindung oder Lifecycle während der Strukturwarteprüfung geändert.');};
 live();const scope=await inventoryScope(s,s.bridge);
 if(!isDeepStrictEqual(scope.anchor,before.projectScope))fail('STALE_TARGET','Ursprüngliche Projektbindung während Track-Erstellung geändert.');
 let previous=null,passes=0;
 do{
  live();await scope.check();live();
  const r=await s.read('tracks.itemCount');
  if(r?.success!==true||r.verified!==true||!Number.isSafeInteger(r.value)||r.value<0||!Number.isSafeInteger(r.observedRevision)||r.observedRevision<1)fail('READBACK_FAILED','Öffentlicher Trackanzahl-Getter ist nicht bestätigt.');
  live();await scope.check();live();
  if(r.value!==before.bankItemCount&&r.value!==expected)fail('CONCURRENT_CHANGE','Trackanzahl weicht vom bestätigten Vorzustand und dem einzelnen neuen Track ab.');
  if(r.value===expected){passes=previous?.value===r.value&&previous.revision===r.observedRevision?passes+1:1;previous={value:r.value,revision:r.observedRevision};}
  else {passes=0;previous=null;}
  if(now()>deadline)break;
  if(passes>=2)return {expectedCount:expected,matchingGetterSamples:passes,mutationRetried:false,bankReadPerformed:false};
  if(now()>=deadline)break;
  await sleep(80);
 }while(now()<=deadline);
 fail('READBACK_TIMEOUT','Erwartete Trackanzahl nicht zweimal stabil bestätigt. Erstellungsbefehl nicht wiederholen.');
}
