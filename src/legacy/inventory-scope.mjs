import {DomainError} from './core.mjs';
import {AsyncLocalStorage} from 'node:async_hooks';
const root='project.getRootTrackGroup.channelId';
const extension=b=>typeof b?.state?.extensionInstanceId==='string'&&typeof b?.state?.buildId==='string'?{instance:b.state.extensionInstanceId,build:b.state.buildId}:null;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const inheritedScopes=new AsyncLocalStorage();
function invalidateInherited(bridge){
 for(let parent=inheritedScopes.getStore();parent;parent=parent.parent){
  if(parent.bridge===bridge)parent.invalidate();
 }
}
function checkInherited(bridge,snapshot){
 for(let parent=inheritedScopes.getStore();parent;parent=parent.parent){
  if(parent.bridge!==bridge)continue;
  if(parent.lost()){
   invalidateInherited(bridge);
   throw new DomainError('STALE_TARGET','Verlorene übergeordnete Projektbindung darf nicht neu verankert werden.');
  }
  if(snapshot&&!equal(parent.anchor,snapshot)){
   invalidateInherited(bridge);
   throw new DomainError('STALE_TARGET','Untergeordnete Inventur stimmt nicht mit der ursprünglichen Projektbindung überein.');
  }
 }
}
// Sampled public project scope, not an atomic project snapshot. Revisions detect
// same-text root ABA; connection/instance metadata is verified only when present.
export async function inventoryScope(nav,bridge){
 let lost=false;
 const invalidate=()=>{lost=true;invalidateInherited(bridge);};
 const requireLive=()=>{if(lost){invalidate();throw new DomainError('STALE_TARGET','Verlorene Inventurbindung darf nicht wiederverwendet werden.');}};
 async function sample(){
  try{
  checkInherited(bridge);
  const before=extension(bridge),first=await nav.read(root),name=await nav.read('application.projectName'),exists=await nav.read('project.getRootTrackGroup.exists'),last=await nav.read(root);
  if(!equal(before,extension(bridge))||first.value!==last.value||first.observedRevision!==last.observedRevision)throw new DomainError('STALE_TARGET','Projekt-/Extensionbindung während Scope-Abfrage geändert.');
  if(exists.value!==true||typeof first.value!=='string'||!first.value||typeof name.value!=='string'||!name.value||![first.observedRevision,name.observedRevision].every(n=>Number.isSafeInteger(n)&&n>0))throw new DomainError('PROJECT_NOT_READY','Beobachtete Projektidentität ist nicht bereit.');
  const snapshot={projectRootId:first.value,rootRevision:first.observedRevision,project:name.value,nameRevision:name.observedRevision,extension:before};
  checkInherited(bridge,snapshot);return snapshot;
  }catch(error){
   // Sampling failure is terminal for this request's matching connection,
   // including interrupted reads before a complete child anchor exists.
   invalidate();throw error;
  }
 }
 const anchor=await sample();
 return{anchor,get lost(){return lost;},run(operation){
  requireLive();
  try{checkInherited(bridge,anchor);}catch(error){invalidate();throw error;}
  // Request-local inheritance closes child re-anchoring; individual native
  // project/context guards are still required. This is not an atomic snapshot.
  return inheritedScopes.run({bridge,anchor,parent:inheritedScopes.getStore(),lost:()=>lost,invalidate:()=>{lost=true;}},operation);
 },async check(){requireLive();try{if(!equal(anchor,await sample()))throw new DomainError('STALE_TARGET','Projekt-/Extensionbindung während Inventur geändert.');}catch(e){invalidate();throw e;}}};
}
