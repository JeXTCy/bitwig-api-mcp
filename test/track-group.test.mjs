import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {groupPlan,groupTracks} from '../src/legacy/track-group.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';
import {selectionWindowReceipt} from './fixtures/selection-window-protocol.mjs';
import {syntheticLauncherReceipt} from './fixtures/launcher-inventory-protocol.mjs';

const scope={
 project:'MCP TEST Track Groups',
 projectRootId:'10000000-0000-4000-8000-000000000001',
 extensionInstanceId:'20000000-0000-4000-8000-000000000001',
 buildId:'a'.repeat(64),
};
const input=(overrides={})=>({
 expectedScope:scope,
 expectedTrackCount:2,
 tracks:[{id:'track-a',expectedName:'A'},{id:'track-b',expectedName:'B'}],
 expectedParentTrackId:null,
 name:'Group A-B',
 confirm:true,
 ...overrides,
});

test('groupPlan preserves the requested member order and result count',()=>{
 const plan=groupPlan(input());
 assert.deepEqual(plan.memberIds,['track-a','track-b']);
 assert.equal(plan.anchor.id,'track-a');
 assert.deepEqual(plan.moves.map(track=>track.id),['track-b']);
 assert.equal(plan.resultTrackCount,3);
});

test('groupPlan rejects duplicate channel IDs before any service is needed',()=>{
 assert.throws(()=>groupPlan(input({tracks:[
  {id:'track-a',expectedName:'A'},
  {id:'track-a',expectedName:'A again'},
 ]})),error=>error.code==='INVALID_ARGUMENTS');
});

test('groupTracks dry-run validates only the plan and performs no native preflight',async()=>{
 const result=await groupTracks(null,input({dryRun:true}));
 assert.equal(result.success,true);
 assert.equal(result.verified,false);
 assert.equal(result.executed,false);
 assert.equal(result.executionUnknown,false);
 assert.equal(result.state,'TRACK_GROUP_PLAN_VALIDATED');
 assert.equal(result.nativePreflightPerformed,false);
 assert.equal(result.movesPlanned,1);
 assert.equal(result.resultTrackCount,3);
});

test('MCP SDK bitwig_group_tracks routes a validated dry-run without touching a service',async()=>{
 const tool=definitions.find(item=>item.name==='bitwig_group_tracks');assert.ok(tool);
 const args=z.object(tool.schema).strict().parse(input({dryRun:true}));
 const session=await connectOfflineMcpClient({});let result;
 try{
  const response=await session.client.callTool({name:'bitwig_group_tracks',arguments:args});
  assert.equal(response.isError,false,'group-tracks SDK call succeeds');result=response.structuredContent;
 }finally{await session.close();}
 assert.equal(result.success,true);assert.equal(result.verified,false);assert.equal(result.executed,false);
 assert.equal(result.state,'TRACK_GROUP_PLAN_VALIDATED');assert.equal(result.nativePreflightPerformed,false);
 assert.deepEqual(result.memberIds,['track-a','track-b']);assert.equal(result.movesPlanned,1);
});

test('nested-parent request is rejected before touching the service',async()=>{
 let touched=false;
 const service=new Proxy({}, {get(){touched=true;throw new Error('service must not be read');}});
 const result=await groupTracks(service,input({expectedParentTrackId:'parent-group-id'}));
 assert.equal(result.success,false);
 assert.equal(result.error.code,'BITWIG_API_UNSUPPORTED');
 assert.equal(result.executed,false);
 assert.equal(result.executionUnknown,false);
 assert.equal(touched,false);
});

test('missing workflow adapters fail closed before native reads or dispatch',async()=>{
 let nativeCalls=0;
 const service={
  bridge:{connected:true,compatible:true,state:{
   buildId:scope.buildId,
   extensionInstanceId:scope.extensionInstanceId,
   editorSelectionGuardVersion:2,
   editorSelectionGuardCapacity:128,
  }},
  async read(){nativeCalls++;throw new Error('unexpected native read');},
  async call(){nativeCalls++;throw new Error('unexpected native dispatch');},
 };
 const result=await groupTracks(service,input());
 assert.equal(result.success,false);
 assert.equal(result.error.code,'BINDING_NOT_CONFIGURED');
 assert.equal(result.executed,false);
 assert.equal(result.executionUnknown,false);
 assert.equal(nativeCalls,0);
});

test('incomplete selection guard is rejected before native reads or dispatch',async()=>{
 let nativeCalls=0;
 const service={
  bridge:{connected:true,compatible:true,state:{
   buildId:scope.buildId,
   extensionInstanceId:scope.extensionInstanceId,
   editorSelectionGuardVersion:1,
   editorSelectionGuardCapacity:127,
  }},
  async read(){nativeCalls++;throw new Error('unexpected native read');},
  async call(){nativeCalls++;throw new Error('unexpected native dispatch');},
 };
 const result=await groupTracks(service,input());
 assert.equal(result.success,false);
 assert.equal(result.error.code,'BITWIG_API_UNSUPPORTED');
 assert.equal(result.executed,false);
 assert.equal(result.executionUnknown,false);
 assert.equal(nativeCalls,0);
});

test('project root mismatch stops before track discovery, selection, or mutation',async()=>{
 const reads=[],calls=[];
 const service={
  bridge:{connected:true,compatible:true,state:{
   buildId:scope.buildId,
   extensionInstanceId:scope.extensionInstanceId,
   editorSelectionGuardVersion:2,
   editorSelectionGuardCapacity:128,
  }},
  async read(path){
   reads.push(path);
   const values={
    'project.getRootTrackGroup.channelId':'different-root',
    'application.projectName':scope.project,
    'project.getRootTrackGroup.exists':true,
   };
   if(!Object.hasOwn(values,path))throw new Error('unexpected native read: '+path);
   return {success:true,verified:true,value:values[path],observedRevision:1};
  },
  async listTracks(){calls.push('listTracks');throw new Error('track discovery must not run');},
  async call(){calls.push('call');throw new Error('native dispatch must not run');},
  async set(){calls.push('set');throw new Error('native write must not run');},
 };
 const result=await groupTracks(service,input(),{
  readTree:async()=>{calls.push('readTree');throw new Error('hierarchy traversal must not run');},
  selection:async()=>{calls.push('selection');throw new Error('selection read must not run');},
  select:async()=>{calls.push('select');throw new Error('selection mutation must not run');},
  move:async()=>{calls.push('move');throw new Error('track move must not run');},
  capture:async()=>{calls.push('capture');throw new Error('content capture must not run');},
  create:async()=>{calls.push('create');throw new Error('track creation must not run');},
  remove:async()=>{calls.push('remove');throw new Error('track deletion must not run');},
 });
 assert.equal(result.success,false);
 assert.equal(result.error.code,'STALE_TARGET');
 assert.equal(result.executed,false);
 assert.equal(result.executionUnknown,false);
 assert.deepEqual(reads,[
  'project.getRootTrackGroup.channelId',
  'application.projectName',
  'project.getRootTrackGroup.exists',
  'project.getRootTrackGroup.channelId',
 ]);
 assert.deepEqual(calls,[]);
});

test('unknown selection guard read after anchor selection terminates grouping without follow-up steps',async()=>{
 const events=[];
 const service={
  bridge:{connected:true,compatible:true,state:{
   buildId:scope.buildId,
   extensionInstanceId:scope.extensionInstanceId,
   editorSelectionGuardVersion:2,
   editorSelectionGuardCapacity:128,
  }},
  async read(path){
   events.push('read:'+path);
   if(path==='selection.guard')return {
    success:false,
    verified:false,
    state:'GUARD_READ_UNKNOWN',
    error:{code:'GUARD_READ_UNKNOWN'},
    guardExecutionUnknown:true,
    executed:false,
    executionUnknown:false,
    noAutomaticRetry:true,
   };
   const values={
    'project.getRootTrackGroup.channelId':scope.projectRootId,
    'application.projectName':scope.project,
    'project.getRootTrackGroup.exists':true,
    'project.getShownTopLevelTrackGroup.channelId':scope.projectRootId,
    'transport.isPlaying':false,
    'transport.isArrangerRecordEnabled':false,
    'transport.isArrangerAutomationWriteEnabled':false,
    'transport.isClipLauncherAutomationWriteEnabled':false,
   };
   if(!Object.hasOwn(values,path))throw new Error('unexpected native read: '+path);
   return {success:true,verified:true,value:values[path],observedRevision:1};
  },
  async listTracks(){
   events.push('listTracks');
   return {count:2,bankItemCount:2,tracks:[
    {id:'track-a',name:'A',type:'Instrument'},
    {id:'track-b',name:'B',type:'Instrument'},
   ]};
  },
  async call(args){events.push('call:'+args.actionId);throw new Error('group action must not run');},
  async set(){events.push('set');throw new Error('write must not run');},
 };
 const result=await groupTracks(service,input(),{
  readTree:async()=>({success:true,verified:true,complete:true,tree:[
   {id:'track-a',name:'A',type:'Instrument',isGroup:false,parentTrackId:null,children:[]},
   {id:'track-b',name:'B',type:'Instrument',isGroup:false,parentTrackId:null,children:[]},
  ]}),
  selection:async nav=>{events.push('selection-read');return nav.read('selection.guard');},
  select:async()=>{events.push('select-anchor');return {success:true,verified:true,executed:true,executionUnknown:false};},
  move:async()=>{events.push('move');throw new Error('track move must not run');},
  capture:async()=>({properties:{isGroup:false},devices:[],clips:[]}),
  create:async()=>{events.push('create');throw new Error('track creation must not run');},
  remove:async()=>{events.push('remove');throw new Error('track deletion must not run');},
 });
 const selectIndex=events.indexOf('select-anchor');
 const selectionIndex=events.indexOf('selection-read');
 const unknownIndex=events.indexOf('read:selection.guard');
 assert.ok(selectIndex>=0);
 assert.ok(selectionIndex>selectIndex);
 assert.ok(unknownIndex>selectionIndex);
 assert.ok(unknownIndex>=0);
 assert.deepEqual(events.slice(unknownIndex),['read:selection.guard']);
 assert.equal(result.success,false);
 assert.equal(result.error.code,'EXECUTION_UNKNOWN');
 assert.equal(result.executed,null);
 assert.equal(result.executionUnknown,true);
 assert.equal(result.noAutomaticRetry,true);
 assert.equal(events.includes('call:Create Group Track'),false);
 assert.equal(events.some(event=>['move','create','remove','set'].includes(event)),false);
});

test('active transport stops group workflow before track discovery, selection, or mutation',async()=>{
 const reads=[],calls=[];
 const service={
  bridge:{connected:true,compatible:true,state:{
   buildId:scope.buildId,
   extensionInstanceId:scope.extensionInstanceId,
   editorSelectionGuardVersion:2,
   editorSelectionGuardCapacity:128,
  }},
  async read(path){
   reads.push(path);
   const values={
    'project.getRootTrackGroup.channelId':scope.projectRootId,
    'application.projectName':scope.project,
    'project.getRootTrackGroup.exists':true,
    'transport.isPlaying':true,
   };
   if(!Object.hasOwn(values,path))throw new Error('unexpected native read: '+path);
   return {success:true,verified:true,value:values[path],observedRevision:1};
  },
  async listTracks(){calls.push('listTracks');throw new Error('track discovery must not run');},
  async call(){calls.push('call');throw new Error('native dispatch must not run');},
  async set(){calls.push('set');throw new Error('native write must not run');},
 };
 const result=await groupTracks(service,input(),{
  readTree:async()=>{calls.push('readTree');throw new Error('hierarchy traversal must not run');},
  selection:async()=>{calls.push('selection');throw new Error('selection read must not run');},
  select:async()=>{calls.push('select');throw new Error('selection mutation must not run');},
  move:async()=>{calls.push('move');throw new Error('track move must not run');},
  capture:async()=>{calls.push('capture');throw new Error('content capture must not run');},
  create:async()=>{calls.push('create');throw new Error('track creation must not run');},
  remove:async()=>{calls.push('remove');throw new Error('track deletion must not run');},
 });
 assert.equal(result.success,false);
 assert.equal(result.error.code,'TRANSPORT_ACTIVE');
 assert.equal(result.executed,false);
 assert.equal(result.executionUnknown,false);
 assert.deepEqual(reads,[
  'project.getRootTrackGroup.channelId',
  'application.projectName',
  'project.getRootTrackGroup.exists',
  'project.getRootTrackGroup.channelId',
  'transport.isPlaying',
 ]);
 assert.deepEqual(calls,[]);
});

test('groupTracks completes the full group, anchor, move, cleanup and readback sequence in synthetic state',async()=>{
 const events=[];
 const track=(id,name,type='Instrument',parentTrackId=null)=>({id,name,type,parentTrackId,isGroup:false,children:[],volume:.5,pan:.5,mute:false,solo:false,arm:false});
 const a=track('track-a','A'),b=track('track-b','B');
 let roots=[a,b],group=null,shown=scope.projectRootId;
 const cloned=value=>structuredClone(value);
 const flatten=nodes=>nodes.flatMap(node=>[node,...flatten(node.children??[])]);
 const listTracks=()=>{
  const rows=flatten(roots).map(({children,isGroup,parentTrackId,...value})=>({...value,isGroup,parentTrackId}));
  return {success:true,verified:true,count:rows.length,bankItemCount:rows.length,tracks:rows,projectScope:{project:scope.project,projectRootId:scope.projectRootId}};
 };
 const readTree=async()=>({success:true,verified:true,complete:true,tree:cloned(roots)});
 const content=async(_service,{id})=>{
  const found=flatten(roots).find(node=>node.id===id);
  assert.ok(found,`synthetic content capture resolves ${id}`);
  return {properties:{isGroup:found.isGroup},devices:[],clips:[{sceneIndex:0,hasContent:false}]};
 };
 const service={
  bridge:{connected:true,compatible:true,state:{buildId:scope.buildId,extensionInstanceId:scope.extensionInstanceId,editorSelectionGuardVersion:2,editorSelectionGuardCapacity:128}},
  async read(path){
   let value;
   if(path==='project.getRootTrackGroup.channelId')value=scope.projectRootId;
   else if(path==='application.projectName')value=scope.project;
   else if(path==='project.getRootTrackGroup.exists')value=true;
   else if(path==='project.getShownTopLevelTrackGroup.channelId')value=shown;
   else if(path.startsWith('transport.'))value=false;
   else if(path==='tracks.group-1.mute')value=group?.mute??false;
   else if(path==='tracks.group-1.name')value=group?.name??'New Group';
   else if(path==='tracks.group-1.volume')value=group?.volume??.5;
   else if(path==='tracks.group-1.pan')value=group?.pan??.5;
   else throw new Error(`Unexpected synthetic read ${path}`);
   return {success:true,verified:true,executed:false,executionUnknown:false,value,observedRevision:1};
  },
  async set(path,value,options){
   events.push('set:'+path);
   assert.equal(options.confirm,true);
   const property=path.split('.').at(-1);group[property]=cloned(value);
   return {success:true,verified:true,executed:true,executionUnknown:false,actual:value};
  },
  async listTracks(){events.push('listTracks');return listTracks();},
  async track({id}){
   const found=flatten(roots).find(node=>node.id===id);
   assert.ok(found,`synthetic track cursor resolves ${id}`);
   return {id:found.id,name:found.name,handle:'tracks.'+found.id};
  },
  async call(command){
   if(command.op==='action'&&command.actionId==='Create Group Track'){
    events.push('group-action');
    assert.deepEqual(command.editorSelectionGuard.trackIds,['track-a']);
    assert.equal(command.confirm,true);
    group={...track('group-1','New Group','Group',null),isGroup:true,children:[]};
    roots.splice(roots.indexOf(a),0,group);
    return {success:true,verified:true,executed:true,executionUnknown:false,actionId:command.actionId};
   }
   if(command.op==='inspect'&&command.path==='application'){
    events.push('inspect-application');
    return {success:true,verified:true,executed:true,executionUnknown:false,data:{context:'synthetic-application-context'}};
   }
   if(command.op==='invoke'&&command.method==='navigateIntoTrackGroup'){
    events.push('enter-group');assert.equal(command.args[0].handle,'tracks.group-1');shown='group-1';
    return {success:true,verified:true,executed:true,executionUnknown:false};
   }
   if(command.op==='invoke'&&command.method==='navigateToParentTrackGroup'){
    events.push('leave-group');assert.equal(shown,'group-1');shown=scope.projectRootId;
    return {success:true,verified:true,executed:true,executionUnknown:false};
   }
   throw new Error(`Unexpected synthetic service command ${command.op}/${command.actionId??command.method??''}`);
  },
 };
 const select=async(_service,args)=>{
  events.push('select-anchor');assert.equal(args.track.id,'track-a');assert.equal(args.dryRun,false);
  return {success:true,verified:true,executed:true,executionUnknown:false,state:'OFFLINE_SYNTHETIC_SELECTION'};
 };
 const selection=async()=>({success:true,verified:true,primaryTrackId:'track-a',editorTrackIds:['track-a']});
 const create=async(_service,args,parentId)=>{
  events.push('create-anchor');assert.equal(args.type,'audio');assert.equal(parentId,'group-1');
  const seed=track('seed-audio',args.name,'Audio','group-1');group.children.push(seed);
  return {success:true,verified:true,executed:true,executionUnknown:false,track:{id:seed.id,name:seed.name,type:'Audio'}};
 };
 const move=async(_service,args)=>{
  const id=args.track.id;events.push('move:'+id);
  assert.equal(args.destination.expectedParentTrackId,'group-1');
  const source=flatten(roots).find(node=>node.id===id);assert.ok(source);
  const rootIndex=roots.indexOf(source);if(rootIndex>=0)roots.splice(rootIndex,1);
  const childIndex=group.children.findIndex(node=>node.id===args.destination.track.id);
  assert.ok(childIndex>=0);
  group.children.splice(args.destination.position==='before'?childIndex:childIndex+1,0,source);
  source.parentTrackId='group-1';
  return {success:true,verified:true,executed:true,executionUnknown:false,state:'OFFLINE_SYNTHETIC_MOVE'};
 };
 const remove=async(_service,args)=>{
  events.push('delete-anchor');assert.equal(args.trackId,'seed-audio');
  const index=group.children.findIndex(node=>node.id===args.trackId);assert.ok(index>=0);group.children.splice(index,1);
  return {success:true,verified:true,executed:true,executionUnknown:false,state:'OFFLINE_SYNTHETIC_DELETE'};
 };

 const result=await groupTracks(service,input({volume:.7,pan:.3}),{readTree,selection,select,move,capture:content,create,remove,pause:async()=>{}});

 assert.equal(result.success,true);assert.equal(result.verified,true);assert.equal(result.executed,true);
 assert.equal(result.executionUnknown,false);assert.equal(result.state,'TARGET_STATE_VERIFIED');
 assert.equal(result.group.id,'group-1');assert.equal(result.group.name,'Group A-B');assert.equal(result.group.mute,true);
 assert.equal(result.group.volume,.7);assert.equal(result.group.pan,.3);
 assert.equal(result.group.children,undefined,'flat synthetic track rows do not claim a child payload');
 assert.deepEqual(result.actualTrackOrder,['group-1','track-a','track-b']);
 assert.deepEqual(group.children.map(node=>node.id),['track-a','track-b']);
 assert.deepEqual(roots.map(node=>node.id),['group-1']);
 assert.deepEqual(events.filter(event=>event.startsWith('move:')),['move:track-a','move:track-b']);
 assert.equal(events.filter(event=>event==='group-action').length,1);
 assert.equal(events.filter(event=>event==='create-anchor').length,1);
 assert.equal(events.filter(event=>event==='delete-anchor').length,1);
 assert.ok(result.placeholder.removedVerified);
 assert.ok(result.receipts.every(receipt=>receipt.result?.success===true));
});

function registeredGroupService(){
 const hash=value=>createHash('sha256').update(value).digest('hex'),track=(id,name,type='Audio',parentTrackId=null)=>({id,name,type,parentTrackId,isGroup:false,children:[],volume:.5,pan:.5,mute:false,solo:false,arm:false,isActivated:true,monitorMode:'OFF',color:[.2,.3,.4,1],canHoldAudioData:type==='Audio',canHoldNoteData:false});
 const a=track('id0','A'),b=track('id1','B'),master={...track('master','Master','Master'),isMaster:true};let roots=[a,b],group=null,shown=scope.projectRootId,cursor='id0',selected='id0',ticks=0;const offsets={tracks:0,trackRoots:0,trackChildren:0},events=[];
 const flatten=nodes=>nodes.flatMap(node=>[node,...flatten(node.children??[])]),find=id=>flatten(roots).find(node=>node.id===id),parentOf=id=>{for(const node of flatten(roots))if(node.children?.some(child=>child.id===id))return node.id;return null;},anchor=()=>({projectRootId:scope.projectRootId,rootRevision:1,project:scope.project,nameRevision:1,extension:{build:scope.buildId,instance:scope.extensionInstanceId}});
 const row=(node,index,windowIndex=index)=>({...node,mutedBySolo:false,index,bankIndex:index,windowIndex,parentTrackId:parentOf(node.id)}),flatRows=()=>flatten(roots).map((node,index)=>row(node,index)),allBank=()=>[...flatRows(),row(master,flatRows().length)],listTracks=()=>{const tracks=flatRows();return{success:true,verified:true,count:tracks.length,bankItemCount:tracks.length+1,tracks,bankItems:allBank(),bankWindow:{size:16,capacity:16,offset:0},master,projectScope:anchor()};};
 function bankReceipt(bank,entries,offset,ownerId,includeItems=false){
  const count=entries.length,size=16,items=includeItems?entries.slice(offset,offset+size).map((node,i)=>row(node,offset+i,i)):[],detailFields=includeItems?['isGroupExpanded','volume','pan','mute','solo','mutedBySolo','arm','isActivated','monitorMode','color','canHoldAudioData','canHoldNoteData','volumeDisplay','panDisplay']:[],observed={
   'project.getRootTrackGroup.channelId':{value:scope.projectRootId,revision:1,epoch:1},'application.projectName':{value:scope.project,revision:1,epoch:1},[bank+'.itemCount']:{value:count,revision:1,epoch:1},[bank+'.scrollPosition']:{value:offset,revision:offset+1,epoch:offset+1},[bank+'.exists']:{value:count>0,revision:1,epoch:1}},profile=includeItems?'track':'identity',scrollFrameContext=JSON.stringify([scope.buildId,scope.extensionInstanceId,bank,size,count,scope.project,scope.projectRootId,ownerId,observed]),frameContext=JSON.stringify([scrollFrameContext,includeItems,observed,items,profile]),start=ticks;
  ticks+=3;const base={scope:bank,profile,detailFields,exists:count>0,count,offset,size,capacity:size,project:scope.project,projectRootId:scope.projectRootId,buildId:scope.buildId,extensionInstanceId:scope.extensionInstanceId,ownerTrackId:ownerId,observed,scrollFrameContext,scrollContext:hash(scrollFrameContext),frameContext,context:hash(frameContext),itemsIncluded:includeItems,items};const actual={...base,sampleTick:start+2};return{success:true,verified:true,executed:false,executionUnknown:false,guardExecutionUnknown:false,action:'state',scope:bank,getterPasses:2,before:{...base,sampleTick:start},actual,samples:[{...base,sampleTick:start+1},actual]};
 }
 const service={
  bridge:{connected:true,compatible:true,connectionGeneration:1,scopeGeneration:0,state:{buildId:scope.buildId,extensionInstanceId:scope.extensionInstanceId,editorSelectionGuardVersion:2,editorSelectionGuardCapacity:128}},
  async listTracks(){events.push('listTracks');return listTracks();},
  async track({id}){const node=id==='master'?master:find(id);assert.ok(node,`synthetic track ${id} exists`);return{id:node.id,name:node.name,type:node.type,handle:'tracks.'+node.id,isMaster:node.isMaster===true,isGroup:node.isGroup===true,context:'synthetic:'+node.id};},
  async focusTrack({id}){cursor=id;return this.track({id});},
  async page(path,value){const bank=path.split('.')[0];if(Object.hasOwn(offsets,bank))offsets[bank]=value;events.push('page:'+path+':'+value);return{success:true,verified:true,executed:false,value};},
  async read(path){let value;
   if(path==='project.getRootTrackGroup.channelId')value=scope.projectRootId;else if(path==='project.getRootTrackGroup.exists'||path==='project.exists')value=true;else if(path==='application.projectName')value=scope.project;else if(path==='project.getShownTopLevelTrackGroup.channelId')value=shown;else if(path.startsWith('transport.'))value=false;else if(path==='tracks.itemCount')value=listTracks().bankItemCount;else if(path==='tracks.scrollPosition')value=offsets.tracks;else if(path==='selectedTrack.exists')value=!!selected;else if(path==='selectedTrack.channelId')value=selected;else if(path==='cursorTrack.exists')value=!!(find(cursor)||cursor==='master');else if(path==='cursorTrack.channelId')value=cursor;else if(path==='cursorTrack.isGroup')value=find(cursor)?.isGroup===true;else if(path==='cursorTrack.clipLauncherSlotBank.itemCount'||path==='cursorTrack.clipLauncherSlotBank.scrollPosition'||path==='devices.itemCount'||path==='devices.scrollPosition'||path==='layers.itemCount'||path==='drumPads.itemCount')value=0;
   else if(path==='trackRoots.scrollPosition')value=offsets.trackRoots;else if(path==='trackRoots.itemCount')value=roots.length+1;else if(path==='trackChildren.scrollPosition')value=offsets.trackChildren;else if(path==='trackChildren.itemCount')value=(find(cursor)?.children?.length??0)+1;
   else if(path.startsWith('cursorTrack.')){const property=path.slice('cursorTrack.'.length),node=find(cursor)|| (cursor==='master'?master:null);value=node?.[property];}
   else if(path.startsWith('tracks.')){const [,id,property]=path.split('.');value=find(id)?.[property]??(id==='master'?master[property]:undefined);}
   else throw new Error('unexpected synthetic read '+path);
   if(value===undefined)throw new Error('missing synthetic value '+path);return{success:true,verified:true,executed:false,executionUnknown:false,value,observedRevision:1,context:'synthetic-context'};
  },
  async set(path,value,options={}){events.push('set:'+path);const parts=path.split('.'),node=find(parts[1])||(parts[1]==='master'?master:null);assert.ok(node,`synthetic set target ${parts[1]}`);node[parts.at(-1)]=structuredClone(value);return{success:true,verified:true,executed:true,executionUnknown:false,actual:value,display:String(value),context:options.context??'synthetic-context'};},
  async call(command){events.push('call:'+command.op+':'+(command.method??command.action??''));
   if(command.op==='trackBankWindow'&&command.action==='state'){const owner=command.scope==='trackChildren'?cursor:null,entries=command.scope==='trackRoots'?[...roots,master]:command.scope==='trackChildren'?[{...find(owner),id:owner,type:'Master'},...(find(owner)?.children??[])]:[...flatRows(),master];return bankReceipt(command.scope,entries,offsets[command.scope]??0,owner,false);}
   if(command.op==='trackWindow'){const entries=command.scope==='trackRoots'?[...roots,master]:command.scope==='trackChildren'?[{...find(command.parentTrackId),id:command.parentTrackId,type:'Master'},...(find(command.parentTrackId)?.children??[])]:[...flatRows(),master],offset=offsets[command.scope]??0,owner=command.scope==='trackChildren'?command.parentTrackId:null,receipt=bankReceipt(command.scope,entries,offset,owner,true);return{...receipt,data:{items:receipt.actual.items,count:entries.length,offset,parentTrackId:owner,project:scope.project}};}
   if(command.op==='targetTrack'){const node=find(command.trackId);assert.ok(node,`target track ${command.trackId}`);cursor=node.id;return{success:true,verified:true,executed:false,trackId:node.id,name:node.name,type:node.type,isGroup:node.isGroup,observedParentTrackId:command.expectedParentTrackId};}
   if(command.op==='trackSelectionWindow')return selectionWindowReceipt({count:listTracks().bankItemCount,project:scope.project,projectRootId:scope.projectRootId,buildId:scope.buildId,extensionInstanceId:scope.extensionInstanceId,selectedEditor:selected,selectedMixer:selected,primaryTrackId:selected,sampleBase:ticks});
   if(command.op==='selectTrack'){selected=command.trackId;cursor=command.trackId;return{success:true,verified:true,executed:true,executionUnknown:false,trackId:selected};}
   if(command.op==='inspect')return{success:true,verified:true,executed:false,executionUnknown:false,data:{context:'synthetic-context'}};
   if(command.op==='action'&&command.actionId==='Create Group Track'){assert.deepEqual(command.editorSelectionGuard.trackIds,['id0']);group={...track('group-1','New Group','Group'),isGroup:true,children:[],canHoldAudioData:false};roots.splice(roots.indexOf(a),0,group);return{success:true,verified:true,executed:true,executionUnknown:false,actionId:command.actionId};}
   if(command.op==='invoke'&&command.method==='navigateIntoTrackGroup'){shown=command.args[0].handle.slice('tracks.'.length);return{success:true,verified:true,executed:true,executionUnknown:false};}
   if(command.op==='invoke'&&command.method==='navigateToParentTrackGroup'){shown=scope.projectRootId;return{success:true,verified:true,executed:true,executionUnknown:false};}
   if(command.op==='invoke'&&command.method==='createAudioTrack'){const seed=track('seed-audio','Audio 1','Audio',group.id);group.children.push(seed);return{success:true,verified:true,executed:true,executionUnknown:false};}
   if(command.op==='invoke'&&command.method==='moveTracks'){const source=find(cursor),id=command.path.match(/^tracks\.(.+)\.(before|after)TrackInsertionPoint$/)?.[1],destination=find(id);assert.ok(source&&destination,'move source and destination exist');const oldParent=parentOf(source.id),oldList=oldParent?find(oldParent).children:roots;oldList.splice(oldList.indexOf(source),1);const destParent=parentOf(destination.id),newList=destParent?find(destParent).children:roots;let at=newList.indexOf(destination)+(command.path.includes('.afterTrackInsertionPoint')?1:0);newList.splice(at,0,source);source.parentTrackId=destParent;return{success:true,verified:true,executed:true,executionUnknown:false};}
   if(command.op==='invoke'&&command.method==='deleteObject'){const node=find(cursor),parent=parentOf(node.id);assert.equal(node.id,'seed-audio');find(parent).children.splice(find(parent).children.indexOf(node),1);return{success:true,verified:true,executed:true,executionUnknown:false};}
   if(command.op==='launcherWindow'||command.op==='launcherItems')return syntheticLauncherReceipt({project:scope.project,projectRootId:scope.projectRootId,buildId:scope.buildId,extensionInstanceId:scope.extensionInstanceId},{kind:'clips',trackPath:'cursorTrack',trackId:command.trackId??cursor,count:0,offset:0,items:[],itemsIncluded:command.op==='launcherItems',valueFreshness:'stableGetters'});
   if(command.op==='deviceBankItems')return{success:true,verified:true,executed:false,data:{capacity:16,totalItems:0,offset:0,items:[]}};
   if(command.op==='boundParameters')return{success:true,verified:true,executed:false,data:{parameters:[]}};
   throw new Error('unexpected synthetic command '+JSON.stringify(command));
  },
 };
 return{service,events,state:()=>({roots,group,shown,cursor,selected,list:listTracks()})};
}

test('registered MCP SDK bitwig_group_tracks completes the synthetic default-adapter workflow',async()=>{
 const {service,events,state}=registeredGroupService();
 const tool=definitions.find(item=>item.name==='bitwig_group_tracks');
 const listTool=definitions.find(item=>item.name==='bitwig_list_tracks');
 assert.ok(tool);assert.ok(listTool);
 const args=z.object(tool.schema).strict().parse(input({tracks:[{id:'id0',expectedName:'A'},{id:'id1',expectedName:'B'}],volume:.7,pan:.3}));
 const session=await connectOfflineMcpClient(service);
 let result,trackReadback;
 try{
  const response=await session.client.callTool({name:'bitwig_group_tracks',arguments:args});
  assert.equal(response.isError,false,JSON.stringify(response.structuredContent?.error??response));
  result=response.structuredContent;
  const readResponse=await session.client.callTool({name:'bitwig_list_tracks',arguments:{}});
  assert.equal(readResponse.isError,false,JSON.stringify(readResponse.structuredContent?.error??readResponse));
  trackReadback=readResponse.structuredContent;
 }finally{await session.close();}
 const final=state();
 assert.equal(result.success,true,JSON.stringify({error:result.error,receipts:result.receipts?.map(receipt=>[receipt.tool,receipt.result?.error])}));
 assert.equal(result.verified,true);assert.equal(result.executed,true);assert.equal(result.executionUnknown,false);
 assert.equal(result.group.id,'group-1');assert.deepEqual(result.actualTrackOrder,['group-1','id0','id1']);
 assert.equal(trackReadback.success,true);assert.equal(trackReadback.verified,true);
 assert.deepEqual(trackReadback.tracks.map(track=>track.id),['group-1','id0','id1']);
 assert.deepEqual(trackReadback.tracks.map(({id,parentTrackId,isGroup})=>({id,parentTrackId,isGroup})),[
  {id:'group-1',parentTrackId:null,isGroup:true},
  {id:'id0',parentTrackId:'group-1',isGroup:false},
  {id:'id1',parentTrackId:'group-1',isGroup:false},
 ]);
 assert.equal(trackReadback.tracks.some(track=>track.id==='seed-audio'),false,'independent MCP track readback omits the temporary anchor');
 assert.equal(trackReadback.count,3);
 assert.deepEqual(final.list.tracks.map(track=>track.id),['group-1','id0','id1']);
 assert.deepEqual(final.list.tracks.map(({id,parentTrackId})=>({id,parentTrackId})),[{id:'group-1',parentTrackId:null},{id:'id0',parentTrackId:'group-1'},{id:'id1',parentTrackId:'group-1'}]);
 assert.deepEqual(final.group.children.map(track=>track.id),['id0','id1']);
 assert.deepEqual(final.group.children.map(track=>track.parentTrackId),['group-1','group-1']);
 assert.deepEqual(final.roots.map(track=>track.id),['group-1']);
 assert.equal(final.list.tracks.some(track=>track.id==='seed-audio'),false,'temporary anchor is absent from final independent inventory');
 assert.equal(final.group.name,'Group A-B');assert.equal(final.group.mute,true);assert.equal(final.group.volume,.7);assert.equal(final.group.pan,.3);
 assert.equal(final.shown,scope.projectRootId);
 assert.equal(Object.hasOwn(service.bridge,'call'),false,'synthetic client does not own a live bridge dispatcher');
 assert.ok(events.some(event=>event==='call:invoke:moveTracks'));assert.ok(events.some(event=>event==='call:invoke:deleteObject'));
});
