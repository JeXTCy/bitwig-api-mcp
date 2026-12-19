import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {syntheticLauncherReceipt} from './fixtures/launcher-inventory-protocol.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';

const scope={project:'Offline Track Move',projectRootId:'10000000-0000-4000-8000-000000000001',extensionInstanceId:'20000000-0000-4000-8000-000000000001',buildId:'a'.repeat(64)};
const stamp=value=>({value,revision:1,epoch:1});
const hash=value=>createHash('sha256').update(value).digest('hex');
const detailFields=['isGroupExpanded','volume','pan','mute','solo','mutedBySolo','arm','isActivated','monitorMode','color','canHoldAudioData','canHoldNoteData','volumeDisplay','panDisplay'];
const baseTracks={
 'track-a':{id:'track-a',name:'Track A',type:'Audio',isGroup:false,isGroupExpanded:false,volume:0.5,pan:0.5,mute:false,solo:false,arm:false,isActivated:true,monitorMode:'OFF',color:[0.2,0.3,0.4,1],canHoldAudioData:true,canHoldNoteData:false,volumeDisplay:'0 dB',panDisplay:'Center'},
 'track-b':{id:'track-b',name:'Track B',type:'Audio',isGroup:false,isGroupExpanded:false,volume:0.6,pan:0.5,mute:false,solo:false,arm:false,isActivated:true,monitorMode:'OFF',color:[0.4,0.3,0.2,1],canHoldAudioData:true,canHoldNoteData:false,volumeDisplay:'0 dB',panDisplay:'Center'},
};
const master={id:'master',name:'Master',type:'Master',isMaster:true,isGroup:false,isGroupExpanded:false,volume:0.8,pan:0.5,mute:false,solo:false,arm:false,isActivated:true,monitorMode:'OFF',color:[0.5,0.5,0.5,1],canHoldAudioData:true,canHoldNoteData:false,volumeDisplay:'0 dB',panDisplay:'Center'};

function trackBankReceipt(bank,scopeName,includeItems,offset=0){
 const all=bank(),count=all.length,items=includeItems?all.slice(offset,offset+16).map((row,index)=>({...row,index:offset+index,bankIndex:offset+index,windowIndex:index,position:offset+index,mutedBySolo:false})):[];
 const profile=includeItems?'track':'identity',observed=Object.fromEntries([
  ['project.getRootTrackGroup.channelId',scope.projectRootId],['application.projectName',scope.project],
  [scopeName+'.itemCount',count],[scopeName+'.scrollPosition',offset],[scopeName+'.exists',count>0],
 ].map(([path,value])=>[path,stamp(value)]));
 const scrollFrameContext=JSON.stringify([scope.buildId,scope.extensionInstanceId,scopeName,16,count,scope.projectRootId,null]);
 const frameContext=JSON.stringify([scrollFrameContext,includeItems,observed,items,profile]);
 const actual={scope:scopeName,profile,detailFields:includeItems?detailFields:[],exists:count>0,count,offset,size:16,capacity:16,ownerTrackId:null,project:scope.project,projectRootId:scope.projectRootId,buildId:scope.buildId,extensionInstanceId:scope.extensionInstanceId,itemsIncluded:includeItems,items,observed,scrollFrameContext,scrollContext:hash(scrollFrameContext),frameContext,context:hash(frameContext)};
 const before={sampleTick:0},samples=[{...actual,sampleTick:1},{...actual,sampleTick:2}];
 return{success:true,verified:true,executed:false,executionUnknown:false,guardExecutionUnknown:false,action:'state',scope:scopeName,before,actual:samples[1],samples,getterPasses:2,...(includeItems?{data:{items,count,offset,parentTrackId:null,project:scope.project}}:{})};
}

function syntheticTrackMoveService(){
 let order=['track-a','track-b'],cursorTrackId=null;
 const events=[],offsets={tracks:0,trackRoots:0,trackChildren:0,devices:0,'cursorTrack.clipLauncherSlotBank':0};
 const rows=()=>order.map((id,index)=>({...baseTracks[id],handle:`tracks.${index}`,context:`track-context-${id}`,index,bankIndex:index,position:index}));
 const bank=()=>[...rows(),{...master,handle:'trackRoots.2',context:'master-context',index:order.length,bankIndex:order.length,position:order.length}];
 const service={
  synthetic:true,
  bridge:{connected:true,compatible:true,state:{extensionInstanceId:scope.extensionInstanceId,buildId:scope.buildId}},
  async read(path){
   if(path==='project.getRootTrackGroup.channelId')return{value:scope.projectRootId,observedRevision:1};
   if(path==='application.projectName')return{value:scope.project,observedRevision:1};
   if(path==='project.getRootTrackGroup.exists')return{value:true,observedRevision:1};
   if(path==='cursorTrack.exists')return{value:cursorTrackId!==null};
   if(path==='cursorTrack.channelId')return{value:cursorTrackId};
   if(path==='trackRoots.itemCount'||path==='tracks.itemCount')return stamp(bank().length);
   if(path==='trackRoots.scrollPosition')return stamp(offsets.trackRoots);
   if(path==='tracks.scrollPosition')return stamp(offsets.tracks);
   if(path==='trackRoots.exists'||path==='tracks.exists')return stamp(true);
   if(path==='cursorTrack.isGroup')return{value:false};
   if(path==='cursorTrack.clipLauncherSlotBank.itemCount')return{value:0};
   if(path==='cursorTrack.clipLauncherSlotBank.scrollPosition')return{value:offsets['cursorTrack.clipLauncherSlotBank']};
   if(path==='devices.itemCount'||path==='devices.scrollPosition')return{value:0};
   if(path.startsWith('cursorTrack.')){
    const property=path.slice('cursorTrack.'.length),row=baseTracks[cursorTrackId];
    if(property==='exists')return{value:!!row};
    if(property in (row??{}))return{value:row[property]};
   }
   throw new Error('unexpected synthetic read '+path);
  },
  async set(){throw new Error('no setter is expected for this structural move');},
  async page(path,value){const bankName=path.slice(0,-'.scrollPosition'.length);if(!(bankName in offsets))throw new Error('unexpected synthetic page '+path);offsets[bankName]=value;},
  async focusTrack({id}){cursorTrackId=id;return{...baseTracks[id],handle:`tracks.${Math.max(0,order.indexOf(id))}`,context:`track-context-${id}`};},
  async track({id}){const row=baseTracks[id];return row?{...row,handle:`tracks.${Math.max(0,order.indexOf(id))}`,context:`track-context-${id}`}:undefined;},
  async listTracks(){
   const live=rows();return{success:true,verified:true,projectScope:{projectRootId:scope.projectRootId,rootRevision:1,project:scope.project,nameRevision:1,extension:{instance:scope.extensionInstanceId,build:scope.buildId}},tracks:live.map((row,index)=>({...row,index,bankIndex:index})),bankItems:bank().map((row,bankIndex)=>({...row,bankIndex})),bankWindow:{size:16,offset:0},master,count:live.length,bankItemCount:live.length+1};
  },
  async call(command){
   events.push(structuredClone(command));
   if(command.op==='trackBankWindow'&&command.action==='state')return trackBankReceipt(bank,command.scope,false,offsets[command.scope]??0);
   if(command.op==='trackWindow')return trackBankReceipt(bank,command.scope,true,offsets[command.scope]??0);
   if(command.op==='targetTrack'){
    const row=baseTracks[command.trackId];if(!row)throw new Error('unknown synthetic target '+command.trackId);cursorTrackId=row.id;
    return{success:true,verified:true,trackId:row.id,name:row.name,type:row.type,isGroup:false,observedParentTrackId:master.id};
   }
   if(command.op==='deviceBankItems')return{success:true,data:{items:[],capacity:16,offset:0,totalItems:0}};
   if(command.op==='launcherWindow')return syntheticLauncherReceipt(scope,{kind:command.kind,trackPath:command.trackPath,trackId:command.trackId,count:0,offset:0,items:[],itemsIncluded:false,valueFreshness:'stableGetters'});
   if(command.op==='inspect')return{success:true,data:{context:'synthetic-track-move-context'}};
   if(command.op==='invoke'){
    assert.equal(command.method,'moveTracks');assert.equal(command.dryRun,false);
    const sourceId=command.preconditions.find(item=>item.path==='cursorTrack.channelId')?.value;
    const destinationId=command.preconditions.find(item=>/^tracks\.\d+\.channelId$/.test(item.path))?.value;
    assert.ok(order.includes(sourceId));assert.ok(order.includes(destinationId));
    const sourceAt=order.indexOf(sourceId);order.splice(sourceAt,1);
    const destinationAt=order.indexOf(destinationId);order.splice(destinationAt,0,sourceId);
    return{success:true,verified:true,executed:true,executionUnknown:false,state:'COMMAND_EXECUTED',nativeBitwigVerified:false};
   }
   throw new Error('unexpected synthetic operation '+command.op);
  },
 };
 return{service,events,order:()=>[...order]};
}

test('MCP SDK bitwig_move_track moves one synthetic root track and verifies independent order and parent readbacks',async()=>{
 const tool=definitions.find(item=>item.name==='bitwig_move_track');assert.ok(tool);
 const args=z.object(tool.schema).strict().parse({track:{id:'track-b'},expectedName:'Track B',destination:{track:{id:'track-a'},expectedName:'Track A',position:'before',expectedParentTrackId:null},confirm:true,dryRun:false});
 const {service,events,order}=syntheticTrackMoveService(),session=await connectOfflineMcpClient(service);let result;
 try{
  const response=await session.client.callTool({name:'bitwig_move_track',arguments:args});
  assert.equal(response.isError,false,JSON.stringify(response.structuredContent));
  result=response.structuredContent;
 }finally{await session.close();}
 assert.equal(result.success,true);assert.equal(result.verified,true);assert.equal(result.executed,true);assert.equal(result.state,'TARGET_STATE_VERIFIED');
 assert.deepEqual(result.movedTrackIds,['track-b']);assert.deepEqual(result.actualTrackOrder,['track-b','track-a']);
 assert.deepEqual(order(),['track-b','track-a'],'synthetic final service inventory is independently observable');
 const moves=events.filter(command=>command.op==='invoke');assert.equal(moves.length,1,'one move command is issued and never retried');
 assert.equal(moves[0].path,'tracks.0.beforeTrackInsertionPoint');assert.equal(moves[0].method,'moveTracks');
 assert.equal(moves[0].preconditions.find(item=>item.path==='cursorTrack.channelId').value,'track-b');
 assert.equal(moves[0].preconditions.find(item=>item.path==='tracks.0.channelId').value,'track-a');
 assert.equal(service.synthetic,true);assert.equal(service.bridge.connected,true);
 assert.equal(result.verifiedScope.hierarchy,true);assert.equal(result.verifiedScope.observedPropertiesDevicesParametersLauncher,true);
 assert.equal(result.verifiedScope.completePluginNoteAutomationRoutingState,false);
});
