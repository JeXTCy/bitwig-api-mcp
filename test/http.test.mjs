import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { z } from 'zod';
import { startServer, definitions, createService } from '../src/server.mjs';
import { startIsolatedServer } from './fixtures/isolated-server.mjs';
import { compileProduction } from '../src/legacy/production.mjs';
import { resolveBatchArguments, validateResolvedBatchStep } from '../src/legacy/batch.mjs';
import { addClipSlotProtocol } from './fixtures/clip-slot-protocol.mjs';
import { syntheticTrackReceipt, syntheticLauncherReceipt } from './fixtures/launcher-inventory-protocol.mjs';
import { addTrackBankProtocolMock } from './fixtures/track-bank-protocol-mock.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

class OfflineBridge extends EventEmitter { connected = false; state = null; callCount = 0; async call() { this.callCount++; const e = new Error('not connected'); e.code = 'EXTENSION_NOT_CONNECTED'; throw e; } }
function clipService({scene=17,channel='track-id',content=false,playing=false,recording=false,queued=false,name='Bass'}={}) {
  const commands=[];
  const service={commands,async focusTrack(){return {id:'track-id'};},async page(path,value){commands.push({op:'page',path,value});},async read(path){
    const values={'cursorTrack.clipLauncherSlotBank.itemCount':32,'cursorTrack.channelId':channel,'cursorTrack.clips.1.sceneIndex':scene,'cursorTrack.clips.1.hasContent':content,'cursorTrack.clips.1.name':name,'cursorTrack.clips.1.isPlaying':playing,'cursorTrack.clips.1.isRecording':recording,'cursorTrack.clips.1.isPlaybackQueued':queued,'cursorTrack.clips.1.isRecordingQueued':false,'cursorTrack.clips.1.color':[0.1,0.2,0.3,1]};
    if(!(path in values))throw new Error(`Unexpected read: ${path}`);return {value:values[path],context:'live-context'};
  },async call(command){commands.push(command);return {success:true,data:{context:'live-context'}};},async invoke(path,method,args,verifyPath,expected,options){commands.push({op:'invoke',path,method,args,verifyPath,expected,...options});return {success:true,verified:false,executed:false,state:'DRY_RUN'};}};
  return addClipSlotProtocol(service,{project:'New 1'});
}
test('clip paging must confirm actual scene and track before any clip mutation',async()=>{
  const handler=definitions.find(t=>t.name==='bitwig_create_note_clip').handler;
  for(const options of [{scene:1},{channel:'other-track'}]){
    const service=clipService(options);await assert.rejects(handler(service,{track:{id:'track-id'},sceneIndex:17,lengthBeats:16,confirm:true,dryRun:true}),e=>e.code==='STALE_TARGET');
    assert.ok(!service.commands.some(c=>c.op==='invoke'));
  }
});
test('clip creation carries controller-thread scene, channel, existence and empty-slot guards',async()=>{
  const service=clipService();await definitions.find(t=>t.name==='bitwig_create_note_clip').handler(service,{track:{id:'track-id'},sceneIndex:17,lengthBeats:16,confirm:true,dryRun:true});
  const command=service.commands.find(c=>c.op==='invoke');assert.equal(command.path,'cursorTrack.clips.1');assert.equal(command.context,'live-context');
  assert.deepEqual(command.preconditions.filter(p=>!p.path.startsWith('project.')&&p.path!=='application.projectName'&&!p.path.startsWith('cursorTrack.clipLauncherSlotBank')).map(p=>[p.path,p.value]),[['cursorTrack.channelId','track-id'],['cursorTrack.exists',true],['cursorTrack.clips.1.sceneIndex',17],['cursorTrack.clips.1.exists',true],['cursorTrack.clips.1.hasContent',false]]);
});
test('clip launch requires nonempty guarded slot and binding failure leaves pinned cursor untouched',async()=>{
  const service=clipService({content:true});await definitions.find(t=>t.name==='bitwig_launch_clip').handler(service,{track:{id:'track-id'},sceneIndex:17,dryRun:true});
  assert.deepEqual(service.commands.find(c=>c.op==='invoke').preconditions.at(-1),{path:'cursorTrack.clips.1.hasContent',value:true});
  const empty=clipService();await assert.rejects(definitions.find(t=>t.name==='bitwig_bind_note_clip').handler(empty,{track:{id:'track-id'},sceneIndex:17}),e=>e.code==='CLIP_NOT_FOUND');assert.ok(!empty.commands.some(c=>c.op==='invoke'));
});
const clipControl=arguments_=>({track:{id:'track-id'},sceneIndex:17,expectedName:'Bass',confirm:true,dryRun:true,...arguments_});
test('clip control rejects stale names, unintended overwrite and active deletion before mutation',async()=>{
  const handler=definitions.find(t=>t.name==='bitwig_control_clip').handler;
  for(const [settings,args,code] of [[{name:'Other'},{action:'delete'},'STALE_TARGET'],[{content:true},{action:'record'},'CLIP_OVERWRITE_FORBIDDEN'],[{content:true,playing:true},{action:'delete'},'CLIP_ACTIVE']]){
    const service=clipService(settings);await assert.rejects(handler(service,clipControl(args)),e=>e.code===code);assert.ok(!service.commands.some(c=>c.op==='invoke'));
  }
  const permitted=clipService({content:true});await handler(permitted,clipControl({action:'record',allowOverwrite:true}));assert.equal(permitted.commands.find(c=>c.op==='invoke').verifyPath,'cursorTrack.clips.1.isRecording');
});
test('clip stop cannot stop another playing clip when target is only queued or already idle',async()=>{
  const handler=definitions.find(t=>t.name==='bitwig_control_clip').handler,queued=clipService({content:true,queued:true});
  await assert.rejects(handler(queued,clipControl({action:'stop'})),e=>e.code==='CLIP_STOP_REQUIRES_ACTIVE_TARGET');assert.ok(!queued.commands.some(c=>c.op==='invoke'));
  const idle=clipService({content:true});const result=await handler(idle,clipControl({action:'stop',dryRun:false}));assert.equal(result.executed,false);assert.equal(result.alreadyStopped,true);assert.equal(idle.commands.find(c=>c.op==='invoke').dryRun,true);
});
test('clip delete and color carry exact name/content guards; rename dry run never binds another cursor',async()=>{
  const handler=definitions.find(t=>t.name==='bitwig_control_clip').handler,del=clipService({content:true});await handler(del,clipControl({action:'delete'}));
  const command=del.commands.find(c=>c.op==='invoke');assert.equal(command.method,'deleteObject');assert.equal(command.expected,false);assert.ok(command.preconditions.some(p=>p.path==='cursorTrack.clips.1.name'&&p.value==='Bass'));
  const color=clipService({content:true});color.set=async(path,value,options)=>{color.commands.push({op:'set',path,value,...options});return {success:true};};await handler(color,clipControl({action:'color',color:[1,0,0,1]}));assert.deepEqual(color.commands.find(c=>c.op==='set').expectedCurrent,[0.1,0.2,0.3,1]);assert.ok(color.commands.find(c=>c.op==='set').preconditions.length>=6);
  const rename=clipService({content:true});await handler(rename,clipControl({action:'rename',newName:'Bass Two'}));assert.ok(!rename.commands.some(c=>c.op==='invoke'));
});
test('active clip stop needs independent slot readback after the track response',async()=>{
  const handler=definitions.find(t=>t.name==='bitwig_control_clip').handler;
  for(const stopped of [false,true]){
    const service=clipService({content:true,playing:true});const originalRead=service.read;let invoked=false;
    service.read=async path=>invoked&&stopped&&path==='cursorTrack.clips.1.isPlaying'?{value:false,context:'live-context'}:originalRead(path);
    service.invoke=async(path,method,args,verifyPath,expected,options)=>{invoked=true;service.commands.push({op:'invoke',path,method,verifyPath,expected,...options});return {success:true,verified:true,executed:true};};
    const result=await handler(service,clipControl({action:'stop',dryRun:false}));assert.equal(result.verified,stopped);assert.equal(result.success,stopped);
    const command=service.commands.find(c=>c.op==='invoke');assert.equal(command.path,'cursorTrack');assert.ok(command.preconditions.some(c=>c.path==='cursorTrack.clips.1.isPlaying'&&c.value===true));
  }
});
function cursorBindingService({wrongScene=false,wrongContext=false,nativeFailure=false}={}){
 const s=clipService({content:true}),oldRead=s.read;let bindings=0;
 s.read=async path=>{const values={'application.projectName':'New 1','clip.track.channelId':'track-id','clip.clipLauncherSlot.sceneIndex':wrongScene?1:17,'clip.isPinned':true};return path in values?{value:values[path],context:'live-context'}:oldRead(path);};
 s.call=async command=>{s.commands.push(command);if(command.op==='bindNoteCursor'){bindings++;return nativeFailure?{success:false,verified:false,executed:null,state:'EXECUTION_UNKNOWN',error:{code:'EXECUTION_UNKNOWN'}}:{success:true,verified:true,executed:true,context:'live-context'};}return{success:true,data:{context:wrongContext&&command.path==='clip'?'changed':'live-context'}};};
 addClipSlotProtocol(s,{project:'New 1'});
 return {s,get bindings(){return bindings;}};
}
test('note cursor binding delegates guarded editor navigation once and independently verifies pinned context',async()=>{const f=cursorBindingService(),r=await definitions.find(t=>t.name==='bitwig_bind_note_clip').handler(f.s,{track:{id:'track-id'},sceneIndex:17});assert.equal(r.verified,true);assert.equal(f.bindings,1);const native=f.s.commands.find(c=>c.op==='bindNoteCursor');assert.equal(native.project,'New 1');assert.equal(native.trackId,'track-id');assert.equal(native.sceneIndex,17);assert.deepEqual(native.preconditions.slice(-2).map(c=>[c.path,c.value]),[['cursorTrack.clips.1.hasContent',true],['cursorTrack.clips.1.name','Bass']]);assert.ok(!f.s.commands.some(c=>c.op==='invoke'));});
test('bitwig_bind_note_clip passes its synthetic cursor binding through the MCP SDK client',async()=>{
 const fixture=cursorBindingService(),tool=definitions.find(item=>item.name==='bitwig_bind_note_clip');
 const input=z.object(tool.schema).strict().parse({track:{id:'track-id'},sceneIndex:17});
 const session=await connectOfflineMcpClient(fixture.s);
 try{
  const response=await session.client.callTool({name:'bitwig_bind_note_clip',arguments:input});
  assert.equal(response.isError,false);const {requestId,...result}=response.structuredContent;assert.match(requestId,/^[0-9a-f-]{36}$/i);
  assert.equal(result.success,true);assert.equal(result.verified,true);assert.equal(result.bindingRoot,'clip');
  assert.equal(fixture.bindings,1);
  const native=fixture.s.commands.find(command=>command.op==='bindNoteCursor');assert.ok(native);
  assert.equal(native.project,'New 1');assert.equal(native.trackId,'track-id');assert.equal(native.sceneIndex,17);assert.equal(native.cursor,'track');
  assert.deepEqual(native.preconditions.slice(-2).map(condition=>[condition.path,condition.value]),[['cursorTrack.clips.1.hasContent',true],['cursorTrack.clips.1.name','Bass']]);
  assert.equal(fixture.s.commands.filter(command=>command.op==='bindNoteCursor').length,1);
  assert.ok(!fixture.s.commands.some(command=>command.op==='invoke'));
  assert.equal(fixture.s.bridge.connected,false);
 }finally{await session.close();}
});
test('bitwig_bind_note_clip is followed by an independent bitwig_get_notes readback for the bound track and scene context',async()=>{
 const fixture=cursorBindingService(),service=fixture.s,baseCall=service.call.bind(service);
 let boundClip=null;
 const notesByClip=new Map([
  ['track-id:17',[{channel:0,step:2,pitch:48,state:'NoteOn',velocity:0.7,duration:0.25,pressure:0}]],
  ['track-id:18',[{channel:0,step:2,pitch:76,state:'NoteOn',velocity:0.5,duration:0.5,pressure:0}]],
 ]);
 const dispatched=[];
 service.call=async command=>{
  dispatched.push(structuredClone(command));
  if(command.op==='bindNoteCursor'){
   const result=await baseCall(command);
   if(result.success===true)boundClip={trackId:command.trackId,sceneIndex:command.sceneIndex,context:result.context};
   return result;
  }
  if(command.op==='notes'){
   assert.deepEqual(boundClip,{trackId:'track-id',sceneIndex:17,context:'live-context'},'the note getter must follow the successfully bound target context');
   assert.equal(command.cursor,'track');
   assert.equal(command.context,boundClip.context);
   const notes=structuredClone(notesByClip.get(`${boundClip.trackId}:${boundClip.sceneIndex}`));
   assert.ok(notes,'the synthetic getter resolves notes from the bound track/scene tuple');
   return{
    success:true,verified:false,executed:false,executionUnknown:false,
    state:'OFFLINE_SYNTHETIC_ONLY',verificationScope:'offline_in_memory_bound_clip_only',nativeBitwigVerified:false,
    data:{cursor:command.cursor,context:command.context,notesReadbackVerified:true,contextUnchanged:true,matchingReadPasses:2,
     grid:{scopeVerified:true,navigationExecutionUnknown:false},notes},
   };
  }
  return baseCall(command);
 };
 const bindTool=definitions.find(item=>item.name==='bitwig_bind_note_clip'),notesTool=definitions.find(item=>item.name==='bitwig_get_notes');
 assert.ok(bindTool);assert.ok(notesTool);
 const bindInput=z.object(bindTool.schema).strict().parse({track:{id:'track-id'},sceneIndex:17,cursor:'track'});
 const notesInput=z.object(notesTool.schema).strict().parse({cursor:'track',context:'live-context',channel:0});
 const session=await connectOfflineMcpClient(service);
 try{
  const bind=await session.client.callTool({name:bindTool.name,arguments:bindInput});
  assert.equal(bind.isError,false);assert.equal(bind.structuredContent.success,true);assert.equal(bind.structuredContent.verified,true);
  assert.equal(bind.structuredContent.bindingRoot,'clip');assert.equal(bind.structuredContent.context,'live-context');
  assert.equal(fixture.bindings,1,'binding dispatch happens exactly once');

  const readback=await session.client.callTool({name:notesTool.name,arguments:notesInput});
  assert.equal(readback.isError,false,JSON.stringify(readback.structuredContent));
  assert.equal(readback.structuredContent.verified,false,'the public note getter does not claim stable clip identity');
  assert.notEqual(readback.structuredContent.clipIdentityVerified,true,'the public note getter does not claim a stable clip identity');
  assert.equal(readback.structuredContent.nativeBitwigVerified,false);
  assert.equal(readback.structuredContent.verificationScope,'offline_in_memory_bound_clip_only');
  assert.equal(readback.structuredContent.data.context,'live-context');
  assert.deepEqual(readback.structuredContent.data.notes,[{channel:0,step:2,pitch:48,state:'NoteOn',velocity:0.7,duration:0.25,pressure:0}]);
  assert.deepEqual(dispatched.filter(command=>command.op==='bindNoteCursor').map(({trackId,sceneIndex,cursor})=>({trackId,sceneIndex,cursor})),[
   {trackId:'track-id',sceneIndex:17,cursor:'track'},
  ]);
  assert.deepEqual(dispatched.filter(command=>command.op==='notes').map(({cursor,context,channel})=>({cursor,context,channel})),[
   {cursor:'track',context:'live-context',channel:0},
  ]);
  assert.equal(service.bridge.connected,false,'the SDK fixture is disconnected from Bitwig');
 }finally{await session.close();}
});
test('note cursor binding rejects independent stale scene or context without repeating navigation',async()=>{for(const options of [{wrongScene:true},{wrongContext:true}]){const f=cursorBindingService(options),result=await definitions.find(t=>t.name==='bitwig_bind_note_clip').handler(f.s,{track:{id:'track-id'},sceneIndex:17});assert.equal(result.error.code,'STALE_TARGET');assert.equal(result.executed,true);assert.equal(result.executionUnknown,false);assert.equal(result.executionScope,'note_cursor_navigation_only');assert.equal(f.bindings,1);}});
test('note cursor binding retains native execution uncertainty and never retries',async()=>{const f=cursorBindingService({nativeFailure:true}),result=await definitions.find(t=>t.name==='bitwig_bind_note_clip').handler(f.s,{track:{id:'track-id'},sceneIndex:17});assert.equal(result.error.code,'EXECUTION_UNKNOWN');assert.equal(result.executed,null);assert.equal(result.executionUnknown,true);assert.equal(f.bindings,1);});
test('selection note binding verifies its own public cursor and never borrows track pin state',async()=>{
 const f=cursorBindingService(),original=f.s.read,reads=[];
 f.s.read=async path=>{reads.push(path);if(path==='launcherSelection.track.channelId')return {value:'track-id'};if(path==='launcherSelection.slot.sceneIndex')return {value:17};if(path==='clip.isPinned')throw new Error('Selection mode has no pin');return original(path);};
 const r=await definitions.find(t=>t.name==='bitwig_bind_note_clip').handler(f.s,{track:{id:'track-id'},sceneIndex:17,cursor:'selection'});
 assert.equal(r.verified,true);assert.equal(r.pinSupported,false);assert.equal(r.bindingRoot,'launcherSelection');assert.equal(f.bindings,1);assert.equal(f.s.commands.find(c=>c.op==='bindNoteCursor').cursor,'selection');assert.ok(reads.includes('launcherSelection.slot.sceneIndex'));assert.ok(!reads.includes('clip.isPinned'));
});
test('selection binding refuses mismatching independent owner without retry or note write',async()=>{
 const f=cursorBindingService(),original=f.s.read;f.s.read=async path=>path==='launcherSelection.track.channelId'?{value:'foreign'}:original(path);
 const result=await definitions.find(t=>t.name==='bitwig_bind_note_clip').handler(f.s,{track:{id:'track-id'},sceneIndex:17,cursor:'selection'});assert.equal(result.error.code,'STALE_TARGET');assert.equal(result.executed,true);assert.equal(result.executionUnknown,false);assert.equal(f.bindings,1);assert.ok(!f.s.commands.some(c=>['writeNotes','editNotes','deleteNotes'].includes(c.op)));
});
test('note tools schema-validate explicit selection requests before native dispatch',async()=>{
 const cases=[
  ['bitwig_get_notes','notes',{cursor:'selection',context:'selection-context',channel:15}],
  ['bitwig_set_notes','writeNotes',{cursor:'selection',context:'selection-context',confirm:true,notes:[{step:3,pitch:64,velocity:96,duration:0.5}]}],
  ['bitwig_edit_notes','editNotes',{cursor:'selection',context:'selection-context',confirm:true,notes:[{step:3,pitch:64,expectedCurrent:{velocity:0.5},changes:{velocity:0.75}}]}],
  ['bitwig_delete_notes','deleteNotes',{cursor:'selection',context:'selection-context',confirm:true,notes:[{step:3,pitch:64,expectedCurrent:{velocity:0.5}}]}],
 ];
 for(const [tool,op,input] of cases){
  const definition=definitions.find(t=>t.name===tool);assert.ok(definition,tool+' is registered');
  const parsed=z.object(definition.schema).strict().parse(input),commands=[],s={call:async command=>{commands.push(command);return {success:true};}};
  await definition.handler(s,parsed);
  assert.deepEqual(commands,[{op,...parsed}]);
 }
 const deleteDefinition=definitions.find(t=>t.name==='bitwig_delete_notes');
 assert.throws(()=>z.object(deleteDefinition.schema).strict().parse({cursor:'selection',context:'selection-context',confirm:true,notes:[]}));
 assert.throws(()=>z.object(deleteDefinition.schema).strict().parse({cursor:'selection',context:'selection-context',confirm:true,notes:[{step:3,pitch:64}]}));
});
function launcherService({count=35,wrongPage=false}={}){
  let position=7;const commands=[],scope={project:'Project',projectRootId:'root'};
  return {commands,async read(path){const values={'project.getRootTrackGroup.channelId':'root','project.getRootTrackGroup.exists':true,'application.projectName':'Project'};return {value:path in values?values[path]:path.endsWith('.itemCount')?count:position,observedRevision:1};},async page(path,value){position=value;commands.push({op:'page',path,value});},async call(command){commands.push(command);if(command.op==='tracks')return syntheticTrackReceipt(scope,[{id:'own-id',handle:'tracks.7'}],{count:16});const items=command.op==='launcherItems'?Array.from({length:command.limit},(_,i)=>({sceneIndex:command.offset+i+(wrongPage?1:0),name:`Scene ${command.offset+i}`})):[];return syntheticLauncherReceipt(scope,{...command,count,offset:position,items,itemsIncluded:command.op==='launcherItems'});}};
}
test('clip inventory pages the explicit track bank without shared cursor navigation',async()=>{const service=launcherService();service.track=async()=>({id:'own-id',handle:'tracks.7'});const r=await definitions.find(t=>t.name==='bitwig_list_clips').handler(service,{track:{id:'own-id'},offset:0,limit:128});assert.equal(r.complete,true);assert.equal(r.items.length,35);assert.equal(r.trackId,'own-id');assert.ok(service.commands.filter(c=>c.op==='launcherItems').every(c=>c.trackPath==='tracks.7'&&c.trackId==='own-id'));assert.ok(service.commands.filter(c=>c.op==='page').every(c=>c.path==='tracks.7.clipLauncherSlotBank.scrollPosition'));assert.ok(!service.commands.some(c=>c.op==='targetTrack'));assert.equal(service.commands.filter(c=>c.op==='page').at(-1).value,7);});
test('scene inventory pages across bank windows, reports partial ranges and restores previous viewport',async()=>{
  const handler=definitions.find(t=>t.name==='bitwig_list_scenes').handler,service=launcherService();const result=await handler(service,{offset:0,limit:128});assert.equal(result.complete,true);assert.equal(result.items.length,35);assert.deepEqual(service.commands.filter(c=>c.op==='launcherItems').map(c=>[c.offset,c.limit]),[[0,16],[16,16],[32,3]]);assert.equal(service.commands.filter(c=>c.op==='page').at(-1).value,7);
  const partial=launcherService();const range=await handler(partial,{offset:17,limit:2});assert.equal(range.complete,false);assert.deepEqual(range.items.map(x=>x.sceneIndex),[17,18]);assert.equal(partial.commands.find(c=>c.op==='launcherItems').limit,2);
  const wrong=launcherService({wrongPage:true});await assert.rejects(handler(wrong,{offset:0,limit:128}),e=>e.code==='SNAPSHOT_INCOMPLETE');assert.equal(wrong.commands.filter(c=>c.op==='page').at(-1).value,7);
});
test('read-only clip and scene inventory tools pass through the MCP SDK client',async t=>{
 await t.test('bitwig_list_clips',async()=>{
  const tool=definitions.find(item=>item.name==='bitwig_list_clips'),input=z.object(tool.schema).strict().parse({track:{id:'own-id'},offset:0,limit:128});
  const service=launcherService();service.track=async()=>({id:'own-id',handle:'tracks.7'});
  const session=await connectOfflineMcpClient(service);
  try{
   const response=await session.client.callTool({name:'bitwig_list_clips',arguments:input});
   assert.equal(response.isError,false);const {requestId,...result}=response.structuredContent;assert.match(requestId,/^[0-9a-f-]{36}$/i);
   assert.equal(result.success,true);assert.equal(result.verified,true);assert.equal(result.complete,true);assert.equal(result.items.length,35);assert.equal(result.trackId,'own-id');
   assert.ok(service.commands.filter(command=>command.op==='launcherItems').every(command=>command.trackPath==='tracks.7'&&command.trackId==='own-id'));
   assert.equal(service.commands.filter(command=>command.op==='page').at(-1).value,7);
   assert.ok(!service.commands.some(command=>['targetTrack','invoke'].includes(command.op)));
  }finally{await session.close();}
 });

 await t.test('bitwig_list_scenes',async()=>{
  const tool=definitions.find(item=>item.name==='bitwig_list_scenes'),input=z.object(tool.schema).strict().parse({offset:0,limit:128});
  const service=launcherService(),session=await connectOfflineMcpClient(service);
  try{
   const response=await session.client.callTool({name:'bitwig_list_scenes',arguments:input});
   assert.equal(response.isError,false);const {requestId,...result}=response.structuredContent;assert.match(requestId,/^[0-9a-f-]{36}$/i);
   assert.equal(result.success,true);assert.equal(result.verified,true);assert.equal(result.complete,true);assert.equal(result.items.length,35);
   assert.deepEqual(service.commands.filter(command=>command.op==='launcherItems').map(command=>[command.offset,command.limit]),[[0,16],[16,16],[32,3]]);
   assert.equal(service.commands.filter(command=>command.op==='page').at(-1).value,7);
   assert.ok(!service.commands.some(command=>['targetTrack','invoke'].includes(command.op)));
  }finally{await session.close();}
 });
});

test('clip mutations with existing safe fixtures pass through MCP SDK only as dry-runs',async t=>{
 await t.test('bitwig_create_note_clip',async()=>{
  const tool=definitions.find(item=>item.name==='bitwig_create_note_clip');
  const input=z.object(tool.schema).strict().parse({track:{id:'track-id'},sceneIndex:17,lengthBeats:16,confirm:true,dryRun:true});
  const service=clipService(),session=await connectOfflineMcpClient(service);
  try{
   const response=await session.client.callTool({name:'bitwig_create_note_clip',arguments:input});
   assert.equal(response.isError,false);const {requestId,...result}=response.structuredContent;assert.match(requestId,/^[0-9a-f-]{36}$/i);
   assert.equal(result.success,true);assert.equal(result.verified,false);assert.equal(result.executed,false);assert.equal(result.state,'DRY_RUN');
   const invoke=service.commands.find(command=>command.op==='invoke');assert.ok(invoke);assert.equal(invoke.method,'createEmptyClip');assert.equal(invoke.dryRun,true);
  }finally{await session.close();}
 });

 await t.test('bitwig_control_clip delete',async()=>{
  const tool=definitions.find(item=>item.name==='bitwig_control_clip');
  const input=z.object(tool.schema).strict().parse(clipControl({action:'delete',dryRun:true}));
  const service=clipService({content:true}),session=await connectOfflineMcpClient(service);
  try{
   const response=await session.client.callTool({name:'bitwig_control_clip',arguments:input});
   assert.equal(response.isError,false);const {requestId,...result}=response.structuredContent;assert.match(requestId,/^[0-9a-f-]{36}$/i);
   assert.equal(result.success,true);assert.equal(result.executed,false);assert.equal(result.state,'DRY_RUN');
   const invoke=service.commands.find(command=>command.op==='invoke');assert.ok(invoke);assert.equal(invoke.method,'deleteObject');assert.equal(invoke.dryRun,true);
  }finally{await session.close();}
 });

 await t.test('bitwig_launch_clip',async()=>{
  const tool=definitions.find(item=>item.name==='bitwig_launch_clip');
  const input=z.object(tool.schema).strict().parse({track:{id:'track-id'},sceneIndex:17,dryRun:true});
  const service=clipService({content:true}),session=await connectOfflineMcpClient(service);
  try{
   const response=await session.client.callTool({name:'bitwig_launch_clip',arguments:input});
   assert.equal(response.isError,false);const {requestId,...result}=response.structuredContent;assert.match(requestId,/^[0-9a-f-]{36}$/i);
   assert.equal(result.success,true);assert.equal(result.executed,false);assert.equal(result.state,'DRY_RUN');
   const invoke=service.commands.find(command=>command.op==='invoke');assert.ok(invoke);assert.equal(invoke.method,'launch');assert.equal(invoke.dryRun,true);
   assert.ok(invoke.preconditions.some(condition=>condition.path==='cursorTrack.clips.1.hasContent'&&condition.value===true));
  }finally{await session.close();}
 });
});
test('calculated setter value cannot be overwritten by original tool options', async () => {
  const commands=[];const service=createService({async call(command){commands.push(command);return command.op==='read'?{success:true,value:0.25,context:'target'}:{success:true,verified:true,actual:command.value};}});
  await service.set('tracks.0.volume',0.5,{value:0.1,path:'wrong'});
  assert.equal(commands[1].value,0.5);assert.equal(commands[1].path,'tracks.0.volume');assert.equal(commands[1].context,'target');
});
test('flat track bank can include master without duplicating master target',async()=>{
  const service=createService(addTrackBankProtocolMock({async call(command){
    if(command.op==='read')return {success:true,verified:true,value:({'project.getRootTrackGroup.channelId':'root','project.getRootTrackGroup.exists':true,'application.projectName':'Project'})[command.path]??(command.path.endsWith('itemCount')?2:0),context:'target',observedRevision:1};
    if(command.op==='tracks')return {success:true,data:[{id:'track',index:0,name:'Track',handle:'tracks.0'},{id:'master',index:1,name:'Master',handle:'tracks.1'}]};
    if(command.op==='master')return {success:true,data:{id:'master',index:1,name:'Master',handle:'master',isMaster:true}};
    throw new Error('Unexpected command');
  }}));
  const list=await service.listTracks();assert.equal(list.count,1);assert.equal(list.bankItemCount,2);assert.deepEqual(list.tracks.map(t=>t.id),['track']);assert.equal((await service.track({id:'master'})).isMaster,true);
});
test('natural display mismatch fails transaction even when normalized setter readback agrees',async()=>{
  const transactionId='11111111-1111-4111-8111-111111111111',rootId='22222222-2222-4222-8222-222222222222',instanceId='33333333-3333-4333-8333-333333333333',buildId='a'.repeat(64);
  const service=createService({connected:true,compatible:true,state:{extensionInstanceId:instanceId,buildId},async call(command){
    if(command.op==='read'){
      const values={'project.getRootTrackGroup.channelId':rootId,'application.projectName':'Test project','parameter':0.2};
      return {success:true,verified:true,value:values[command.path],context:command.path==='parameter'?'target':'scope',observedRevision:1};
    }
    return {success:true,verified:true,executed:true,target:command.path,previous:0.2,actual:0.5,display:'20 Hz',context:'target',observedRevision:1};
  }});
  await service.tx.begin(transactionId);
  const result=await service.set('parameter',0.5,{transactionId,natural:{amount:30,unit:'hz'}});
  assert.equal(result.verified,false);assert.equal(service.tx.get(transactionId).state,'FAILED');assert.equal((await service.tx.commit(transactionId)).verified,false);
});
test('real MCP HTTP SDK client: Full191 production-plan dry-run and disconnected write', async () => {
  const bridge = new OfflineBridge();
  const runtime = await startIsolatedServer(startServer, { port: 18875, bridge });
  const scratchDirectory = runtime.testRuntimeDirectory;
  const client = new Client({ name: 'http-integration-test', version: '1.0.0' });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:18875/mcp')));
    const list = await client.listTools(); assert.equal(list.tools.length, definitions.length);
    assert.ok(list.tools.find(t=>t.name==='bitwig_api_invoke').inputSchema.properties.preconditions);
    assert.ok(list.tools.some(t=>t.name==='bitwig_control_clip'));assert.ok(list.tools.some(t=>t.name==='bitwig_list_scenes'));
    const response = await client.callTool({ name: 'bitwig_get_capabilities', arguments: { area: 'Parameter', limit: 5 } });
    assert.equal(response.structuredContent.bitwigConnected, false); assert.ok(response.structuredContent.methodCount > 5);
    const isolatedAudit = await readFile(join(scratchDirectory, 'contract-audit', 'audit.jsonl'), 'utf8');
    assert.match(isolatedAudit, /"tool":"bitwig_get_capabilities"/);
    const workflow = {
      expectedScope: {
        project: 'Synthetic Full191 workflow fixture',
        projectRootId: 'synthetic-test-root',
        buildId: 'c'.repeat(64),
        extensionInstanceId: '11111111-1111-4111-8111-111111111111'
      },
      expectedSceneCount: 0,
      sections: [{ key: 'four-bars', name: 'TEST Four Bars', lengthBeats: 16 }],
      tempoBpm: 150,
      timeSignature: [4, 4],
      tracks: [{
        name: 'TEST Forest Synth', type: 'instrument', mute: true,
        devices: [{
          // Synthetic schema fixture only; never sent to a Bitwig bridge.
          source: { kind: 'bitwig', id: '00000000-0000-4000-8000-000000000001' },
          expectedName: 'Polysynth',
          parameters: [{ name: 'OSC1 Pulse Width', value: 0.55 }]
        }],
        // These values are current-grid key coordinates. Absolute MIDI pitch
        // is intentionally not asserted because this cursor exposes no verified key origin.
        clips: [{ section: 'four-bars', notes: [
          { step: 0, pitch: 42, velocity: 96, duration: 1 },
          { step: 16, pitch: 45, velocity: 82, duration: 2 },
          { step: 32, pitch: 49, velocity: 88, duration: 1.5 },
          { step: 48, pitch: 52, velocity: 74, duration: 1 }
        ] }]
      }],
      confirm: true,
      dryRun: true
    };
    const expectedTools = [
      'bitwig_transport', 'bitwig_transport', 'bitwig_create_scene', 'bitwig_control_scene',
      'bitwig_create_track', 'bitwig_set_track_property', 'bitwig_insert_device',
      'bitwig_set_parameter', 'bitwig_create_note_clip', 'bitwig_get_notes',
      'bitwig_set_notes', 'bitwig_set_track_property'
    ];
    const compiled = compileProduction(workflow);
    assert.equal(compiled.noteCount, 4);
    assert.deepEqual(compiled.steps.map(step => step.tool), expectedTools);
    // Synthetic prior-step receipts exercise the real resolver/schema path only; none reach a bridge.
    const syntheticResults = new Map();
    const syntheticReceipts = new Map([
      ['section0', { scene: { sceneIndex: 7, name: 'Synthetic Scene' } }],
      ['track0', { track: { id: 'synthetic-track-id' } }],
      ['track0device0', { device: { id: 'synthetic-device-id' } }],
      ['track0clip0', { clipContext: 'synthetic-clip-context' }],
      ['track0clip0grid', { data: { context: 'synthetic-note-context' } }]
    ]);
    for (const step of compiled.steps) {
      const definition = definitions.find(item => item.name === step.tool);
      assert.ok(definition, `missing schema for ${step.tool}`);
      assert.doesNotThrow(() => validateResolvedBatchStep(step, definition, syntheticResults), `${step.id} should validate after reference resolution`);
      for (const expectation of step.expect ?? []) resolveBatchArguments(expectation.value, syntheticResults);
      if (syntheticReceipts.has(step.id)) syntheticResults.set(step.id, syntheticReceipts.get(step.id));
    }
    const renameScene = compiled.steps.find(step => step.id === 'section0name');
    const invalidSceneResults = new Map([['section0', { scene: { sceneIndex: '7', name: 'Synthetic Scene' } }]]);
    assert.throws(
      () => validateResolvedBatchStep(renameScene, definitions.find(item => item.name === renameScene.tool), invalidSceneResults),
      error => error.code === 'INVALID_ARGUMENTS'
    );
    assert.deepEqual(compiled.steps.find(step => step.id === 'tempo').arguments, { action: 'tempo', value: '150 BPM' });
    assert.deepEqual(compiled.steps.find(step => step.id === 'meter').arguments, { action: 'timeSignature', value: '4/4' });
    const instrument = compiled.steps.find(step => step.id === 'track0');
    assert.equal(instrument.arguments.type, 'instrument');
    assert.equal(instrument.arguments.name, 'TEST Forest Synth');
    const device = compiled.steps.find(step => step.id === 'track0device0');
    assert.equal(device.arguments.expectedDeviceName, 'Polysynth');
    assert.equal(device.arguments.source.id, '00000000-0000-4000-8000-000000000001');
    const parameter = compiled.steps.find(step => step.id === 'track0device0param0');
    assert.deepEqual(parameter.arguments.parameter, { name: 'OSC1 Pulse Width' });
    assert.equal(parameter.arguments.value, 0.55);
    assert.equal(parameter.arguments.transactionId, undefined);
    const clip = compiled.steps.find(step => step.id === 'track0clip0');
    assert.equal(clip.arguments.lengthBeats, 16);
    const notes = compiled.steps.find(step => step.id === 'track0clip0notes');
    assert.deepEqual(notes.arguments.notes, workflow.tracks[0].clips[0].notes);
    assert.deepEqual(notes.arguments.notes.map(note => note.pitch), [42, 45, 49, 52]);
    assert.equal(notes.arguments.cursor, 'selection');
    assert.equal(compiled.steps.some(step => step.tool === 'bitwig_transport' && ['play', 'record'].includes(step.arguments.action)), false);
    const muteIndex = compiled.steps.findIndex(step => step.id === 'track0mute');
    const deviceIndex = compiled.steps.findIndex(step => step.id === 'track0device0');
    const noteWriteIndex = compiled.steps.findIndex(step => step.id === 'track0clip0notes');
    const disarm = compiled.steps.find(step => step.id === 'track0disarm');
    assert.ok(muteIndex >= 0 && muteIndex < deviceIndex);
    assert.ok(compiled.steps.indexOf(disarm) > noteWriteIndex);
    assert.equal(disarm.arguments.property, 'arm');
    assert.equal(disarm.arguments.value, false);

    const production = await client.callTool({ name: 'bitwig_build_production', arguments: workflow });
    assert.notEqual(production.isError, true);
    assert.equal(production.structuredContent.success, true);
    assert.equal(production.structuredContent.state, 'BATCH_PLAN_VALIDATED');
    assert.equal(production.structuredContent.verified, false);
    assert.equal(production.structuredContent.executed, false);
    assert.equal(production.structuredContent.scopeVerified, false);
    assert.equal(production.structuredContent.nativePreflightPerformed, false);
    assert.equal(production.structuredContent.dependentSchemasVerified, false);
    assert.deepEqual(production.structuredContent.grid, {
      stepSizeBeatsRequested: 0.25, stepSizeObserved: false, steps: 128,
      pitchCoordinates: 'current_cursor_window', absoluteCoordinatesVerified: false
    });
    assert.equal(production.structuredContent.persistenceVerified, false);
    assert.equal(production.structuredContent.audioVerified, false);
    assert.equal(production.structuredContent.stepsPlanned, expectedTools.length);
    assert.deepEqual(production.structuredContent.plan.map(step => step.tool), expectedTools);
    assert.equal(bridge.callCount, 0);
    const write = await client.callTool({ name: 'bitwig_api_set_value', arguments: { path: 'transport.isPlaying', value: true } });
    assert.equal(write.isError, true); assert.equal(write.structuredContent.success, false); assert.equal(write.structuredContent.error.code, 'BRIDGE_OPERATION_FAILED');
    const invalid = await client.callTool({ name: 'bitwig_set_parameter', arguments: { track: {}, device: {}, parameter: {}, value: 2 } }); assert.equal(invalid.isError, true);
    const invalidNotes=await client.callTool({name:'bitwig_edit_notes',arguments:{context:'x',confirm:true,notes:[{step:0,pitch:36,expectedCurrent:{velocity:0.5},changes:{pressure:2}}]}});assert.equal(invalidNotes.isError,true);
    const resources = await client.listResources(); assert.equal(resources.resources.length, 2);
    const health = await fetch('http://127.0.0.1:18875/health').then(r => r.json()); assert.equal(health.bitwigConnected, false);
    assert.equal((await fetch('http://127.0.0.1:18875/health', { headers: { Origin: 'https://attacker.example' } })).status, 403);
    const hostileHostStatus = await new Promise((resolve, reject) => {
      const req = http.get('http://127.0.0.1:18875/health', { headers: { Host: 'attacker.example' } }, res => { res.resume(); resolve(res.statusCode); }); req.on('error', reject);
    });
    assert.equal(hostileHostStatus, 403);
  } finally { await client.close(); await runtime.close(); }
  await assert.rejects(access(scratchDirectory), error => error.code === 'ENOENT');
});
