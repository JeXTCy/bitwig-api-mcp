import test from'node:test';import assert from'node:assert/strict';import{z}from'zod';import{definitions}from'../src/server.mjs';import{syntheticLauncherReceipt}from'./fixtures/launcher-inventory-protocol.mjs';import{mutateSceneStructure,scenePermutation}from'../src/legacy/scene-structure.mjs';import{connectOfflineMcpClient}from'./fixtures/offline-mcp-client.mjs';
function fixture({unknown=false,mismatch=false,partial=false,creationUnknown=false}={}){
 let scenes=Array.from({length:35},(_,sceneIndex)=>({sceneIndex,name:'Scene '+sceneIndex,color:[1,0,0,1],clipCount:1})),clips=scenes.map(s=>({sceneIndex:s.sceneIndex,name:'Clip '+s.sceneIndex,color:[1,0,0,1],hasContent:true,isSelected:false,isPlaying:false,isRecording:false,isPlaybackQueued:false,isRecordingQueued:false,isStopQueued:false}));
 const scopes={},commands=[],s={async read(p){return{value:p==='application.projectName'?'New 1':p==='transport.isPlaying'?false:p==='scenes.itemCount'?scenes.length:undefined};},async listTracks(){return{tracks:[{id:'one'}],master:{id:'master'}};},async page(p,index){scopes[p.split('.')[0]]=index;},async call(r){if(r.op==='projectIdentity')return {success:true,data:{project:'New 1',projectRootId:'master'}};if(r.op==='sceneScopeState'){const i=scopes[r.scope];return{success:true,data:{project:'New 1',projectRootId:'master',sceneCount:scenes.length,offset:i,exists:true,...scenes[i]}};}commands.push(r);if(r.op==='validateSceneAppend')return{success:true,verified:false,executed:false,state:'DRY_RUN'};if(unknown)throw Error('Network interrupted');const from=r.beforeSource.sceneIndex,to=r.beforeTarget.sceneIndex;assert.equal(scenes[to].clipCount,0);scenes[to]={...scenes[from],sceneIndex:to};clips[to]={...clips[from],sceneIndex:to};if(r.action==='move'){scenes[from].clipCount=0;clips[from]={...clips[from],hasContent:false,color:null,name:''};}if(mismatch)clips[0].name='Unexpected clip';return{success:false,verified:false,executed:true,state:'COMMAND_EXECUTED'};}};
 const list=async(_s,a)=>{assert.equal(a.limit,scenes.length);return{success:true,complete:!partial,totalItems:scenes.length,items:structuredClone(scenes)};},listClips=async()=>({success:true,complete:true,totalItems:clips.length,items:structuredClone(clips)}),mutation=async(_s,r)=>{commands.push({op:'sceneMutation',...r});if(r.action==='create'){if(creationUnknown)throw Error('Lost create response');const index=scenes.length;scenes.push({sceneIndex:index,name:'New Scene',color:[0,0,0,1],clipCount:0});clips.push({sceneIndex:index,name:'',color:null,hasContent:false,isSelected:false,isPlaying:false,isRecording:false,isPlaybackQueued:false,isRecordingQueued:false,isStopQueued:false});return{success:true,verified:true,executed:true,scene:scenes[index]};}assert.equal(scenes[r.sceneIndex].clipCount,0);scenes.splice(r.sceneIndex,1);clips.splice(r.sceneIndex,1);scenes.forEach((r,i)=>r.sceneIndex=i);clips.forEach((r,i)=>r.sceneIndex=i);return{success:true,verified:true,executed:true};};
 return{s,list,listClips,mutation,commands,clips};
}
function attachToolLauncherProtocol(f){
 f.scenes??=Array.from({length:f.clips.length},(_,sceneIndex)=>({sceneIndex,name:'Scene '+sceneIndex,color:[1,0,0,1],clipCount:f.clips[sceneIndex].hasContent?1:0}));
 const nativeScope={project:'New 1',projectRootId:'master',buildId:'c'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'},offsets=new Map(),basePage=f.s.page.bind(f.s),baseCall=f.s.call.bind(f.s);
 f.s.bridge={connected:true,compatible:true,connectionGeneration:1,scopeGeneration:0,state:{extensionInstanceId:nativeScope.extensionInstanceId,buildId:nativeScope.buildId}};
 f.s.read=async path=>{
  if(path==='project.getRootTrackGroup.channelId')return{value:nativeScope.projectRootId,observedRevision:1};
  if(path==='project.getRootTrackGroup.exists')return{value:true,observedRevision:1};
  if(path==='application.projectName')return{value:nativeScope.project,observedRevision:1};
  if(path==='scenes.itemCount')return{value:f.scenes.length,observedRevision:1};
  if(path==='transport.isPlaying')return{value:false,observedRevision:1};
  if(path==='cursorTrack.channelId')return{value:'one',observedRevision:1};
  if(path==='cursorTrack.exists')return{value:true,observedRevision:1};
  if(path==='cursorTrack.clipLauncherSlotBank.itemCount')return{value:f.clips.length,observedRevision:1};
  if(path.endsWith('.scrollPosition'))return{value:offsets.get(path.slice(0,-'.scrollPosition'.length))??0,observedRevision:1};
  throw new Error('Unexpected scene-structure tool read '+path);
 };
 f.s.page=async(path,index)=>{offsets.set(path.slice(0,-'.scrollPosition'.length),index);return basePage(path,index);};
 f.s.listTracks=async()=>({success:true,verified:true,tracks:[{id:'one',index:0,bankIndex:0,name:'Track One',type:'Instrument'}],master:{id:'master',name:'Master',type:'Master'},count:1,bankItemCount:2,projectScope:{project:'New 1',projectRootId:'master',rootRevision:1,nameRevision:1,extension:{instance:nativeScope.extensionInstanceId,build:nativeScope.buildId}}});
 f.s.track=async({id})=>({id,handle:'cursorTrack',name:'Track One',type:'Instrument'});
 f.s.call=async request=>{
  if(request.op==='launcherWindow'||request.op==='launcherItems'){
   const bank=request.kind==='scenes'?'scenes':request.trackPath+'.clipLauncherSlotBank',rows=request.kind==='scenes'?f.scenes:f.clips,count=rows.length,offset=request.offset??offsets.get(bank)??0,items=request.op==='launcherItems'?structuredClone(rows.slice(offset,offset+request.limit)):[];
   f.commands.push(request);
   return syntheticLauncherReceipt(nativeScope,{kind:request.kind,trackPath:request.trackPath,trackId:request.trackId,size:16,count,offset,items,itemsIncluded:request.op==='launcherItems',valueFreshness:request.valueFreshness});
  }
  if(request.op==='sceneMutation'){
   f.commands.push(request);assert.equal(request.action,'create');assert.equal(request.expectedCount,f.scenes.length);assert.equal(request.project,nativeScope.project);assert.equal(request.projectRootId,nativeScope.projectRootId);
   const sceneIndex=f.scenes.length,scene={sceneIndex,name:'New Scene',color:[0,0,0,1],clipCount:0};f.scenes.push(scene);f.clips.push({sceneIndex,name:'',color:null,hasContent:false,isSelected:false,isPlaying:false,isRecording:false,isPlaybackQueued:false,isRecordingQueued:false,isStopQueued:false});
   return{success:true,verified:true,executed:true,scene};
  }
  return baseCall(request);
 };
 return f.s;
}
const options={sceneIndex:17,expectedName:'Scene 17',expectedCount:35,action:'move',confirm:true,dryRun:false};const run=(f,a=options)=>mutateSceneStructure(f.s,a,f.list,f.listClips,f.mutation,{timeoutMs:0});
test('scene move to end verifies empty source before deletion and the complete final permutation',async()=>{const f=fixture(),r=await run(f);assert.equal(r.verified,true);assert.equal(r.destinationIndex,34);assert.equal(r.scene.name,'Scene 17');assert.equal(r.actualCount,35);assert.equal(r.contentVerified,false);assert.deepEqual(f.commands.map(c=>c.op),['sceneMutation','mutateSceneStructure','sceneMutation']);assert.equal(f.commands[1].beforeSource.offset,17);assert.equal(f.commands[1].beforeTarget.offset,35);assert.equal(f.commands[2].allowContentDeletion,false);});
test('scene duplicate explicitly appends empty scene before copying and preserves all original rows',async()=>{const f=fixture(),r=await run(f,{...options,action:'copy'});assert.equal(r.verified,true);assert.equal(r.destinationIndex,35);assert.equal(r.actualCount,36);assert.equal(r.order[17],17);assert.equal(r.order[35],17);assert.equal(f.commands.length,2);assert.equal(f.commands[0].action,'create');assert.equal(f.commands[1].beforeTarget.clipCount,0);});
test('scene end permutation preserves all unrelated global indices and order',()=>{assert.deepEqual(scenePermutation(5,1,'move'),[0,2,3,4,1]);assert.deepEqual(scenePermutation(5,1,'copy'),[0,1,2,3,4,1]);});
test('scene stale names/count and last-scene move fail before any project mutation',async()=>{for(const a of [{expectedCount:36},{expectedName:'Wrong'},{sceneIndex:34,expectedName:'Scene 34'}]){const f=fixture(),r=await run(f,{...options,...a});assert.equal(r.success,false);assert.equal(r.executed,false);assert.equal(f.commands.length,0);}});
test('scene append refuses active, queued or unknown activity and incomplete inventory',async()=>{for(const value of [true,undefined])for(const key of ['isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued']){const f=fixture();f.clips[0][key]=value;const r=await run(f);assert.equal(r.error.code,'CLIP_ACTIVE');assert.equal(f.commands.length,0);}const f=fixture({partial:true}),r=await run(f);assert.equal(r.error.code,'SNAPSHOT_INCOMPLETE');assert.equal(f.commands.length,0);});
test('scene dry run validates native source without creating or transferring content',async()=>{const f=fixture(),r=await run(f,{...options,dryRun:true});assert.equal(r.executed,false);assert.equal(r.verified,false);assert.deepEqual(f.commands.map(c=>c.op),['validateSceneAppend']);assert.equal(f.clips[17].name,'Clip 17');});
test('scene transfer uncertainty preserves known append plus unknown transfer and never deletes/retries',async()=>{const f=fixture({unknown:true}),r=await run(f);assert.equal(r.executed,true);assert.equal(r.executionUnknown,true);assert.equal(r.state,'EXECUTION_UNKNOWN');assert.equal(r.verified,false);assert.equal(r.effects.length,1);assert.equal(r.createdScene.sceneIndex,35);assert.equal(f.commands.length,2);assert.ok(!f.commands.some(c=>c.action==='delete'));});
test('scene post-transfer mismatch keeps partial effects, original empty source and no deletion',async()=>{const f=fixture({mismatch:true}),r=await run(f);assert.equal(r.executed,true);assert.equal(r.verified,false);assert.equal(r.error.code,'READBACK_MISMATCH');assert.equal(r.partialEffects,true);assert.equal(f.commands.length,2);assert.ok(!f.commands.some(c=>c.action==='delete'));});
test('scene creation uncertainty cannot be converted to successful duplicate or retried',async()=>{const f=fixture({creationUnknown:true}),r=await run(f);assert.equal(r.executed,null);assert.equal(r.state,'EXECUTION_UNKNOWN');assert.equal(r.verified,false);assert.equal(f.commands.length,1);});
test('scene structure refuses same-name project changes during inventory, source binding and after append',async()=>{for(const phase of ['inventory','binding','append']){const f=fixture(),base=f.s.call;let switched=false;f.s.call=async r=>r.op==='projectIdentity'?{success:true,data:{project:'New 1',projectRootId:switched?'foreign-root':'master'}}:base(r);if(phase==='inventory'){const list=f.list;f.list=async(...a)=>{const r=await list(...a);switched=true;return r;};}else if(phase==='binding'){const page=f.s.page;f.s.page=async(...a)=>{await page(...a);switched=true;};const call=f.s.call;f.s.call=async r=>{const out=await call(r);if(r.op==='sceneScopeState'&&switched)out.data.projectRootId='foreign-root';return out;};}else{const mutation=f.mutation;f.mutation=async(...a)=>{const r=await mutation(...a);switched=true;return r;};}const r=await run(f);assert.equal(r.verified,false);assert.equal(r.error.code,'STALE_TARGET');assert.equal(f.commands.length,phase==='append'?1:0);assert.equal(r.executed,phase==='append');assert.ok(!f.commands.some(c=>c.op==='mutateSceneStructure'||c.action==='delete'));}});
test('scene move refuses equal-name project switch after transfer before source deletion',async()=>{const f=fixture(),base=f.s.call;let switched=false;f.s.call=async r=>{if(r.op==='projectIdentity')return{success:true,data:{project:'New 1',projectRootId:switched?'foreign-root':'master'}};const out=await base(r);if(r.op==='mutateSceneStructure')switched=true;return out;};const r=await run(f);assert.equal(r.executed,true);assert.equal(r.verified,false);assert.equal(r.error.code,'STALE_TARGET');assert.equal(r.effects.length,2);assert.ok(!f.commands.some(c=>c.action==='delete'));assert.equal(f.commands.length,2);assert.deepEqual(f.commands[0].projectIdentity,{project:'New 1',projectRootId:'master'});});

test('MCP duplicate/move-to-end scene tools validate and dispatch only their scoped dry-run preflight',async()=>{
 for(const [toolName,action] of [['bitwig_duplicate_scene','copy'],['bitwig_move_scene_to_end','move']]){
  const f=fixture(),service=attachToolLauncherProtocol(f),tool=definitions.find(item=>item.name===toolName);assert.ok(tool);
  const args=z.object(tool.schema).strict().parse({sceneIndex:17,expectedName:'Scene 17',expectedCount:35,confirm:true,dryRun:true});
  const result=await tool.handler(service,args);
  assert.equal(result.success,true,JSON.stringify({result,commands:f.commands}));assert.equal(result.verified,false);assert.equal(result.executed,false);assert.equal(result.state,'DRY_RUN');
  const preflight=f.commands.filter(command=>command.op==='validateSceneAppend');assert.equal(preflight.length,1);assert.equal(preflight[0].action,action);assert.equal(preflight[0].beforeSource.sceneIndex,17);
  assert.ok(!f.commands.some(command=>command.op==='sceneMutation'||command.op==='mutateSceneStructure'));
 }
});

for(const [toolName,action] of [['bitwig_duplicate_scene','copy'],['bitwig_move_scene_to_end','move']])test(`${toolName} passes its scoped dry-run through the registered MCP SDK client`,async()=>{
 const f=fixture(),service=attachToolLauncherProtocol(f),tool=definitions.find(item=>item.name===toolName);assert.ok(tool);
 const args=z.object(tool.schema).strict().parse({sceneIndex:17,expectedName:'Scene 17',expectedCount:35,confirm:true,dryRun:true});
 const session=await connectOfflineMcpClient(service);
 try{
  const response=await session.client.callTool({name:toolName,arguments:args});
  assert.equal(response.isError,false,`${toolName} SDK call succeeds`);
  const result=response.structuredContent;
  assert.equal(result.success,true);assert.equal(result.verified,false);assert.equal(result.executed,false);assert.equal(result.state,'DRY_RUN');
  const preflight=f.commands.filter(command=>command.op==='validateSceneAppend');assert.equal(preflight.length,1);assert.equal(preflight[0].action,action);assert.equal(preflight[0].beforeSource.sceneIndex,17);
  assert.ok(!f.commands.some(command=>command.op==='sceneMutation'||command.op==='mutateSceneStructure'));
 }finally{await session.close();}
});

test('registered bitwig_create_scene SDK path appends once and preserves the independent scene inventory',async()=>{
 const f=fixture(),service=attachToolLauncherProtocol(f),before=structuredClone(f.scenes),session=await connectOfflineMcpClient(service);
 try{
  const mutation=await session.client.callTool({name:'bitwig_create_scene',arguments:{expectedCount:before.length,confirm:true,dryRun:false}});
  assert.equal(mutation.isError,false,JSON.stringify(mutation.structuredContent));
  assert.equal(mutation.structuredContent.success,true);assert.equal(mutation.structuredContent.verified,true);assert.equal(mutation.structuredContent.actualCount,before.length+1);
  assert.deepEqual(f.commands.filter(command=>command.op==='sceneMutation').map(command=>command.action),['create']);
  const response=await session.client.callTool({name:'bitwig_list_scenes',arguments:{offset:0,limit:1024}}),inventory=response.structuredContent;
  assert.equal(response.isError,false,JSON.stringify(inventory));assert.equal(inventory.complete,true);assert.equal(inventory.totalItems,before.length+1);
  const metadata=rows=>rows.map(({sceneIndex,name,color,clipCount})=>({sceneIndex,name,color,clipCount}));
  assert.deepEqual(metadata(inventory.items.slice(0,before.length)),metadata(before));
  assert.deepEqual(inventory.items.map(scene=>scene.sceneIndex),Array.from({length:before.length+1},(_,index)=>index));
  assert.equal(inventory.items.at(-1).clipCount,0);assert.equal(mutation.structuredContent.scene.sceneIndex,before.length);
 }finally{await session.close();}
});
