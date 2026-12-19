import test from'node:test';import assert from'node:assert/strict';import{z}from'zod';import{definitions}from'../src/server.mjs';import{getSceneSelection,selectScene}from'../src/legacy/scene-selection.mjs';import{DomainError}from'../src/legacy/core.mjs';import{syntheticLauncherReceipt}from'./fixtures/launcher-inventory-protocol.mjs';import{connectOfflineMcpClient}from'./fixtures/offline-mcp-client.mjs';
function fixture({wrongOwner=false,wrongBinding=false,missing=false,unknown=false,mismatch=false,foreignAfter=false,alreadySelected=false}={}){
 const scenes=Array.from({length:35},(_,sceneIndex)=>({sceneIndex,name:'Scene '+sceneIndex,color:[1,0,0,1],clipCount:0})),selected=new Set(alreadySelected?[17,34]:[34]),commands=[];let offset=5,source=0,dispatched=false,forcedForeignRoot=false;
 const rootId=()=>foreignAfter&&dispatched||forcedForeignRoot?'foreign-root':'root',identity=()=>({project:'New 1',projectRootId:rootId()}),nativeScope={project:'New 1',projectRootId:'root',buildId:'c'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'},projectScope={projectRootId:'root',rootRevision:1,project:'New 1',nameRevision:1,extension:{instance:nativeScope.extensionInstanceId,build:nativeScope.buildId}},bridge={connected:true,compatible:true,connectionGeneration:1,scopeGeneration:0,state:{extensionInstanceId:nativeScope.extensionInstanceId,buildId:nativeScope.buildId}},s={commands,bridge,get offset(){return offset;},async read(p){const currentRoot=rootId(),values={'project.getRootTrackGroup.channelId':currentRoot,'application.projectName':'New 1','project.getRootTrackGroup.exists':true};return{value:p==='scenes.itemCount'?scenes.length:p==='scenes.scrollPosition'?offset:values[p],observedRevision:p==='project.getRootTrackGroup.channelId'&&currentRoot!=='root'?2:1};},async page(p,n){if(p==='scenes.scrollPosition')offset=n;else source=n;commands.push({op:'page',path:p,value:n});},async call(r){if(r.op==='projectIdentity')return{success:true,data:identity()};commands.push(r);if(r.op==='launcherWindow'||r.op==='launcherItems'){const pageOffset=r.offset??offset,items=r.op==='launcherItems'?structuredClone(scenes.slice(pageOffset,pageOffset+r.limit)):[];return syntheticLauncherReceipt(nativeScope,{kind:'scenes',size:16,count:scenes.length,offset:pageOffset,items,itemsIncluded:r.op==='launcherItems',valueFreshness:r.valueFreshness});}if(r.op==='sceneSelectionScope')return{success:true,data:{scene:{...identity(),sceneCount:scenes.length,offset:source,exists:true,...scenes[wrongBinding?1:source]},observation:{selected:selected.has(source),revision:1}}};
  if(r.op==='selectScene'){if(unknown)throw new DomainError('EXTENSION_NOT_CONNECTED','Disconnected');if(r.dryRun)return{success:true,verified:false,executed:false,state:'DRY_RUN'};const changed=!selected.has(source);dispatched=true;if(!mismatch)selected.add(source);return{success:true,verified:true,executed:changed};}
  if(r.op==='sceneSelectionWindow')return{success:true,executed:false,executionUnknown:false,data:{count:scenes.length,offset,identity:identity(),items:scenes.slice(offset,offset+16).map((r,i)=>({sceneIndex:wrongOwner?0:r.sceneIndex,selected:selected.has(r.sceneIndex),revision:missing?0:dispatched?2:1}))}};
  throw Error('Unexpected operation '+r.op);
 }},list=async()=>({success:true,verified:true,complete:true,totalItems:scenes.length,bankWindow:{size:16,capacity:64},projectScope,items:structuredClone(scenes)});return{s,list,scenes,commands,setForeignRoot(){forcedForeignRoot=true;}};
}
const a={sceneIndex:17,expectedName:'Scene 17',expectedCount:35,confirm:true,dryRun:false};
test('scene selection reads all global windows, exact metadata, actual callbacks and restores viewport',async()=>{const f=fixture(),r=await getSceneSelection(f.s,f.list);assert.equal(r.verified,true);assert.equal(r.scenes.length,35);assert.deepEqual(r.selectedSceneIndices,[34]);assert.equal(f.s.offset,5);assert.deepEqual(f.commands.filter(r=>r.op==='sceneSelectionWindow').map(r=>r.expectedOffset),[0,16,32]);assert.equal(f.commands.find(r=>r.expectedOffset===16).expectedItems[1].sceneIndex,17);});
test('scene selection rejects wrong global owners or absent callback revisions',async()=>{for(const options of [{wrongOwner:true},{missing:true}]){const f=fixture(options);await assert.rejects(getSceneSelection(f.s,f.list),e=>e.code==='OBSERVATION_NOT_READY');assert.equal(f.s.offset,5);}});
test('scene selection performs one scoped dispatch and independently confirms target and other selected scenes',async()=>{const f=fixture(),r=await selectScene(f.s,a,f.list);assert.equal(r.verified,true);assert.equal(r.executed,true);assert.deepEqual(r.selection.selectedSceneIndices,[17,34]);const commands=f.commands.filter(r=>r.op==='selectScene');assert.equal(commands.length,1);assert.equal(commands[0].beforeScene.projectRootId,'root');assert.equal(commands[0].beforeScene.sceneIndex,17);});
test('scene stale index/name/count or mismatching private bank never selects',async()=>{for(const change of [{expectedName:'Old'},{expectedCount:34},{sceneIndex:35},{wrongBinding:true}]){const f=fixture(change),r=await selectScene(f.s,{...a,...change},f.list);assert.equal(r.verified,false);assert.equal(r.executed,false);assert.equal(r.error.code,'STALE_TARGET');assert.ok(!f.commands.some(r=>r.op==='selectScene'));}});
test('scene dry run preserves selection and uncertain dispatch is never retried',async()=>{const f=fixture(),dry=await selectScene(f.s,{...a,dryRun:true},f.list);assert.equal(dry.executed,false);assert.equal(dry.verified,false);assert.deepEqual((await getSceneSelection(f.s,f.list)).selectedSceneIndices,[34]);const lost=fixture({unknown:true}),r=await selectScene(lost.s,a,lost.list);assert.equal(r.executed,null);assert.equal(r.executionUnknown,true);assert.equal(lost.commands.filter(r=>r.op==='selectScene').length,1);});
test('scene independent mismatch or equal-name project change retains executed receipt and no foreign restore',async()=>{for(const options of [{mismatch:true},{foreignAfter:true}]){const f=fixture(options),r=await selectScene(f.s,a,f.list);assert.equal(r.verified,false);assert.equal(r.executed,true);assert.equal(r.dispatchReceipt.executed,true);assert.ok(['READBACK_MISMATCH','STALE_TARGET'].includes(r.error.code));assert.equal(f.commands.filter(r=>r.op==='selectScene').length,1);}});

test('already selected scene reports no dispatch and no new callback requirement',async()=>{const f=fixture({alreadySelected:true}),r=await selectScene(f.s,a,f.list);assert.equal(r.verified,true);assert.equal(r.executed,false);assert.equal(r.newCallbackRequired,false);assert.equal(r.verifiedScope,'public_target_selection_callback_and_independent_complete_scene_inventory');});

test('missing callback after automatic structural scroll refreshes only the observed window and never selects',async()=>{const f=fixture(),original=f.s.call;let first=true;f.s.call=async r=>{if(r.op==='sceneSelectionWindow'&&first){first=false;return{success:false,executed:false,executionUnknown:false,error:{code:'OBSERVATION_NOT_READY'}};}return original(r);};const r=await getSceneSelection(f.s,f.list);assert.equal(r.verified,true);assert.deepEqual(r.observerWindowRefreshes,[{offset:0,alternate:1,reason:'OBSERVATION_NOT_READY'}]);assert.deepEqual(r.selectedSceneIndices,[34]);assert.equal(f.s.offset,5);assert.equal(f.commands.filter(r=>r.op==='selectScene').length,0);assert.deepEqual(f.commands.filter(r=>r.op==='page').slice(0,3).map(r=>r.value),[0,1,0]);});

test('observer refresh does not retry stale guards or navigate after a project change',async()=>{for(const code of ['STALE_TARGET','OBSERVATION_NOT_READY']){const f=fixture(),original=f.s.call;f.s.call=async r=>{if(r.op==='sceneSelectionWindow'){f.setForeignRoot();return{success:false,executed:false,executionUnknown:false,error:{code}};}return original(r);};await assert.rejects(getSceneSelection(f.s,f.list),e=>e.code==='STALE_TARGET');assert.deepEqual(f.s.commands.filter(r=>r.op==='page').map(r=>r.value),[0]);assert.ok(!f.s.commands.some(r=>r.op==='selectScene'));}});

test('MCP scene-selection handlers use the native launcher inventory and independently verify selection',async()=>{
 const getTool=definitions.find(item=>item.name==='bitwig_get_scene_selection');assert.ok(getTool);
 const getFixture=fixture(),inventory=await getTool.handler(getFixture.s,{});
 assert.equal(inventory.success,true);assert.equal(inventory.verified,true);assert.equal(inventory.totalItems,35);assert.deepEqual(inventory.selectedSceneIndices,[34]);
 assert.equal(getFixture.s.offset,5);assert.ok(getFixture.commands.some(command=>command.op==='launcherItems'&&command.kind==='scenes'));

 const selectTool=definitions.find(item=>item.name==='bitwig_select_scene');assert.ok(selectTool);
 const args=z.object(selectTool.schema).strict().parse(a),selectFixture=fixture(),selected=await selectTool.handler(selectFixture.s,args);
 assert.equal(selected.success,true);assert.equal(selected.verified,true);assert.equal(selected.executed,true);
 assert.deepEqual(selected.selection.selectedSceneIndices,[17,34]);
 assert.equal(selectFixture.commands.filter(command=>command.op==='selectScene').length,1);
 assert.ok(selectFixture.commands.some(command=>command.op==='launcherItems'&&command.kind==='scenes'));
});

test('scene-selection tools pass through the registered MCP SDK client',async()=>{
 const f=fixture(),session=await connectOfflineMcpClient(f.s);
 try{
  const getResponse=await session.client.callTool({name:'bitwig_get_scene_selection',arguments:{}});
  assert.notEqual(getResponse.isError,true);
  const inventory=getResponse.structuredContent;
  assert.equal(inventory.success,true);assert.equal(inventory.verified,true);assert.equal(inventory.totalItems,35);
  assert.deepEqual(inventory.selectedSceneIndices,[34]);assert.equal(f.s.offset,5);

  const selectTool=definitions.find(item=>item.name==='bitwig_select_scene');
  const args=z.object(selectTool.schema).strict().parse(a);
  const selectResponse=await session.client.callTool({name:'bitwig_select_scene',arguments:args});
  assert.notEqual(selectResponse.isError,true);
  const selected=selectResponse.structuredContent;
  assert.equal(selected.success,true);assert.equal(selected.verified,true);assert.equal(selected.executed,true);
  assert.deepEqual(selected.selection.selectedSceneIndices,[17,34]);
  assert.equal(f.commands.filter(command=>command.op==='selectScene').length,1);
  assert.ok(f.commands.some(command=>command.op==='launcherItems'&&command.kind==='scenes'));
 }finally{await session.close();}
});
