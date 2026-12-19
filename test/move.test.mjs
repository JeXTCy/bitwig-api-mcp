import test from 'node:test';import assert from 'node:assert/strict';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {movePlan,moveDevice} from '../src/legacy/move.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';
const device=name=>({name,type:'audio-effect',enabled:true,isPlugin:false,exists:true,kind:'device'}),bank=names=>({count:names.length,items:names.map(device)});
test('move planning keeps insertion coordinates from before removal and preserves exact survivors',()=>{
 const b=bank(['EQ+','Tool','Reverb']);let p=movePlan(b,b,0,3,true);assert.equal(p.resultIndex,2);assert.deepEqual(p.destinationExpected.map(d=>d.name),['Tool','Reverb','EQ+']);
 p=movePlan(b,b,2,0,true);assert.equal(p.resultIndex,0);assert.deepEqual(p.sourceExpected.map(d=>d.name),['Reverb','EQ+','Tool']);
 assert.equal(movePlan(b,b,1,2,true).unchanged,true);
 const cross=movePlan(b,bank([]),0,0,false);assert.deepEqual(cross.sourceExpected.map(d=>d.name),['Tool','Reverb']);assert.deepEqual(cross.destinationExpected.map(d=>d.name),['EQ+']);
});
test('move refuses missing entries, invalid bounds and inconsistent views of the same chain',()=>{
 assert.throws(()=>movePlan({...bank(['EQ+']),count:2},bank([]),0,0,false),e=>e.code==='SNAPSHOT_INCOMPLETE');
 assert.throws(()=>movePlan(bank(['EQ+']),bank([]),0,1,false),e=>e.code==='STALE_TARGET');
 assert.throws(()=>movePlan(bank(['EQ+']),bank(['Tool']),0,0,true),e=>e.code==='SNAPSHOT_INCOMPLETE');
});
test('move blocks cycles before cursor navigation or project mutation',async()=>{
 const route=[{index:0,name:'FX Layer',type:'audio-effect'}],s={track:async()=>({id:'same'}),read:async()=>({value:'Project'}),set:async()=>{throw new Error('Must not navigate');}};
 const result=await moveDevice(s,{track:{id:'same'},route,destination:{track:{id:'same'},parentRoute:route,container:{kind:'layer',index:0,name:'Layer',channelId:'channel'},index:0}});
 assert.equal(result.success,false);assert.equal(result.error.code,'CYCLIC_DEVICE_MOVE');assert.equal(result.executed,false);
});
function fakeService({disconnect=false,readFail=false,equalityFail=false,layerTarget=false,layerIdChanges=false}={}){
 const content=new Map([['Kick',[{...device('EQ+'),token:'eq'},{...device('Tool'),token:'tool'}]],['Bass',[{...device(layerTarget?'FX Layer':'Reverb'),token:'reverb'}]],['Layer',[]]]),bindings={},positions={},pins={},commands=[],owners={};let current='Kick',reference,probe,mutations=0;
 const chain=path=>content.get(path.includes('.layers.')?'Layer':bindings[path.split('.')[0]]);
 const item=handle=>{const match=handle.match(/^(moveOrigin|moveTarget)\.(?:devices|layers\.0\.devices)\.(\d+)$/);return match?chain(handle)[+(positions[match[1]]||0)+ +match[2]]:undefined;};
 const s={commands,get mutations(){return mutations;},get content(){return content;},track:async a=>({id:a.id}),focusTrack:async a=>{current=a.id;return{id:a.id};},page:async(path,index)=>{positions[path.split('.')[0]]=index;},set:async(path,value)=>{pins[path]=value;return{success:true};},read:async path=>{
  if(readFail&&mutations)throw Object.assign(new Error('Read disconnected after command'),{code:'EXTENSION_NOT_CONNECTED'});
  if(path==='application.projectName')return{value:'Project'};if(path.endsWith('.isPinned'))return{value:pins[path]||false};
  if(path.endsWith('.track.channelId'))return{value:bindings[path.split('.')[0]]};
  if(path.endsWith('.track.exists'))return{value:true};
  if(path==='moveTarget.layers.0.channelId')return{value:layerIdChanges&&mutations?'changed-channel':'layer-id'};
  if(path==='moveTarget.layers.0.name')return{value:mutations?'EQ+':'Layer 1'};
  if(path.startsWith('moveTarget.owner.')){const suffix=path.slice('moveTarget.owner.'.length);if(suffix==='exists')return{value:true};if(suffix==='channel.channelId')return{value:bindings.moveTarget};if(suffix==='name')return{value:owners.moveTarget.name};if(suffix==='deviceType')return{value:owners.moveTarget.type};}
  if(path.endsWith('.itemCount'))return{value:path==='moveTarget.layers.itemCount'?1:chain(path).length};if(path.endsWith('.scrollPosition'))return{value:positions[path.split('.')[0]]||0};
  if(path.startsWith('moveReference.equals.'))return{value:!(equalityFail&&mutations)&&reference===item(path.slice('moveReference.equals.'.length))};
  throw new Error('Unexpected read '+path);
 },call:async c=>{
  commands.push(c);
  if(c.op==='moveBindTrack'){bindings[c.scope]=current;return{success:true};}
  if(c.op==='inspect')return{success:true,data:{context:c.path}};
  if(c.op==='query')return{success:true,data:16};
  if(c.op==='deviceBankItems'){if(c.path==='moveTarget.layers')return{success:true,data:{capacity:16,offset:0,totalItems:1,items:[{kind:'channel',exists:true,index:0,handle:'moveTarget.layers.0',channelId:'layer-id',name:'Layer 1'}]}};const key=c.path.split('.')[0],offset=positions[key]||0,items=chain(c.path);return{success:true,data:{capacity:16,offset,totalItems:items.length,items:items.slice(offset,offset+16).map((d,i)=>({...d,index:offset+i,handle:c.path+'.'+i,context:'fresh'}))}};}
  if(c.op==='captureDevice'){probe=item(c.path);return{success:true};}
  if(c.op==='moveCaptureDevice'){if(c.cursorPath.endsWith('.owner'))owners[c.cursorPath.split('.')[0]]=probe;else reference=item(c.path);return{success:true};}
  if(c.op==='invoke'){
   if(c.dryRun)return{success:true,executed:false,state:'DRY_RUN'};
   mutations++;const moved=item(c.args[0][0].handle),source=content.get(bindings.moveOrigin),destination=chain(c.path),index=source.indexOf(moved),target=c.path.endsWith('.beforeDeviceInsertionPoint')?destination.indexOf(item(c.path.replace('.beforeDeviceInsertionPoint',''))):destination.length;
   source.splice(index,1);destination.splice(source===destination&&target>index?target-1:target,0,moved);
   if(disconnect)throw Object.assign(new Error('Unknown execution after disconnect'),{code:'EXTENSION_NOT_CONNECTED'});
   return{success:false,executed:true,state:'COMMAND_EXECUTED'};
  }throw new Error('Unexpected command '+c.op);
 }};return s;
}
const crossArgs={track:{id:'Kick'},route:[{index:0,name:'EQ+',type:'audio-effect'}],destination:{track:{id:'Bass'},parentRoute:[],index:1},confirm:true,dryRun:false};
test('cross-track move executes once with source guards and independent moved-object equality',async()=>{
 const s=fakeService(),result=await moveDevice(s,crossArgs);assert.equal(result.verified,true);assert.equal(result.sameChain,false);assert.equal(s.mutations,1);assert.deepEqual(s.content.get('Kick').map(d=>d.name),['Tool']);assert.deepEqual(s.content.get('Bass').map(d=>d.name),['Reverb','EQ+']);
 const command=s.commands.find(c=>c.op==='invoke');assert.equal(command.path,'moveTarget.track.endOfDeviceChainInsertionPoint');assert.equal(command.method,'moveDevices');assert.deepEqual(command.args,[[{handle:'moveOrigin.devices.0'}]]);assert.ok(command.preconditions.some(g=>g.path==='moveReference.equals.moveOrigin.devices.0'&&g.value===true));assert.ok(command.preconditions.some(g=>g.path==='moveOrigin.devices.0.position'&&g.value===0));
});
test('move distinguishes transport uncertainty from a read failure after known execution',async()=>{
 const uncertain=fakeService({disconnect:true}),unknown=await moveDevice(uncertain,crossArgs);assert.equal(unknown.executed,null);assert.equal(unknown.executionUnknown,true);assert.equal(uncertain.mutations,1);
 const disconnected=fakeService({readFail:true}),known=await moveDevice(disconnected,crossArgs);assert.equal(known.executed,true);assert.equal(known.success,false);assert.equal(known.executionUnknown,false);assert.equal(disconnected.mutations,1);
});
test('matching chain labels never verify a move without observed target object equality',async()=>{
 const s=fakeService({equalityFail:true}),result=await moveDevice(s,crossArgs);assert.equal(result.success,false);assert.equal(result.verified,false);assert.equal(result.executed,true);assert.equal(result.error.code,'READBACK_TIMEOUT');assert.equal(s.mutations,1);
});
const layerArgs={...crossArgs,destination:{track:{id:'Bass'},parentRoute:[{index:0,name:'FX Layer',type:'audio-effect'}],container:{kind:'layer',index:0,name:'Layer 1',channelId:'layer-id'},index:0}};
test('move tolerates automatic layer display rename after insertion while preserving native channel identity',async()=>{
 const s=fakeService({layerTarget:true}),result=await moveDevice(s,layerArgs);assert.equal(result.verified,true);assert.equal(s.mutations,1);assert.deepEqual(s.content.get('Layer').map(d=>d.name),['EQ+']);
});
test('automatic name allowance never accepts a changed layer channel ID after execution',async()=>{
 const s=fakeService({layerTarget:true,layerIdChanges:true}),result=await moveDevice(s,layerArgs);assert.equal(result.success,false);assert.equal(result.executed,true);assert.equal(result.error.code,'READBACK_TIMEOUT');assert.equal(s.mutations,1);
});

test('MCP bitwig_move_device handler sends its checked synthetic move only as a dry-run',async()=>{
 const definition=definitions.find(item=>item.name==='bitwig_move_device');assert.ok(definition);
 const input=z.object(definition.schema).parse({...crossArgs,dryRun:true});
 const s=fakeService(),result=await definition.handler(s,input),command=s.commands.find(item=>item.op==='invoke');
 assert.equal(result.state,'DRY_RUN');assert.equal(result.executed,false);assert.equal(s.mutations,0);
 assert.ok(command);assert.equal(command.method,'moveDevices');assert.equal(command.dryRun,true);
 assert.deepEqual(command.args,[[{handle:'moveOrigin.devices.0'}]]);
});

test('bitwig_move_device dry-run passes through the registered MCP SDK client',async()=>{
 const input=z.object(definitions.find(item=>item.name==='bitwig_move_device').schema).parse({...crossArgs,dryRun:true});
 const s=fakeService(),session=await connectOfflineMcpClient(s);
 try{
  const response=await session.client.callTool({name:'bitwig_move_device',arguments:input});
  assert.equal(response.isError,false);assert.equal(response.structuredContent.state,'DRY_RUN');
  assert.equal(response.structuredContent.executed,false);assert.equal(s.mutations,0);
  const command=s.commands.find(item=>item.op==='invoke');assert.ok(command);
  assert.equal(command.method,'moveDevices');assert.equal(command.dryRun,true);
  assert.deepEqual(command.args,[[{handle:'moveOrigin.devices.0'}]]);
 }finally{await session.close();}
});
