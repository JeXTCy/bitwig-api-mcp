import test from 'node:test';import assert from 'node:assert/strict';
import {z} from 'zod';import {definitions} from '../src/server.mjs';
import {duplicateTrack,trackCopyDifference,equivalentContent} from '../src/legacy/tracks.mjs';
import {syntheticLauncherReceipt} from './fixtures/launcher-inventory-protocol.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';
const source={id:'source',name:'Kick',type:'Audio',volume:0.4,pan:0.5,mute:true,solo:false,arm:false,handle:'tracks.1'},other={...source,id:'original',name:'Original',arm:true},clone={...source,id:'new',name:'Kick copy',handle:'tracks.2'};
const before={count:2,bankItemCount:3,tracks:[other,source],master:{id:'master'}},after={count:3,bankItemCount:4,tracks:[{...other,arm:false},source,clone],master:{id:'master'}};
const content={properties:{volume:0.4,pan:0.5,mute:true,solo:false,arm:false,isActivated:true,isGroup:false,monitorMode:'OFF',color:[0.2,0.3,0.4,1],canHoldAudioData:true,canHoldNoteData:false},devices:[{name:'EQ+',parameters:[{id:'gain',normalized:0.68}]}],clips:[{sceneIndex:0,name:'Bass',hasContent:true,color:[0.2,0.3,0.4,1]}]};
test('track copy difference rejects wrong placement, replacement IDs and changed survivor mixer state',()=>{
 assert.equal(trackCopyDifference(before,after,source).id,'new');
 assert.equal(trackCopyDifference(before,{...after,tracks:[after.tracks[0],clone,source]},source),null);
 assert.equal(trackCopyDifference(before,{...after,master:{id:'replacement'}},source),null);
 assert.equal(trackCopyDifference(before,{...after,tracks:[{...other,mute:false},source,clone]},source),null);
});
test('content comparison tolerates numerical roundoff but rejects changed direct parameters or clip content',()=>{
 const rounded=structuredClone(content);rounded.devices[0].parameters[0].normalized+=1e-8;assert.equal(equivalentContent(content,rounded),true);
 rounded.devices[0].parameters[0].normalized=0.75;assert.equal(equivalentContent(content,rounded),false);
 const missing=structuredClone(content);missing.clips[0].hasContent=false;assert.equal(equivalentContent(content,missing),false);
});
function fake({disconnect=false,readFail=false,sourceChanged=false,group=false,master=false,renameUnknown=false,renameReadFail=false,renameReadbackFail=false}={}){
 let mutations=0,postReads=0,renameCalls=0,renamed='Kick copy';const commands=[];
 const s={commands,get mutations(){return mutations;},listTracks:async()=>{
  if(!mutations)return before;if(readFail)throw Object.assign(new Error('Disconnected'),{code:'EXTENSION_NOT_CONNECTED'});
  if(postReads++===0)return before;return after;
 },track:async a=>{if(a.id==='new'){if(renameReadbackFail&&renameCalls>0)throw Object.assign(new Error('Rename readback failed'),{code:'EXTENSION_NOT_CONNECTED'});return {...clone,name:renamed};}return {...source,isMaster:master};},focusTrack:async()=>source,read:async path=>{if(path==='tracks.2.name'){if(renameReadFail)throw Object.assign(new Error('Pre-write name read failed'),{code:'EXTENSION_NOT_CONNECTED'});return {success:true,verified:true,value:renamed,context:'rename-context'};}return {success:true,verified:true,value:'Test project'};},set:async()=>({success:true,verified:true}),call:async c=>{
  commands.push(c);if(c.op==='inspect')return{success:true,data:{context:'fresh'}};
  if(c.op==='set'&&c.path==='tracks.2.name'){renameCalls++;if(renameUnknown)throw Object.assign(new Error('Unknown rename receipt'),{code:'EXTENSION_NOT_CONNECTED'});renamed=c.value;return{success:true,verified:true,executed:true,executionUnknown:false};}
  if(c.dryRun)return{success:true,executed:false,state:'DRY_RUN'};
  mutations++;if(disconnect)throw Object.assign(new Error('Unknown result'),{code:'EXTENSION_NOT_CONNECTED'});return{success:false,executed:true,state:'COMMAND_EXECUTED'};
 }};
 const capture=async(_,a)=>{const r=structuredClone(content);r.properties.isGroup=group;if(sourceChanged&&mutations&&a.id==='source')r.devices[0].parameters[0].normalized=0.75;if(a.id==='new')r.properties.arm=true;return r;};return{s,capture};
}
const args={track:{id:'source'},expectedName:'Kick',confirm:true,dryRun:false};
test('duplicate independently confirms new identity, content and preserved source while reporting native arm changes',async()=>{
 const {s,capture}=fake(),result=await duplicateTrack(s,args,capture);assert.equal(result.verified,true);assert.equal(result.track.id,'new');assert.equal(result.copiedArm,true);assert.equal(s.mutations,1);assert.deepEqual(result.existingArmChanges,[{id:'original',previous:true,actual:false}]);
 const command=s.commands.find(c=>c.op==='invoke');assert.equal(command.method,'copyTracks');assert.deepEqual(command.args,[[{handle:'cursorTrack'}]]);assert.ok(command.preconditions.some(p=>p.path==='cursorTrack.channelId'&&p.value==='source'));assert.ok(command.preconditions.some(p=>p.path==='cursorTrack.volume'&&p.value===0.4));
});
test('dry run, stale source, Master and incomplete Group content cannot duplicate a track',async()=>{
 for(const option of [{dryRun:true},{expectedName:'Wrong'},{master:true},{group:true}]){
  const {s,capture}=fake(option),result=await duplicateTrack(s,{...args,...option},capture);assert.equal(s.mutations,0);assert.equal(result.executed,false);
  if(!option.dryRun)assert.equal(result.success,false);
 }
});
test('copy dispatch uncertainty and later read failure retain distinct execution states without repeating mutation',async()=>{
 const unknown=fake({disconnect:true}),uncertain=await duplicateTrack(unknown.s,args,unknown.capture);assert.equal(uncertain.executed,null);assert.equal(uncertain.executionUnknown,true);assert.equal(unknown.s.mutations,1);
 const known=fake({readFail:true}),failed=await duplicateTrack(known.s,args,known.capture);assert.equal(failed.executed,true);assert.equal(failed.executionUnknown,false);assert.equal(failed.success,false);assert.equal(known.s.mutations,1);
});
test('optional rename uncertainty is reported separately from a known copy and its pre-read is not a false unknown',async()=>{
 const unknown=fake({renameUnknown:true}),uncertain=await duplicateTrack(unknown.s,{...args,name:'Kick renamed'},unknown.capture);assert.equal(uncertain.executed,true);assert.equal(uncertain.mainCommandExecutionKnown,true);assert.equal(uncertain.renameCommandExecutionKnown,null);assert.equal(uncertain.executionUnknown,true);assert.equal(uncertain.noAutomaticRetry,true);assert.equal(unknown.s.mutations,1);assert.equal(unknown.s.commands.filter(c=>c.op==='set').length,1);
 const beforeWrite=fake({renameReadFail:true}),readFailed=await duplicateTrack(beforeWrite.s,{...args,name:'Kick renamed'},beforeWrite.capture);assert.equal(readFailed.executed,true);assert.equal(readFailed.mainCommandExecutionKnown,true);assert.equal(readFailed.renameCommandExecutionKnown,false);assert.equal(readFailed.executionUnknown,false);assert.equal(beforeWrite.s.mutations,1);assert.equal(beforeWrite.s.commands.filter(c=>c.op==='set').length,0);
});
test('known rename receipt remains known if the subsequent name readback fails',async()=>{
 const {s,capture}=fake({renameReadbackFail:true}),result=await duplicateTrack(s,{...args,name:'Kick renamed'},capture);assert.equal(result.success,false);assert.equal(result.executed,true);assert.equal(result.mainCommandExecutionKnown,true);assert.equal(result.renameCommandExecutionKnown,true);assert.equal(result.executionUnknown,false);assert.equal(s.commands.filter(c=>c.op==='set').length,1);
});
test('source content change after copy is refused even though new clone identity and names agree',async()=>{
 const {s,capture}=fake({sourceChanged:true}),result=await duplicateTrack(s,args,capture);assert.equal(result.executed,true);assert.equal(result.verified,false);assert.equal(result.error.code,'CONCURRENT_CHANGE');assert.equal(s.mutations,1);assert.equal(result.createdTrack.id,'new');
});

test('MCP bitwig_duplicate_track handler rejects Master before content capture or copy dispatch',async()=>{
 const {s}=fake({master:true}),tool=definitions.find(item=>item.name==='bitwig_duplicate_track');assert.ok(tool);
 const input=z.object(tool.schema).strict().parse({track:{id:'source'},expectedName:'Kick',confirm:true,dryRun:false});
 const result=await tool.handler(s,input);
 assert.equal(result.success,false);assert.equal(result.executed,false);assert.equal(result.error.code,'MASTER_DUPLICATE_FORBIDDEN');
 assert.equal(s.mutations,0);assert.ok(!s.commands.some(command=>command.op==='inspect'||command.op==='invoke'));
});

test('MCP SDK bitwig_duplicate_track validates a complete synthetic dry-run without issuing a copy',async()=>{
 const {s}=fake(),tool=definitions.find(item=>item.name==='bitwig_duplicate_track');assert.ok(tool);
 const input=z.object(tool.schema).strict().parse({track:{id:'source'},expectedName:'Kick',confirm:true,dryRun:true});
 const handlerScope={project:'Offline Test Project',projectRootId:'offline-root',extensionInstanceId:'00000000-0000-4000-8000-000000000001',buildId:'a'.repeat(64)};
 s.bridge={connected:true,compatible:true,state:{extensionInstanceId:handlerScope.extensionInstanceId,buildId:handlerScope.buildId}};
 const originalRead=s.read,reads=[];
 const values={
  'application.projectName':handlerScope.project,
  'project.getRootTrackGroup.channelId':handlerScope.projectRootId,
  'project.getRootTrackGroup.exists':true,
  'project.exists':true,
  'cursorTrack.exists':true,
  'cursorTrack.channelId':'source',
  'cursorTrack.volume':0.4,'cursorTrack.pan':0.5,'cursorTrack.mute':true,'cursorTrack.solo':false,
  'cursorTrack.arm':false,'cursorTrack.isActivated':true,'cursorTrack.monitorMode':'OFF',
  'cursorTrack.color':[0.2,0.3,0.4,1],'cursorTrack.canHoldAudioData':true,
  'cursorTrack.canHoldNoteData':false,'cursorTrack.isGroup':false,
  'devices.itemCount':0,'devices.scrollPosition':0,
  'cursorTrack.clipLauncherSlotBank.itemCount':0,'cursorTrack.clipLauncherSlotBank.scrollPosition':0,
 };
 s.read=async path=>{reads.push(path);if(Object.hasOwn(values,path))return{success:true,verified:true,value:values[path],observedRevision:1,context:'synthetic-context'};return originalRead(path);};
 const pages=[];s.page=async(path,value)=>{pages.push({path,value});};
 const launcher=syntheticLauncherReceipt(handlerScope,{kind:'clips',trackPath:'cursorTrack',trackId:'source',count:0,offset:0,items:[],itemsIncluded:false,valueFreshness:'stableGetters'});
 const originalCall=s.call;
 s.call=async command=>{if(command.op==='launcherWindow'){s.commands.push(command);return structuredClone(launcher);}return originalCall(command);};

 const session=await connectOfflineMcpClient(s);
 let result;
 try{
  const response=await session.client.callTool({name:'bitwig_duplicate_track',arguments:input});
  assert.equal(response.isError,false,'duplicate-track SDK call succeeds');
  result=response.structuredContent;
 }finally{await session.close();}

 assert.equal(result.success,true);
 assert.equal(result.executed,false);
 assert.equal(result.state,'DRY_RUN');
 assert.equal(s.mutations,0);
 assert.deepEqual(s.commands.filter(command=>command.op==='invoke').map(command=>({path:command.path,method:command.method,dryRun:command.dryRun,context:command.context})),[
  {path:'cursorTrack.afterTrackInsertionPoint',method:'copyTracks',dryRun:true,context:'fresh'},
 ]);
 assert.ok(s.commands.some(command=>command.op==='inspect'&&command.path==='cursorTrack.afterTrackInsertionPoint'));
 assert.equal(s.commands.some(command=>command.op==='invoke'&&command.dryRun!==true),false);
 assert.ok(reads.includes('cursorTrack.channelId'));
 assert.ok(pages.every(page=>page.value===0));
});

test('MCP SDK bitwig_duplicate_track verifies the synthetic copied track through independent readbacks',async()=>{
 const {s}=fake(),tool=definitions.find(item=>item.name==='bitwig_duplicate_track');assert.ok(tool);
 const input=z.object(tool.schema).strict().parse({track:{id:'source'},expectedName:'Kick',confirm:true,dryRun:false});
 const handlerScope={project:'Offline Test Project',projectRootId:'offline-root',extensionInstanceId:'00000000-0000-4000-8000-000000000001',buildId:'a'.repeat(64)};
 s.bridge={connected:true,compatible:true,state:{extensionInstanceId:handlerScope.extensionInstanceId,buildId:handlerScope.buildId}};
 let focusedTrackId='source',postMutationReads=0;
 const cloneAfter={...clone,arm:true};
 const afterPositive={...after,tracks:[after.tracks[0],source,cloneAfter]};
 const originalRead=s.read,originalCall=s.call,reads=[],pages=[];
 const values={
  'application.projectName':handlerScope.project,
  'project.getRootTrackGroup.channelId':handlerScope.projectRootId,
  'project.getRootTrackGroup.exists':true,
  'project.exists':true,
  'devices.itemCount':0,'devices.scrollPosition':0,
  'cursorTrack.clipLauncherSlotBank.itemCount':0,'cursorTrack.clipLauncherSlotBank.scrollPosition':0,
 };
 const trackById={source,new:cloneAfter};
 s.focusTrack=async target=>{focusedTrackId=target.id;return {...trackById[target.id]};};
 s.track=async target=>({...trackById[target.id]});
 s.listTracks=async()=>{
  if(!s.mutations)return before;
  if(postMutationReads++===0)return before;
  return afterPositive;
 };
 s.read=async path=>{
  reads.push(path);
  if(Object.hasOwn(values,path))return{success:true,verified:true,value:values[path],observedRevision:1,context:'synthetic-context'};
  if(path==='cursorTrack.channelId')return{success:true,verified:true,value:focusedTrackId,observedRevision:1,context:'synthetic-context'};
  if(path.startsWith('cursorTrack.')){
   const track=trackById[focusedTrackId];
   const property=path.slice('cursorTrack.'.length);
   if(property in track)return{success:true,verified:true,value:track[property],observedRevision:1,context:'synthetic-context'};
   const contentProperties={isActivated:true,monitorMode:'OFF',color:[0.2,0.3,0.4,1],canHoldAudioData:true,canHoldNoteData:false,isGroup:false};
   if(property in contentProperties)return{success:true,verified:true,value:contentProperties[property],observedRevision:1,context:'synthetic-context'};
  }
  return originalRead(path);
 };
 s.page=async(path,value)=>{pages.push({path,value});};
 s.call=async command=>{
  if(command.op==='launcherWindow'){
   s.commands.push(command);
   return syntheticLauncherReceipt(handlerScope,{kind:'clips',trackPath:'cursorTrack',trackId:command.trackId,count:0,offset:0,items:[],itemsIncluded:false,valueFreshness:'stableGetters'});
  }
  return originalCall(command);
 };

 const session=await connectOfflineMcpClient(s);
 let result;
 try{
  const response=await session.client.callTool({name:'bitwig_duplicate_track',arguments:input});
  assert.equal(response.isError,false,'duplicate-track SDK call succeeds');
  result=response.structuredContent;
 }finally{await session.close();}

 assert.equal(result.success,true,JSON.stringify(result));
 assert.equal(result.verified,true);
 assert.equal(result.executed,true);
 assert.equal(result.track.id,'new');
 assert.equal(result.actualCount,3);
 assert.equal(result.copiedArm,true);
 assert.deepEqual(result.existingArmChanges,[{id:'original',previous:true,actual:false}]);
 assert.equal(s.mutations,1,'the synthetic copy command must be submitted exactly once');
 assert.equal(s.commands.filter(command=>command.op==='invoke'&&command.method==='copyTracks').length,1);
 assert.ok(s.commands.some(command=>command.op==='invoke'&&command.method==='copyTracks'&&command.dryRun===false));
 assert.ok(reads.includes('cursorTrack.channelId'),'independent capture must recheck the focused track identity');
 assert.ok(s.commands.filter(command=>command.op==='launcherWindow').length>=2,'source and new track content are independently inventoried');
 assert.ok(pages.every(page=>page.value===0),'zero-item synthetic banks stay at their empty viewport');
});
