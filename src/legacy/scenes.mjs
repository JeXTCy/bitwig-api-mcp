import {DomainError,failure} from './core.mjs';
import {checkProject} from './project-identity.mjs';
import {sceneInventoryScope} from './scene-inventory-scope.mjs';
import {navigationUnknown} from './navigation-evidence.mjs';

const fields=['name','color','clipCount'];
const stableScene=s=>Object.fromEntries(fields.map(k=>[k,s[k]]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const matches=(a,b)=>same(a.map(stableScene),b.map(stableScene));

async function binding(c,index,before){
 const {s}=c;
 if(index<0||index>=before.totalItems)throw new DomainError('SCENE_NOT_FOUND','Globale Szene fehlt.');
 const offset=Math.floor(index/before.bankWindow.size)*before.bankWindow.size;await c.page('scenes.scrollPosition',offset);
 const path='scenes.'+(index-offset),conditions=[];
 for(const [key,value]of [['exists',true],['sceneIndex',index],...fields.map(k=>[k,before.items[index][k]])]){
  const r=await s.read(path+'.'+key);
  if(!same(r.value,value))throw new DomainError('STALE_TARGET','Scene-Fenster stimmt nicht mit vollständiger Inventur überein.');
  conditions.push({path:path+'.'+key,value,context:r.context});
 }
 return {path,conditions};
}
async function later(c,accept){
 const deadline=Date.now()+4000;let last;
 do{
  await c.scope.check();
  try{last=await c.inventory();await c.scope.check();if(accept(last))return {matched:true,inventory:last};}catch(e){if(e.code!=='SNAPSHOT_INCOMPLETE')throw e;}
  await new Promise(r=>setTimeout(r,80));
 }while(Date.now()<deadline);
 return {matched:false,inventory:last};
}
export async function mutateScene(service,a,list){
 const c=await sceneInventoryScope(service,list),{s,identity:project}=c;if(a.projectIdentity)await checkProject(s,a.projectIdentity);
 const before=await c.inventory();await c.scope.check();
 if(before.totalItems!==a.expectedCount)throw new DomainError('STALE_TARGET','Erwartete Scene-Anzahl stimmt nicht.');
 const previousScroll=(await s.read('scenes.scrollPosition')).value;
 let target,command;
 try{
  if(a.action!=='create'){
   target=before.items[a.sceneIndex];if(!target)throw new DomainError('SCENE_NOT_FOUND','Szene fehlt.');
   if(target.name!==a.expectedName)throw new DomainError('STALE_TARGET','Erwarteter Scene-Name stimmt nicht.');
   if(a.action==='delete'&&(await s.read('transport.isPlaying')).value!==false)throw new DomainError('TRANSPORT_ACTIVE','Scene-Löschen verlangt gestoppten Transport.');
   if(a.action==='delete'&&target.clipCount!==0&&!a.allowContentDeletion)throw new DomainError('SCENE_CONTAINS_CLIPS','Scene-Löschen würde Clips auf mehreren Tracks löschen; allowContentDeletion erforderlich.');
  }
  const b=a.action==='create'?null:await binding(c,a.sceneIndex,before);
  await c.scope.check();
  const request={op:'sceneMutation',action:a.action,...project,expectedCount:before.totalItems,path:b?.path,sceneIndex:a.sceneIndex,confirm:a.confirm,dryRun:a.dryRun,newName:a.newName,color:a.color,allowContentDeletion:a.allowContentDeletion,preconditions:[{path:'application.projectName',value:project.project},{path:'project.getRootTrackGroup.channelId',value:project.projectRootId},{path:'project.getRootTrackGroup.exists',value:true},{path:'scenes.itemCount',value:before.totalItems},...(a.action==='delete'?[{path:'transport.isPlaying',value:false}]:[]),...(b?.conditions||[])]};
  command=await s.call(request);
  if(a.dryRun||command.executed!==true)return command;
  const accept=r=>{
   if(a.action==='create')return r.totalItems===before.totalItems+1&&matches(r.items.slice(0,-1),before.items)&&r.items.at(-1).clipCount===0;
   if(a.action==='delete')return r.totalItems===before.totalItems-1&&matches(r.items,before.items.filter((_,i)=>i!==a.sceneIndex));
   if(r.totalItems!==before.totalItems||!matches(r.items.filter((_,i)=>i!==a.sceneIndex),before.items.filter((_,i)=>i!==a.sceneIndex)))return false;
   const expected={...stableScene(target),[a.action==='rename'?'name':'color']:a.action==='rename'?a.newName:a.color},actual=stableScene(r.items[a.sceneIndex]);
   if(a.action==='color'){if(!same(actual.name,expected.name)||actual.clipCount!==expected.clipCount)return false;return actual.color.every((v,i)=>Math.abs(v-expected.color[i])<=1e-6);}
   return same(actual,expected);
  };
  const readback=await later(c,accept),scene=a.action==='create'?readback.inventory?.items.at(-1):readback.inventory?.items[a.sceneIndex];
  return {...command,projectIdentity:project,success:readback.matched,verified:readback.matched,state:readback.matched?'TARGET_STATE_VERIFIED':'READBACK_MISMATCH',previousCount:before.totalItems,actualCount:readback.inventory?.totalItems,scene:a.action==='delete'?null:scene,deletedScene:a.action==='delete'?target:undefined,verifiedScope:'complete_scene_metadata_inventory_difference',contentVerified:false,identityStability:'global_index_and_observed_metadata; resolve again after structural changes',...(readback.matched?{}:{error:{code:'READBACK_MISMATCH',message:'Scene-Inventur bestätigt Wirkung nicht innerhalb der Frist; Mutation nicht wiederholen.'}})};
 }catch(e){c.stop(e);if(command?.executed===true)return {...failure(e),executed:true,verified:false,state:'READBACK_FAILED',projectIdentity:project,dispatchReceipt:command,noAutomaticRetry:true};if(navigationUnknown(s))return {...failure(e),executed:null,executionUnknown:true,state:'EXECUTION_UNKNOWN',dispatchReceipt:e.details?.result,noAutomaticRetry:true};throw e;
 }finally{
   try{await c.restore(previousScroll);}
   catch(e){
    if(command)return {...failure(e),executed:command.executed??null,executionUnknown:command.executed==null,verified:false,state:'VIEWPORT_RESTORE_FAILED',projectIdentity:project,dispatchReceipt:command,viewportRestoreFailed:true,noAutomaticRetry:true};
    throw e;
   }
 }
}
