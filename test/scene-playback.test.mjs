import test from'node:test';import assert from'node:assert/strict';import{getScenePlayback,controlScenePlayback,sceneLaunchMatch}from'../src/legacy/scene-playback.mjs';
import{definitions}from'../src/server.mjs';import{z}from'zod';
import{connectOfflineMcpClient}from'./fixtures/offline-mcp-client.mjs';
import{sceneAnchor,sceneBridge,syntheticSceneTrackBankReceipt,syntheticSceneLauncherWindow}from'./fixtures/scene-native-protocol.mjs';
function fixture({trackCount=2,queued=false,alreadyPlaying=false,wrongBinding=false,foreign=false,mismatch=false,unknown=false,recording=false}={}){
 const commands=[],tracks=Array.from({length:trackCount},(_,index)=>({id:'track-'+index,index,bankIndex:index,name:'Track '+index,type:'Instrument',volume:.5,pan:.5,mute:true,solo:false,arm:false})),master={id:'master',name:'Master',index:-1,bankIndex:trackCount,type:'Master',volume:.8,pan:.5,mute:false,solo:false,arm:false},bankItems=[...tracks,master].map(t=>({...t,mutedBySolo:false})),scenes=Array.from({length:35},(_,sceneIndex)=>({sceneIndex,name:'Scene '+sceneIndex,color:[1,0,0,1],clipCount:sceneIndex===17?trackCount:0})),clips=Object.fromEntries(tracks.map(t=>[t.id,scenes.map(s=>({sceneIndex:s.sceneIndex,name:s.sceneIndex===17?'Own':'',color:s.sceneIndex===17?[1,0,0,1]:null,hasContent:s.sceneIndex===17,isSelected:false,isPlaying:alreadyPlaying&&s.sceneIndex===17,isRecording:recording&&s.sceneIndex===17,isPlaybackQueued:false,isRecordingQueued:false,isStopQueued:false}))]));
 let rootOffset=Math.min(3,bankItems.length-1),source=0,dispatched=false,playing=alreadyPlaying;const offsets={scenes:0};
 const ids=()=>({...sceneAnchor,projectRootId:foreign&&dispatched?'foreign-root':sceneAnchor.projectRootId}),snapshot=()=>({...ids(),trackBankCount:bankItems.length,sceneCount:scenes.length,isPlaying:playing,isArrangerRecordEnabled:false,isArrangerAutomationWriteEnabled:false,isClipLauncherAutomationWriteEnabled:false});
 const service={commands,bridge:sceneBridge,async listTracks(){return{success:true,verified:true,projectScope:sceneAnchor,tracks:structuredClone(tracks),master:structuredClone(master),count:tracks.length,bankItemCount:bankItems.length,bankItems:structuredClone(bankItems),bankWindow:{size:16,capacity:32}};},async track({id}){const t=tracks.find(t=>t.id===id);rootOffset=Math.floor(t.bankIndex/16)*16;return{...t,handle:'tracks.'+(t.bankIndex-rootOffset)};},async read(p){const currentRoot=foreign&&dispatched?'foreign-root':sceneAnchor.projectRootId,values={'project.getRootTrackGroup.channelId':currentRoot,'application.projectName':sceneAnchor.project,'project.getRootTrackGroup.exists':true,'tracks.exists':true};if(p==='tracks.itemCount')return{value:bankItems.length,observedRevision:1};if(p==='tracks.scrollPosition')return{value:rootOffset,observedRevision:1};if(p==='scenes.itemCount')return{value:scenes.length};if(p==='scenes.scrollPosition')return{value:offsets.scenes??0};if(p==='transport.isPlaying')return{value:playing};return{value:values[p],observedRevision:p==='project.getRootTrackGroup.channelId'&&currentRoot!==sceneAnchor.projectRootId?2:1};},async page(p,v){commands.push({op:'page',path:p,value:v});if(p==='tracks.scrollPosition')rootOffset=v;else if(p==='sceneSource.bank.scrollPosition')source=v;else if(p.endsWith('.scrollPosition'))offsets[p.slice(0,-15)]=v;},async call(r){commands.push(r);if(unknown&&r.op==='scenePlayback')throw Error('Connection lost');if(r.op==='projectIdentity')return{success:true,data:ids()};if(r.op==='scenePlaybackScope')return{success:true,data:snapshot()};if(r.op==='sceneScopeState')return{success:true,data:{...ids(),sceneCount:scenes.length,offset:source,exists:true,...scenes[wrongBinding?0:source]}};
  if(r.op==='trackBankWindow')return syntheticSceneTrackBankReceipt({count:bankItems.length,offset:rootOffset,size:16,capacity:32});
  if(r.op==='tracks'){const rows=bankItems.slice(rootOffset,rootOffset+16).map((t,index)=>({...t,bankIndex:rootOffset+index,windowIndex:index,handle:'tracks.'+index,mutedBySolo:false})),receipt=syntheticSceneTrackBankReceipt({count:bankItems.length,offset:rootOffset,size:16,capacity:32,items:rows,itemsIncluded:true});return{...receipt,data:rows};}
  if(r.op==='launcherWindow'||r.op==='launcherPlaybackItems'){const path=r.kind==='scenes'?'scenes':r.trackPath+'.clipLauncherSlotBank',rows=r.kind==='scenes'?scenes:clips[r.trackId],offset=r.offset??(offsets[path]??0),items=r.op==='launcherPlaybackItems'?structuredClone(rows.slice(offset,offset+r.limit)):[];return syntheticSceneLauncherWindow(r,{count:r.expectedCount,offset,items,itemsIncluded:r.op==='launcherPlaybackItems',trackCount:bankItems.length,trackOffset:rootOffset});}
  if(r.op==='scenePlayback'){if(r.dryRun)return{success:true,verified:false,executed:false,state:'DRY_RUN',nativeBitwigVerified:false};dispatched=true;playing=true;if(!mismatch)for(const rows of Object.values(clips))for(const row of rows){row.isPlaying=r.action==='launch'&&row.sceneIndex===17&&!queued;row.isPlaybackQueued=r.action==='launch'&&row.sceneIndex===17&&queued;row.isStopQueued=false;}return{success:false,verified:false,executed:true,state:'COMMAND_EXECUTED',nativeBitwigVerified:false};}
  throw Error('Unexpected '+r.op);
 }};return{service,tracks,scenes,clips,commands,get rootOffset(){return rootOffset;}};
}
const launch={action:'launch',sceneIndex:17,expectedName:'Scene 17',expectedCount:35,confirm:true,dryRun:false,waitMs:0},fast={wait:async()=>{},now:()=>0};
test('scene playback inventory reads every track including second track/scene windows and restores viewport',async()=>{const f=fixture({trackCount:18}),r=await getScenePlayback(f.service);assert.equal(r.complete,true);assert.equal(Object.keys(r.clips).length,18);assert.equal(r.clips['track-17'].length,35);assert.equal(f.rootOffset,3);assert.ok(f.commands.some(r=>r.op==='launcherPlaybackItems'&&r.trackId==='track-17'&&r.offset===32));assert.equal(f.commands.filter(r=>r.op==='scenePlayback').length,0);});
test('scene launch dispatches once and verifies actual new playing slots through independent whole matrix',async()=>{const f=fixture(),r=await controlScenePlayback(f.service,launch,fast);assert.equal(r.verified,true);assert.equal(r.executed,true);assert.equal(r.after.clips['track-1'][17].isPlaying,true);assert.equal(r.changedPlayback.length,2);assert.equal(r.restartVerified,false);assert.equal(f.commands.filter(r=>r.op==='scenePlayback').length,1);const native=f.commands.find(r=>r.op==='scenePlayback');assert.equal(native.beforeScene.projectRootId,'root');assert.equal(native.beforeScene.sceneIndex,17);});
test('scene playback stale name/count/private binding and recording never dispatch',async()=>{for(const change of [{expectedName:'Old'},{expectedCount:34},{wrongBinding:true},{recording:true}]){const f=fixture(change),r=await controlScenePlayback(f.service,{...launch,...change},fast);assert.equal(r.verified,false);assert.equal(r.executed,false);assert.ok(['STALE_TARGET','RECORD_OR_AUTOMATION_ACTIVE'].includes(r.error.code));assert.ok(!f.commands.some(r=>r.op==='scenePlayback'));}});
test('queued or already playing target never proves a fresh scene start',async()=>{for(const options of [{queued:true},{alreadyPlaying:true}]){const f=fixture(options),r=await controlScenePlayback(f.service,launch,fast);assert.equal(r.verified,false);assert.equal(r.executed,true);assert.equal(r.error.code,'READBACK_MISMATCH');assert.equal(f.commands.filter(r=>r.op==='scenePlayback').length,1);}});
test('scene dry run preserves all activity and passes exact documented options without dispatch',async()=>{const f=fixture(),r=await controlScenePlayback(f.service,{...launch,dryRun:true,options:{quantization:'none',launchMode:'from_start'}},fast);assert.equal(r.executed,false);assert.equal(r.verified,false);assert.ok(!f.clips['track-0'][17].isPlaying);assert.deepEqual(f.commands.find(r=>r.op==='scenePlayback').options,{quantization:'none',launchMode:'from_start'});});
test('scene mismatch, root change or unknown execution preserves receipt and never replays',async()=>{for(const options of [{mismatch:true},{foreign:true},{unknown:true}]){const f=fixture(options),r=await controlScenePlayback(f.service,launch,fast);assert.equal(r.verified,false);assert.equal(r.executed,options.unknown?null:true);assert.equal(r.noAutomaticRetry,true);assert.equal(f.commands.filter(r=>r.op==='scenePlayback').length,1);if(options.foreign)assert.ok(!f.commands.slice(f.commands.findIndex(r=>r.op==='scenePlayback')+1).some(r=>r.op==='page')); }});

test('MCP scene playback tool handlers read state and route launch/stop dry-runs without mutation',async()=>{
 const getHandler=definitions.find(item=>item.name==='bitwig_get_scene_playback').handler,getFixture=fixture(),inventory=await getHandler(getFixture.service,{});
 assert.equal(inventory.complete,true);assert.equal(Object.keys(inventory.clips).length,2);assert.equal(getFixture.commands.filter(r=>r.op==='scenePlayback').length,0);
 const launchHandler=definitions.find(item=>item.name==='bitwig_launch_scene'),launchArgs=z.object(launchHandler.schema).strict().parse({sceneIndex:17,expectedName:'Scene 17',expectedCount:35,confirm:true,dryRun:true});
 const launchFixture=fixture(),launched=await launchHandler.handler(launchFixture.service,launchArgs),launchCommand=launchFixture.commands.find(r=>r.op==='scenePlayback');
 assert.equal(launched.executed,false);assert.equal(launched.verified,false);assert.equal(launchCommand.action,'launch');assert.equal(launchCommand.dryRun,true);assert.equal(launchFixture.commands.filter(r=>r.op==='scenePlayback').length,1);
 const stopHandler=definitions.find(item=>item.name==='bitwig_stop_launcher'),stopArgs=z.object(stopHandler.schema).strict().parse({expectedTrackIds:['track-0','track-1'],expectedCount:35,confirm:true,dryRun:true});
 const stopFixture=fixture(),stopped=await stopHandler.handler(stopFixture.service,stopArgs),stopCommand=stopFixture.commands.find(r=>r.op==='scenePlayback');
 assert.equal(stopped.executed,false);assert.equal(stopped.verified,false);assert.equal(stopCommand.action,'stopLauncher');assert.equal(stopCommand.dryRun,true);assert.equal(stopFixture.commands.filter(r=>r.op==='scenePlayback').length,1);
});
test('scene playback tools pass valid calls through the registered MCP SDK client',async()=>{
 const f=fixture(),session=await connectOfflineMcpClient(f.service);
 try{
  const getResponse=await session.client.callTool({name:'bitwig_get_scene_playback',arguments:{}});
  assert.notEqual(getResponse.isError,true);
  assert.equal(getResponse.structuredContent.complete,true);
  assert.equal(Object.keys(getResponse.structuredContent.clips).length,2);
  assert.equal(f.commands.filter(r=>r.op==='scenePlayback').length,0);

  const launchResponse=await session.client.callTool({name:'bitwig_launch_scene',arguments:{sceneIndex:17,expectedName:'Scene 17',expectedCount:35,confirm:true,dryRun:true}});
  assert.notEqual(launchResponse.isError,true);
  assert.equal(launchResponse.structuredContent.executed,false);
  assert.equal(launchResponse.structuredContent.verified,false);
  const launchCommand=f.commands.find(r=>r.op==='scenePlayback');
  assert.equal(launchCommand.action,'launch');
  assert.equal(launchCommand.dryRun,true);

  const stopResponse=await session.client.callTool({name:'bitwig_stop_launcher',arguments:{expectedTrackIds:['track-0','track-1'],expectedCount:35,confirm:true,dryRun:true}});
  assert.notEqual(stopResponse.isError,true);
  assert.equal(stopResponse.structuredContent.executed,false);
  assert.equal(stopResponse.structuredContent.verified,false);
  const stopCommand=f.commands.filter(r=>r.op==='scenePlayback').at(-1);
  assert.equal(stopCommand.action,'stopLauncher');
  assert.equal(stopCommand.dryRun,true);
  assert.equal(f.commands.filter(r=>r.op==='scenePlayback').length,2);
 }finally{await session.close();}
});
test('launcher stop needs complete unique ids, stops all slots and already stopped sends no setter',async()=>{for(const ids of [['track-0'],['track-0','track-0']]){const f=fixture({alreadyPlaying:true}),r=await controlScenePlayback(f.service,{...launch,action:'stopLauncher',expectedTrackIds:ids},fast);assert.equal(r.executed,false);assert.equal(r.error.code,'STALE_TARGET');assert.ok(!f.commands.some(r=>r.op==='scenePlayback'));}for(const active of [false,true]){const f=fixture({alreadyPlaying:active}),r=await controlScenePlayback(f.service,{...launch,action:'stopLauncher',expectedTrackIds:['track-1','track-0']},fast);assert.equal(r.verified,true);assert.equal(r.executed,active);assert.ok(r.after.clips['track-0'].every(s=>s.isPlaying===false&&s.isPlaybackQueued===false));assert.equal(f.commands.filter(r=>r.op==='scenePlayback'&&!r.dryRun).length,active?1:0);}});
test('scene start does not hide metadata or unrelated track changes in a matching target',async()=>{const f=fixture(),before=await getScenePlayback(f.service);for(const rows of Object.values(f.clips))rows[17].isPlaying=true;const after=await getScenePlayback(f.service);after.playback.isPlaying=true;assert.equal(sceneLaunchMatch(before,after,17),true);after.clips['track-1'][18].hasContent=true;assert.equal(sceneLaunchMatch(before,after,17),false);});

test('registered bitwig_launch_scene starts its guarded synthetic target and a separate SDK bitwig_get_scene_playback call confirms the playback matrix',async()=>{
 const f=fixture(),session=await connectOfflineMcpClient(f.service);
 try{
  const before=await session.client.callTool({name:'bitwig_get_scene_playback',arguments:{}});
  assert.equal(before.isError,false);
  assert.equal(before.structuredContent.complete,true);
  assert.equal(before.structuredContent.clips['track-0'][17].isPlaying,false);
  assert.equal(before.structuredContent.nativeBitwigVerified,undefined,
   'the registered scene getter reads the in-memory fixture, not native Bitwig');

  const launchResponse=await session.client.callTool({
   name:'bitwig_launch_scene',
   arguments:{sceneIndex:17,expectedName:'Scene 17',expectedCount:35,confirm:true,dryRun:false,waitMs:100},
  });
  assert.equal(launchResponse.isError,false,JSON.stringify(launchResponse.structuredContent));
  assert.equal(launchResponse.structuredContent.success,true);
  assert.equal(launchResponse.structuredContent.verified,true);
  assert.equal(launchResponse.structuredContent.executed,true);
  assert.equal(launchResponse.structuredContent.state,'TARGET_STATE_VERIFIED');
  assert.equal(launchResponse.structuredContent.nativeBitwigVerified,false);
  assert.equal(f.commands.filter(command=>command.op==='scenePlayback'&&!command.dryRun).length,1,
   'exactly one synthetic scene launch command is dispatched');

  const after=await session.client.callTool({name:'bitwig_get_scene_playback',arguments:{}});
  assert.equal(after.isError,false,JSON.stringify(after.structuredContent));
  assert.equal(after.structuredContent.complete,true);
  assert.equal(after.structuredContent.clips['track-0'][17].isPlaying,true);
  assert.equal(after.structuredContent.clips['track-1'][17].isPlaying,true);
  assert.equal(f.commands.filter(command=>command.op==='scenePlayback'&&!command.dryRun).length,1,
   'the independent getter performs no additional playback command');
 }finally{await session.close();}
});

test('registered bitwig_stop_launcher stops every synthetic slot and a separate scene-playback getter confirms the matrix without stopping transport',async()=>{
 const f=fixture({alreadyPlaying:true}),session=await connectOfflineMcpClient(f.service);
 try{
  const before=await session.client.callTool({name:'bitwig_get_scene_playback',arguments:{}});
  assert.equal(before.isError,false);
  assert.equal(before.structuredContent.complete,true);
  assert.equal(before.structuredContent.clips['track-0'][17].isPlaying,true);
  assert.equal(before.structuredContent.clips['track-1'][17].isPlaying,true);

  const stopped=await session.client.callTool({name:'bitwig_stop_launcher',arguments:{
   expectedTrackIds:['track-0','track-1'],expectedCount:35,waitMs:100,confirm:true,dryRun:false,
  }});
  assert.equal(stopped.isError,false,JSON.stringify(stopped.structuredContent));
  assert.equal(stopped.structuredContent.success,true);
  assert.equal(stopped.structuredContent.verified,true);
  assert.equal(stopped.structuredContent.executed,true);
  assert.notEqual(stopped.structuredContent.executionUnknown,true);
  assert.equal(stopped.structuredContent.state,'TARGET_STATE_VERIFIED');
  assert.notEqual(stopped.structuredContent.nativeBitwigVerified,true,
   'the registered tool makes no claim that native Bitwig executed the stop');
  assert.deepEqual(f.commands.filter(command=>command.op==='scenePlayback').map(command=>command.action),['stopLauncher'],
   'one synthetic launcher stop is dispatched; the registered getter adds no playback mutation');

  const after=await session.client.callTool({name:'bitwig_get_scene_playback',arguments:{}});
  assert.equal(after.isError,false,JSON.stringify(after.structuredContent));
  assert.equal(after.structuredContent.complete,true);
  for(const trackId of ['track-0','track-1']){
   assert.ok(after.structuredContent.clips[trackId].every(slot=>
    slot.isPlaying===false&&slot.isPlaybackQueued===false&&slot.isRecording===false&&
    slot.isRecordingQueued===false&&slot.isStopQueued===false,
   ),`${trackId} has no remaining playing, queued, recording or stop-queued slots`);
  }
  assert.equal(after.structuredContent.playback.isPlaying,true,
   'stopping the launcher leaves transport playback unchanged');
  assert.equal(f.commands.filter(command=>command.op==='scenePlayback').length,1);
 }finally{await session.close();}
});
