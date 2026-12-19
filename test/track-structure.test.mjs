import test from 'node:test';import assert from 'node:assert/strict';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {DomainError} from '../src/legacy/core.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';
const handler=name=>definitions.find(d=>d.name===name).handler;
function service({deleteTarget=false,foreignReplacement=false,failRead=false}={}){
 const original={id:'original',name:'Original',type:'Instrument',arm:true};const own={id:'own',name:'Test',type:'Audio',arm:false,handle:'tracks.1',context:'own-context'};
 let invoked=false,reads=0;const commands=[];
 const baseline={count:deleteTarget?2:1,bankItemCount:deleteTarget?3:2,tracks:deleteTarget?[original,own]:[original],master:{id:'master',isMaster:true,name:'Master'}};
 const extensionInstanceId='20000000-0000-4000-8000-000000000001',buildId='a'.repeat(64),projectScope={projectRootId:'10000000-0000-4000-8000-000000000001',rootRevision:1,project:'Test project',nameRevision:1,extension:{instance:extensionInstanceId,build:buildId}};
 baseline.projectScope=projectScope;
 const bridge={connected:true,compatible:true,connectionGeneration:1,scopeGeneration:0,state:{extensionInstanceId,buildId}};
 return {bridge,commands,async read(path){
  const values={'project.getRootTrackGroup.channelId':projectScope.projectRootId,'project.getRootTrackGroup.exists':true,'application.projectName':'Test project','tracks.itemCount':baseline.bankItemCount+(invoked&&!deleteTarget?1:0)};
  if(!(path in values))throw new Error(`Unexpected read: ${path}`);
  return{success:true,verified:true,value:values[path],context:'scope',observedRevision:path==='tracks.itemCount'&&invoked?2:1};
 },async listTracks(){reads++;if(!invoked)return baseline;if(failRead){const e=new Error('disconnected');e.code='EXTENSION_NOT_CONNECTED';throw e;}if(reads===2)throw new DomainError('SNAPSHOT_INCOMPLETE','transitional',{result:{success:false,executed:false}});return deleteTarget?{...baseline,count:1,bankItemCount:2,tracks:[foreignReplacement?{...original,id:'replacement'}:original]}:{...baseline,count:2,bankItemCount:3,tracks:[{...original,arm:false},own]};},async track(t){return t.id==='master'?baseline.master:own;},async set(){throw new Error('Unexpected set');},async call(c){commands.push(c);if(c.op==='inspect')return{success:true,data:{context:'fresh-context'}};invoked=!c.dryRun;return{success:true,executed:!c.dryRun,verified:false,state:c.dryRun?'DRY_RUN':'COMMAND_EXECUTED'};}};
}
test('create proves later ID difference through a transient snapshot and reports native arm change',async()=>{
 const s=service();const result=await handler('bitwig_create_track')(s,{type:'audio',position:-1,confirm:true});
 assert.equal(result.verified,true);assert.equal(result.track.id,'own');assert.deepEqual(result.existingArmChanges,[{id:'original',previous:true,actual:false}]);
 assert.deepEqual(s.commands.find(c=>c.op==='invoke').preconditions,[{path:'application.projectName',value:'Test project'},{path:'tracks.itemCount',value:2},{path:'project.getRootTrackGroup.channelId',value:'10000000-0000-4000-8000-000000000001',observedRevision:1}]);
});
test('delete protects Master and stale name before mutation and verifies independent ID absence',async()=>{
 for(const args of [{trackId:'master',expectedName:'Master'},{trackId:'own',expectedName:'Other'}]){
  const s=service({deleteTarget:true});await assert.rejects(handler('bitwig_delete_track')(s,{...args,confirm:true}));assert.ok(!s.commands.some(c=>c.op==='invoke'));
 }
 const s=service({deleteTarget:true});const result=await handler('bitwig_delete_track')(s,{trackId:'own',expectedName:'Test',confirm:true});assert.equal(result.verified,true);assert.equal(result.deletedTrackId,'own');
 assert.ok(s.commands.find(c=>c.op==='invoke').preconditions.some(p=>p.path==='tracks.1.channelId'&&p.value==='own'));
});
test('structural dry-run never creates, and post-command disconnect preserves executed uncertainty',async()=>{
 const dry=service();const plan=await handler('bitwig_create_track')(dry,{type:'audio',position:-1,confirm:true,dryRun:true});assert.equal(plan.executed,false);
 const fail=service({failRead:true});const result=await handler('bitwig_create_track')(fail,{type:'audio',position:-1,confirm:true});assert.equal(result.success,false);assert.equal(result.verified,false);assert.equal(result.executed,true);assert.equal(result.error.code,'EXECUTION_UNKNOWN');assert.equal(result.executionUnknown,true);assert.equal(result.mainCommandExecutionKnown,true);assert.equal(fail.commands.filter(c=>c.op==='invoke').length,1);
});

test('create and delete track schema-valid dry-runs route through the MCP SDK without a write',async()=>{
 for(const [name,args,options] of [
  ['bitwig_create_track',{type:'audio',position:-1,confirm:true,dryRun:true},{}],
  ['bitwig_delete_track',{trackId:'own',expectedName:'Test',confirm:true,dryRun:true},{deleteTarget:true}],
 ]){
  const tool=definitions.find(d=>d.name===name);assert.ok(tool,`missing MCP definition: ${name}`);
  const validArgs=z.object(tool.schema).strict().parse(args),s=service(options),session=await connectOfflineMcpClient(s);
  try{
   const response=await session.client.callTool({name,arguments:validArgs});
   assert.equal(response.isError,false,`${name} SDK call succeeds`);
   const result=response.structuredContent;assert.equal(result.success,true);assert.equal(result.verified,false);assert.equal(result.executed,false);assert.equal(result.state,'DRY_RUN');
   assert.ok(s.commands.every(command=>command.op!=='invoke'||command.dryRun===true),`${name} dispatched no live invoke`);
  }finally{await session.close();}
 }
});

test('create and delete track positive workflows pass through MCP SDK and verify the synthetic final inventory',async()=>{
 for(const [name,args,options,expectedMethod] of [
  ['bitwig_create_track',{type:'audio',position:-1,confirm:true},{},'createAudioTrack'],
  ['bitwig_delete_track',{trackId:'own',expectedName:'Test',confirm:true},{deleteTarget:true},'deleteObject'],
 ]){
  const tool=definitions.find(d=>d.name===name);assert.ok(tool,`missing MCP definition: ${name}`);
  const validArgs=z.object(tool.schema).strict().parse(args),s=service(options),session=await connectOfflineMcpClient(s);
  try{
   const response=await session.client.callTool({name,arguments:validArgs});
   assert.equal(response.isError,false,`${name} SDK call succeeds`);
   const result=response.structuredContent;
   assert.equal(result.success,true,`${name} reports a successful synthetic workflow`);
   assert.equal(result.verified,true,`${name} requires its independent synthetic inventory readback`);
   assert.equal(result.executed,true,`${name} reports one known synthetic command execution`);
   assert.equal(result.state,'TARGET_STATE_VERIFIED');

   const mutations=s.commands.filter(command=>command.op==='invoke');
   assert.equal(mutations.length,1,`${name} must send exactly one structural command`);
   assert.equal(mutations[0].dryRun,false,`${name} synthetic workflow must exercise the positive path`);
   assert.equal(mutations[0].method,expectedMethod,`${name} must call its expected public API method`);

   const final=await s.listTracks();
   assert.equal(final.master.id,'master',`${name} must preserve Master`);
   if(name==='bitwig_create_track'){
    assert.equal(result.track.id,'own');
    assert.equal(result.track.type,'Audio');
    assert.equal(final.count,2);
    assert.deepEqual(final.tracks.map(track=>track.id),['original','own']);
    assert.equal(final.tracks[0].arm,false);
    assert.deepEqual(result.existingArmChanges,[{id:'original',previous:true,actual:false}]);
    assert.deepEqual(s.commands.find(command=>command.op==='invoke').preconditions,[
     {path:'application.projectName',value:'Test project'},
     {path:'tracks.itemCount',value:2},
     {path:'project.getRootTrackGroup.channelId',value:'10000000-0000-4000-8000-000000000001',observedRevision:1},
    ]);
   }else{
    assert.equal(result.deletedTrackId,'own');
    assert.equal(final.count,1);
    assert.deepEqual(final.tracks.map(track=>track.id),['original']);
    assert.deepEqual(final.tracks[0],{id:'original',name:'Original',type:'Instrument',arm:true});
    assert.ok(mutations[0].preconditions.some(precondition=>precondition.path==='tracks.1.channelId'&&precondition.value==='own'));
   }
  }finally{await session.close();}
 }
});
