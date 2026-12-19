import test from 'node:test';import assert from 'node:assert/strict';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {DomainError} from '../src/legacy/core.mjs';import {mutateDevice,verifyDeviceChainDelta} from '../src/legacy/devices.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';
const device=(name,index=0)=>({name,index,type:'audio-effect',enabled:true,isPlugin:false,exists:true,kind:'device',handle:`devices.${index}`,context:'device-context'});
test('device structural readback rejects reordered survivors, wrong copy location and changed properties',()=>{
 const before=[device('EQ+'),device('Compressor+',1),device('Reverb',2)];
 assert.equal(verifyDeviceChainDelta(before,[before[0],before[2]],1,'delete'),true);
 assert.equal(verifyDeviceChainDelta(before,[before[2],before[0]],1,'delete'),false);
 assert.equal(verifyDeviceChainDelta(before,[before[0],before[1],before[1],before[2]],1,'duplicate'),true);
 assert.equal(verifyDeviceChainDelta(before,[before[1],...before],1,'duplicate'),false);
 assert.equal(verifyDeviceChainDelta(before,[before[0],{...before[2],enabled:false}],1,'delete'),false);
 assert.equal(verifyDeviceChainDelta(before,[before[0],{...before[2],exists:false}],1,'delete'),false);
});
function service({disconnect=false,transient=false,omitPinExecution=false}={}){
 let items=[device('EQ+')],mutations=0,postReads=0;const pins={'cursorDevice.isPinned':false,'deviceProbe.isPinned':false},commands=[];
 return {commands,pins,get mutationCount(){return mutations;},get count(){return items.length;},focusTrack:async()=>({id:'track'}),read:async path=>{
  if(path in pins)return{value:pins[path]};if(path==='application.projectName')return{value:'Project'};if(path==='cursorTrack.channelId')return{value:'track'};if(path==='devices.itemCount')return{value:items.length};if(path==='devices.scrollPosition')return{value:0};throw new Error('Unexpected read '+path);
 },page:async()=>{},set:async(path,value)=>{pins[path]=value;return{success:true,verified:true,...(omitPinExecution?{}:{executed:true})};},call:async c=>{
  commands.push(c);if(c.op==='query')return{success:true,data:16};
  if(c.op==='deviceBankItems'){if(transient&&mutations&&postReads++===0)throw new DomainError('SNAPSHOT_INCOMPLETE','Transient bank');return{success:true,data:{items:structuredClone(items),capacity:16,offset:0,totalItems:items.length}};}
  if(c.op==='captureDevice')return{success:true,probeContext:'probe'};
  if(c.op==='inspect')return{success:true,data:{context:'insertion'}};
  if(c.op==='invoke'){
   if(c.dryRun)return{success:true,verified:false,executed:false,state:'DRY_RUN'};
   mutations++;if(disconnect)throw new DomainError('EXTENSION_NOT_CONNECTED','Disconnected after submission');
   if(c.method==='deleteObject')items=[];else items=[items[0],device('EQ+',1)];return{success:false,verified:false,executed:true,state:'COMMAND_EXECUTED'};
  }throw new Error('Unexpected command');
 }};
}
const args=action=>({track:{id:'track'},route:[{index:0,name:'EQ+',type:'audio-effect'}],action,dryRun:false});
test('device duplicate waits for independent chain through transient observer state and never repeats mutation',async()=>{
 const s=service({transient:true}),result=await mutateDevice(s,args('duplicate'));assert.equal(result.verified,true);assert.equal(s.mutationCount,1);assert.equal(result.actualCount,2);assert.equal(result.resultRoute[0].index,1);
 const native=s.commands.find(c=>c.op==='invoke');assert.equal(native.path,'deviceProbe.afterDeviceInsertionPoint');assert.deepEqual(native.args,[[{handle:'deviceProbe'}]]);assert.ok(native.preconditions.some(p=>p.path==='deviceProbe.equals.devices.0'&&p.value===true));assert.ok(native.preconditions.some(p=>p.path==='devices.itemCount'&&p.value===1));assert.deepEqual(s.pins,{'cursorDevice.isPinned':false,'deviceProbe.isPinned':false});
});
test('device delete independently verifies empty chain, while dry-run does not execute',async()=>{
 const s=service(),result=await mutateDevice(s,args('delete'));assert.equal(result.verified,true);assert.equal(s.count,0);assert.equal(s.mutationCount,1);
 const dry=service(),planned=await mutateDevice(dry,{...args('delete'),dryRun:true});assert.equal(planned.state,'DRY_RUN');assert.equal(dry.count,1);assert.equal(dry.mutationCount,0);
 const command=s.commands.find(c=>c.op==='invoke');assert.equal(command.path,'devices.0');assert.equal(command.context,'device-context');assert.ok(command.preconditions.some(p=>p.path==='devices.0.position'&&p.value===0));assert.ok(!s.commands.some(c=>c.op==='captureDevice'));
});
test('device mutation preserves execution uncertainty after transport failure',async()=>{
 const s=service({disconnect:true}),result=await mutateDevice(s,args('delete'));assert.equal(result.success,false);assert.equal(result.executed,null);assert.equal(result.executionUnknown,true);assert.equal(s.mutationCount,1);
});
test('device mutation stops before dispatch when cursor-pin execution receipt is incomplete',async()=>{
 const s=service({omitPinExecution:true}),result=await mutateDevice(s,args('delete'));assert.equal(result.success,false);assert.equal(result.executed,null);assert.equal(result.executionUnknown,true);assert.equal(result.noAutomaticRetry,true);assert.equal(s.mutationCount,0);assert.equal(s.commands.some(c=>c.op==='invoke'),false);
});

for(const [action,name,method,path]of [
 ['duplicate','bitwig_duplicate_device','copyDevices','deviceProbe.afterDeviceInsertionPoint'],
 ['delete','bitwig_delete_device','deleteObject','devices.0'],
])test(`MCP ${name} handler routes a validated dry-run without changing the synthetic chain`,async()=>{
 const definition=definitions.find(item=>item.name===name);assert.ok(definition);
 const input=z.object(definition.schema).parse({track:{id:'track'},route:[{index:0,name:'EQ+',type:'audio-effect'}],confirm:true,dryRun:true});
 const s=service(),result=await definition.handler(s,input),command=s.commands.find(c=>c.op==='invoke');
 assert.equal(result.state,'DRY_RUN');assert.equal(result.executed,false);assert.equal(s.count,1);assert.equal(s.mutationCount,0);
 assert.ok(command);assert.equal(command.method,method);assert.equal(command.path,path);assert.equal(command.dryRun,true);
 assert.deepEqual(s.pins,{'cursorDevice.isPinned':false,'deviceProbe.isPinned':false});
});

test('device duplicate and delete dry-runs pass through the registered MCP SDK client',async()=>{
 for(const [action,name,method,path]of [
  ['duplicate','bitwig_duplicate_device','copyDevices','deviceProbe.afterDeviceInsertionPoint'],
  ['delete','bitwig_delete_device','deleteObject','devices.0'],
 ]){
  const definition=definitions.find(item=>item.name===name);assert.ok(definition);
  const input=z.object(definition.schema).parse({...args(action),confirm:true,dryRun:true});
  const s=service(),session=await connectOfflineMcpClient(s);
  try{
   const response=await session.client.callTool({name,arguments:input});
   assert.equal(response.isError,false,`${name} SDK call succeeds`);
   const result=response.structuredContent;
   assert.equal(result.state,'DRY_RUN');assert.equal(result.executed,false);
   assert.equal(s.count,1);assert.equal(s.mutationCount,0);
   const command=s.commands.find(c=>c.op==='invoke');assert.ok(command);
   assert.equal(command.method,method);assert.equal(command.path,path);assert.equal(command.dryRun,true);
  }finally{await session.close();}
 }
});
