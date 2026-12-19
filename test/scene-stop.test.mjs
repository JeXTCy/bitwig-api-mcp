import test from'node:test';import assert from'node:assert/strict';import{z}from'zod';import{definitions}from'../src/server.mjs';import{stopScene}from'../src/legacy/scene-stop.mjs';import{connectOfflineMcpClient}from'./fixtures/offline-mcp-client.mjs';
import{sceneAnchor,sceneBridge,syntheticSceneTrackBankReceipt,syntheticSceneLauncherWindow}from'./fixtures/scene-native-protocol.mjs';
const flags=['isPlaying','isPlaybackQueued','isRecording','isRecordingQueued','isStopQueued'];
function fixture({foreignSlot=false,unknownAt=-1,denyAt=-1,mismatchAt=-1,rootChange=false,otherChange=false}={}){
 const tracks=Array.from({length:3},(_,index)=>({id:'id'+index,index,name:'Own'+index,type:'Instrument',volume:.5,pan:.5,mute:true,solo:false,arm:false})),master={id:'master',index:-1,name:'Master',type:'Master',volume:.8,pan:.5,mute:false,solo:false,arm:false},scenes=Array.from({length:35},(_,sceneIndex)=>({sceneIndex,name:'Scene'+sceneIndex,color:[.5,.5,.5,1],clipCount:sceneIndex===17?2:sceneIndex===4?1:0}));
 const bankItems=[...tracks,master].map(t=>({...t,mutedBySolo:false})),r={success:true,verified:true,complete:true,identity:{project:'New 1',projectRootId:'root'},sceneCount:35,tracks:{tracks,master,count:3,bankItemCount:4,projectScope:sceneAnchor},scenes,clips:Object.fromEntries(tracks.map(t=>[t.id,scenes.map(sc=>{const hasContent=t.index<2?sc.sceneIndex===17:sc.sceneIndex===4;return{sceneIndex:sc.sceneIndex,hasContent,name:'clip',color:hasContent?[.5,.5,.5,1]:null,colorState:hasContent?'OBSERVED_RGB':'NO_CLIP_CONTENT',isSelected:false,...Object.fromEntries(flags.map(k=>[k,k==='isPlaying'&&(t.index<2?sc.sceneIndex===17:sc.sceneIndex===4)]))};})])),playback:{project:'New 1',projectRootId:'root',trackBankCount:4,sceneCount:35,isPlaying:true,isArrangerRecordEnabled:false,isArrangerAutomationWriteEnabled:false,isClipLauncherAutomationWriteEnabled:false}};
 if(foreignSlot)r.clips.id0[18].isPlaybackQueued=true;let calls=[],n=0,source=17;const identity=()=>({project:'New 1',projectRootId:rootChange&&n?'foreign':'root'}),service={bridge:sceneBridge,async call(a){calls.push(a);if(a.op==='projectIdentity')return{success:true,data:identity()};if(a.op==='sceneScopeState')return{success:true,data:{...identity(),sceneCount:35,offset:source,exists:true,...scenes[source]}};if(a.op==='scenePlaybackScope')return{success:true,data:{...structuredClone(r.playback),...identity()}};if(a.op==='trackBankWindow')return syntheticSceneTrackBankReceipt({count:4,offset:0,size:16,capacity:32,itemsIncluded:false});if(a.op==='tracks')return{...syntheticSceneTrackBankReceipt({count:4,offset:0,size:16,capacity:32,items:bankItems.map((t,index)=>({...t,bankIndex:index,windowIndex:index,handle:'tracks.'+index})),itemsIncluded:true}),data:bankItems.map((t,index)=>({...t,bankIndex:index,windowIndex:index,handle:'tracks.'+index}))};if(a.op==='launcherWindow'||a.op==='launcherPlaybackItems'){const path=a.trackPath+'.clipLauncherSlotBank',offset=a.offset??0,items=a.op==='launcherPlaybackItems'?structuredClone(a.kind==='scenes'?scenes.slice(offset,offset+a.limit):r.clips[a.trackId].slice(offset,offset+a.limit)):[];return syntheticSceneLauncherWindow(a,{count:35,offset,items,itemsIncluded:a.op==='launcherPlaybackItems',trackCount:4,trackOffset:0});}if(a.op==='scenePlayback')return{success:true,verified:false,executed:false,state:'DRY_RUN'};
  if(a.op==='sceneStopTrack'){if(a.dryRun)return{success:true,verified:false,executed:false,state:'DRY_RUN'};let index=n++;if(index===unknownAt)throw Error('lost response');if(index===denyAt)return{success:false,verified:false,executed:false,executionUnknown:false,error:{code:'STALE_TARGET'}};if(index!==mismatchAt)for(const row of r.clips[a.beforeTrack.id])for(const k of flags)row[k]=false;if(otherChange)r.clips.id2[4].isPlaying=false;return{success:false,verified:false,executed:true,state:'COMMAND_EXECUTED',apiCall:'Track.stop',nativeBitwigVerified:false};}throw Error(a.op);},async listTracks(){const rows=bankItems.map((t,index)=>({...t,bankIndex:index,windowIndex:index,handle:'tracks.'+index}));return{success:true,verified:true,complete:true,projectScope:sceneAnchor,bankItemCount:4,bankWindow:{size:16,capacity:32},bankItems:rows,tracks:rows.filter(t=>t.id!=='master').map(t=>({...tracks.find(item=>item.id===t.id),bankIndex:t.bankIndex,handle:t.handle})),master:rows.find(t=>t.id==='master')};},async track({id}){return{...tracks.find(t=>t.id===id),handle:'tracks.'+id.slice(2)};},async page(path,v){calls.push({op:'page',path,value:v});if(path==='sceneSource.bank.scrollPosition')source=v;},async read(path){if(path==='project.getRootTrackGroup.channelId')return{value:rootChange&&n?'foreign':'root',observedRevision:rootChange&&n?2:1};if(path==='application.projectName')return{value:'New 1',observedRevision:1};if(path==='project.getRootTrackGroup.exists')return{value:true,observedRevision:1};if(path.endsWith('.channelId'))return{value:path.startsWith('tracks.')?path.split('.')[1]==='0'?'id0':path.split('.')[1]==='1'?'id1':path.split('.')[1]==='2'?'id2':'master':'root'};const i=Number(path.split('.')[1]),id='id'+i;return{value:path.endsWith('isStopped')?!r.clips[id].some(row=>flags.some(k=>row[k])):false};}};
 return{r,calls,service,options:{capture:async()=>structuredClone(r),now:()=>0,wait:async()=>{}},a:{sceneIndex:17,expectedName:'Scene17',expectedCount:35,expectedTrackIds:['id0','id1'],confirm:true,dryRun:false,waitMs:0}};
}
test('scene stop coordinates two whole track stops and preserves a different running scene on another track',async()=>{const f=fixture(),out=await stopScene(f.service,f.a,f.options);assert.equal(out.verified,true);assert.equal(out.executed,true);assert.equal(out.after.clips.id2[4].isPlaying,true);assert.deepEqual(out.completedTrackIds,['id0','id1']);assert.equal(out.atomicGlobalExclusion,false);assert.equal(out.transportStopIssued,false);assert.equal(f.calls.filter(c=>c.op==='sceneStopTrack').length,2);assert.ok(f.calls.filter(c=>c.op==='sceneStopTrack').every(c=>c.beforeWindow.length===16&&c.beforeScene.sceneIndex===17));});
test('scene stop rejects incomplete, duplicate, stale and foreign active target scopes before any stop',async()=>{for(const opts of [{expectedTrackIds:['id0']},{expectedTrackIds:['id0','id0']},{expectedName:'old'},{expectedCount:34},{foreignSlot:true}]){const f=fixture(opts),out=await stopScene(f.service,{...f.a,...opts},f.options);assert.equal(out.executed,false);assert.equal(out.verified,false);assert.equal(f.calls.filter(c=>c.op==='sceneStopTrack').length,0);}});
test('scene stop dry run guards every target and sends no stop setter',async()=>{const f=fixture(),out=await stopScene(f.service,{...f.a,dryRun:true},f.options);assert.equal(out.executed,false);assert.equal(out.verified,false);assert.ok(f.r.clips.id0[17].isPlaying);assert.equal(f.calls.filter(c=>c.op==='sceneStopTrack').length,2);assert.ok(f.calls.filter(c=>c.op==='sceneStopTrack').every(c=>c.dryRun===true));});
test('inactive target scene is verified without stopping another running scene',async()=>{const f=fixture();for(const id of ['id0','id1'])f.r.clips[id][17].isPlaying=false;const out=await stopScene(f.service,{...f.a,expectedTrackIds:[]},f.options);assert.equal(out.verified,true);assert.equal(out.executed,false);assert.ok(out.after.clips.id2[4].isPlaying);assert.equal(f.calls.filter(c=>c.op==='sceneStopTrack').length,0);});
test('partial scene stop preserves known execution when a later controller guard rejects',async()=>{const f=fixture({denyAt:1}),out=await stopScene(f.service,f.a,f.options);assert.equal(out.executed,true);assert.equal(out.executionUnknown,false);assert.equal(out.verified,false);assert.deepEqual(out.completedTrackIds,['id0']);assert.equal(out.receipts[1].result.executed,false);assert.ok(f.r.clips.id1[17].isPlaying);assert.equal(f.calls.filter(c=>c.op==='sceneStopTrack').length,2);});
test('unknown scene stop dispatch is never replayed and retains prior confirmed partial work',async()=>{for(const unknownAt of [0,1]){const f=fixture({unknownAt}),out=await stopScene(f.service,f.a,f.options);assert.equal(out.executed,unknownAt?true:null);assert.equal(out.executionUnknown,true);assert.equal(out.verified,false);assert.equal(out.noAutomaticRetry,true);assert.equal(f.calls.filter(c=>c.op==='sceneStopTrack').length,unknownAt+1);}});
test('scene stop mismatch, foreign slot change and project switch abort remaining targets after first dispatch',async()=>{for(const opts of [{mismatchAt:0},{otherChange:true},{rootChange:true}]){const f=fixture(opts),out=await stopScene(f.service,f.a,f.options);assert.equal(out.executed,true);assert.equal(out.verified,false);assert.equal(f.calls.filter(c=>c.op==='sceneStopTrack').length,1);assert.ok(f.r.clips.id1[17].isPlaying);}});
test('recording guard and empty active stop slot prevent semantic scene stop',async()=>{for(const mutate of [r=>r.clips.id0[17].isRecordingQueued=true,r=>r.clips.id0[17].hasContent=false]){const f=fixture();mutate(f.r);const out=await stopScene(f.service,f.a,f.options);assert.equal(out.executed,false);assert.equal(out.verified,false);assert.equal(f.calls.filter(c=>c.op==='sceneStopTrack').length,0);}});

test('MCP bitwig_stop_scene handler fails closed when complete playback preflight is unavailable',async()=>{
 const tool=definitions.find(item=>item.name==='bitwig_stop_scene');assert.ok(tool);
 const args=z.object(tool.schema).strict().parse({sceneIndex:17,expectedName:'Scene17',expectedCount:35,expectedTrackIds:['id0','id1'],confirm:true,dryRun:false,waitMs:100});
 const calls=[],service={bridge:sceneBridge,async read(path){const values={'project.getRootTrackGroup.channelId':sceneAnchor.projectRootId,'application.projectName':sceneAnchor.project,'project.getRootTrackGroup.exists':true};assert.ok(path in values,`unexpected scope read ${path}`);return{value:values[path],observedRevision:1};},async call(command){calls.push(command.op);if(command.op==='projectIdentity')return{success:true,data:sceneAnchor};if(command.op==='scenePlaybackScope')return{success:false,verified:false,executed:false,error:{code:'READBACK_FAILED'}};throw Error('unexpected command '+command.op);}};
 const result=await tool.handler(service,args);
 assert.equal(result.success,false);assert.equal(result.executed,false);assert.equal(result.error.code,'READBACK_FAILED');
 assert.deepEqual(calls,['projectIdentity','scenePlaybackScope']);
});

test('MCP bitwig_stop_scene handler verifies the targeted scene through synthetic complete playback snapshots',async()=>{
 const f=fixture(),tool=definitions.find(item=>item.name==='bitwig_stop_scene');assert.ok(tool);
 const args=z.object(tool.schema).strict().parse({...f.a,waitMs:100});

 const result=await tool.handler(f.service,args);

 assert.equal(result.success,true,JSON.stringify({result,calls:f.calls.map(command=>command.op)}));
 assert.equal(result.verified,true);
 assert.equal(result.executed,true);
 assert.deepEqual(result.completedTrackIds,['id0','id1']);
 assert.equal(result.after.clips.id2[4].isPlaying,true);
 assert.equal(result.atomicGlobalExclusion,false);
 assert.equal(result.transportStopIssued,false);
 assert.equal(f.calls.filter(command=>command.op==='sceneStopTrack').length,2);
 assert.ok(f.calls.filter(command=>command.op==='sceneStopTrack').every(command=>command.dryRun===false));
});

test('bitwig_stop_scene passes through the registered MCP SDK client with the synthetic complete playback fixture',async()=>{
 const f=fixture(),tool=definitions.find(item=>item.name==='bitwig_stop_scene');assert.ok(tool);
 const args=z.object(tool.schema).strict().parse({...f.a,waitMs:100}),session=await connectOfflineMcpClient(f.service);
 try{
  const response=await session.client.callTool({name:'bitwig_stop_scene',arguments:args});
  assert.notEqual(response.isError,true);
  const result=response.structuredContent;
  assert.equal(result.success,true,JSON.stringify({result,calls:f.calls.map(command=>command.op)}));
  assert.equal(result.verified,true);assert.equal(result.executed,true);
  assert.deepEqual(result.completedTrackIds,['id0','id1']);
  assert.equal(result.after.clips.id2[4].isPlaying,true);
  assert.equal(result.atomicGlobalExclusion,false);assert.equal(result.transportStopIssued,false);
  assert.equal(f.calls.filter(command=>command.op==='sceneStopTrack').length,2);
 }finally{await session.close();}
});

test('registered bitwig_stop_scene result is independently confirmed by a separate bitwig_get_scene_playback SDK readback',async()=>{
 const f=fixture(),session=await connectOfflineMcpClient(f.service);
 try{
  const before=await session.client.callTool({name:'bitwig_get_scene_playback',arguments:{}});
  assert.equal(before.isError,false);
  assert.equal(before.structuredContent.complete,true);
  assert.equal(before.structuredContent.clips.id0[17].isPlaying,true);
  assert.equal(before.structuredContent.clips.id1[17].isPlaying,true);
  assert.equal(before.structuredContent.clips.id2[4].isPlaying,true);

  const stopped=await session.client.callTool({
   name:'bitwig_stop_scene',
   arguments:{...f.a,waitMs:100},
  });
  assert.equal(stopped.isError,false,JSON.stringify(stopped.structuredContent));
  assert.equal(stopped.structuredContent.success,true);
  assert.equal(stopped.structuredContent.verified,true);
  assert.equal(stopped.structuredContent.executed,true);
  assert.deepEqual(stopped.structuredContent.completedTrackIds,['id0','id1']);
  assert.ok(stopped.structuredContent.receipts.every(receipt=>receipt.result.nativeBitwigVerified===false),
   'each stop receipt labels its result as synthetic only');

  const stopCount=f.calls.filter(command=>command.op==='sceneStopTrack').length;
  assert.equal(stopCount,2);
  const after=await session.client.callTool({name:'bitwig_get_scene_playback',arguments:{}});
  assert.equal(after.isError,false,JSON.stringify(after.structuredContent));
  assert.equal(after.structuredContent.complete,true);
  assert.equal(after.structuredContent.clips.id0[17].isPlaying,false);
  assert.equal(after.structuredContent.clips.id1[17].isPlaying,false);
  assert.equal(after.structuredContent.clips.id2[4].isPlaying,true,
   'the separate complete getter confirms an unrelated running scene remains active');
  assert.equal(f.calls.filter(command=>command.op==='sceneStopTrack').length,stopCount,
   'the separate SDK getter performs no stop mutation');
 }finally{await session.close();}
});
