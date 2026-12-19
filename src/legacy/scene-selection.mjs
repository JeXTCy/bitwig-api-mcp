import{DomainError,failure}from'./core.mjs';import{equivalentContent as same}from'./tracks.mjs';import{sceneInventoryScope}from'./scene-inventory-scope.mjs';import{navigationUnknown}from'./navigation-evidence.mjs';
const ok=r=>{if(!r?.success)throw new DomainError(r?.error?.code||'READBACK_FAILED','Scene-Auswahl nicht vollständig bestätigt.',{result:r});return r;};
const metadata=r=>Object.fromEntries(['sceneIndex','name','color','clipCount'].map(k=>[k,r[k]]));
async function observe(c,request){const end=Date.now()+4000;let last;do{await c.scope.check();last=await c.s.call(request);await c.scope.check();if(last.success)return last;if(last.error?.code!=='OBSERVATION_NOT_READY')return ok(last);await new Promise(r=>setTimeout(r,60));}while(Date.now()<end);return ok(last);}
async function selectionWindow(c,request,refreshes){
 const {s}=c;
 let response=await s.call(request);
 if(!response.success&&response.error?.code==='OBSERVATION_NOT_READY'&&request.expectedCount>1){
  await c.scope.check();const alternate=request.expectedOffset===0?1:0;
  await c.page('scenes.scrollPosition',alternate);
  await c.page('scenes.scrollPosition',request.expectedOffset);
  refreshes.push({offset:request.expectedOffset,alternate,reason:'OBSERVATION_NOT_READY'});
  response=await observe(c,request);
 }
 return ok(response).data;
}
export async function getSceneSelection(service,list,context){
 const c=context??await sceneInventoryScope(service,list),{s,identity}=c,before=await c.inventory(),previous=(await s.read('scenes.scrollPosition')).value,items=[],refreshes=[];
 try{
  await c.scope.check();
  for(let offset=0;offset<before.totalItems;offset+=before.bankWindow.size){await c.page('scenes.scrollPosition',offset);const expected=before.items.slice(offset,offset+before.bankWindow.size).map(metadata),page=await selectionWindow(c,{op:'sceneSelectionWindow',...identity,expectedCount:before.totalItems,expectedOffset:offset,expectedItems:expected},refreshes);await c.scope.check();
   if(page.count!==before.totalItems||page.offset!==offset||!same(page.identity,identity)||page.items.length!==expected.length||page.items.some((r,i)=>r.sceneIndex!==expected[i].sceneIndex||typeof r.selected!=='boolean'||!Number.isFinite(r.revision)||r.revision<1))throw new DomainError('OBSERVATION_NOT_READY','Auswahlcallback, Identität oder globales Fenster nicht vollständig bestätigt.');items.push(...page.items.map((r,i)=>({...expected[i],...r})));
  }
  const after=await c.inventory();await c.scope.check();if(after.totalItems!==before.totalItems||!same(after.items.map(metadata),before.items.map(metadata)))throw new DomainError('CONCURRENT_CHANGE','Scene-Struktur oder Metadaten während Auswahl-Inventur geändert.');
 }catch(e){c.stop(e);throw e;}finally{await c.restore(previous);}
 return{success:true,verified:true,complete:true,identity,totalItems:before.totalItems,selectedSceneIndices:items.filter(r=>r.selected).map(r=>r.sceneIndex),scenes:items,observerWindowRefreshes:refreshes,source:'public_scene_selection_callbacks_with_global_paging',snapshot:'time_observed_not_atomic',note:'Alle Scenes mit Auswahlzustand gelesen; keine exklusive Auswahl oder stabile Scene-UUID behauptet.'};
}
export async function selectScene(service,a,list){
 let submitted=false,receipt,c;
 try{
  c=await sceneInventoryScope(service,list);const {s,identity}=c,before=await c.inventory();await c.scope.check();const target=before.items[a.sceneIndex];if(before.totalItems!==a.expectedCount||!target||target.name!==a.expectedName)throw new DomainError('STALE_TARGET','Scene-Anzahl/Index/Name passt nicht zum frischen Vorwert.');
  await c.page('sceneSource.bank.scrollPosition',a.sceneIndex);const binding=ok(await observe(c,{op:'sceneSelectionScope'})).data,scene=binding.scene;
  if(scene.project!==identity.project||scene.projectRootId!==identity.projectRootId||scene.sceneCount!==before.totalItems||scene.offset!==a.sceneIndex||scene.exists!==true||!same(metadata(scene),metadata(target)))throw new DomainError('STALE_TARGET','Separate Scene-Auswahlbank passt nicht zur Inventur.');
  await c.scope.check();submitted=!a.dryRun;receipt=await s.call({op:'selectScene',beforeScene:scene,confirm:a.confirm,dryRun:a.dryRun});submitted=false;if(a.dryRun||receipt.verified!==true)return receipt;
  await c.scope.check();const after=await getSceneSelection(s,list,c);await c.scope.check();if(!after.selectedSceneIndices.includes(a.sceneIndex)||after.totalItems!==before.totalItems||!same(after.scenes.map(metadata),before.items.map(metadata)))throw new DomainError('READBACK_MISMATCH','Unabhängige vollständige Auswahl-Inventur bestätigt die angeforderte Scene nicht.');
  return{...receipt,success:true,verified:true,state:'TARGET_STATE_VERIFIED',identity,sceneIndex:a.sceneIndex,selection:after,verifiedScope:'public_target_selection_callback_and_independent_complete_scene_inventory',newCallbackRequired:receipt.executed===true,note:'Ziel ist ausgewählt; weitere ausgewählte Scenes werden ausdrücklich gemeldet.'};
 }catch(e){c?.stop(e);const unknown=submitted||c&&navigationUnknown(c.s);return{...failure(e),executed:receipt?.executed===true?true:unknown?null:false,executionUnknown:!!unknown,state:unknown?'EXECUTION_UNKNOWN':'READBACK_FAILED',dispatchReceipt:receipt??e.details?.result,noAutomaticRetry:true};}
}
