import test from 'node:test';import assert from 'node:assert/strict';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {listDeviceTree,bindRoute,selectDeviceRoute,readDeviceBank} from '../src/legacy/traversal.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';
test('empty track tree never tries to pin absent devices and verifies zero roots',async()=>{
 const reads=[];const s={focusTrack:async()=>({id:'track'}),read:async path=>{reads.push(path);if(path==='devices.itemCount'||path==='devices.scrollPosition')return{value:0};throw new Error('Unexpected read');},page:async()=>{},call:async()=>{throw new Error('No call expected');},set:async()=>{throw new Error('Absent cursor pin attempted');}};
 const result=await listDeviceTree(s,{track:{id:'track'},maxDepth:16,maxNodes:256});assert.equal(result.complete,true);assert.equal(result.visitedDevices,0);assert.deepEqual(result.tree,[]);assert.ok(!reads.some(p=>p.endsWith('isPinned')));
});
test('device bank read clamps a now-invalid viewport after deleting its final global item',async()=>{
 let position=16;const pages=[];const s={read:async p=>({value:p.endsWith('.itemCount')?16:position}),page:async(p,v)=>{if(v>=16)throw new Error('Invalid restored viewport');pages.push(v);position=v;},call:async()=>({success:true,data:{capacity:16,offset:position,totalItems:16,items:Array.from({length:16},(_,i)=>({index:i,exists:true}))}})};
 const result=await readDeviceBank(s,'devices');assert.equal(result.count,16);assert.equal(result.items.length,16);assert.equal(pages.at(-1),15);
});
test('route selection restores both prior pins when identity changed before capture',async()=>{
 const pins={'cursorDevice.isPinned':false,'deviceProbe.isPinned':false};let mutations=0;
 const s={focusTrack:async()=>({id:'track'}),read:async p=>({value:p in pins?pins[p]:p==='cursorTrack.channelId'?'track':1}),set:async(p,v)=>{pins[p]=v;return{success:true,verified:true};},page:async()=>{},call:async c=>c.op==='query'?{success:true,data:16}:c.op==='deviceBankItems'?{success:true,data:{items:[{index:0,exists:true,kind:'device',name:'Renamed',type:'audio-effect'}]}}:(mutations++,{success:true}),invoke:async()=>{mutations++;throw new Error('Wrong device must never be selected');}};
 await assert.rejects(selectDeviceRoute(s,{track:{id:'track'},route:[{index:0,name:'Expected',type:'audio-effect'}]}),e=>e.code==='STALE_TARGET');assert.deepEqual(pins,{'cursorDevice.isPinned':false,'deviceProbe.isPinned':false});assert.equal(mutations,0);
});
test('route selection refuses a missing independent equality even when device names agree',async()=>{
 const pins={'cursorDevice.isPinned':false,'deviceProbe.isPinned':false};
 const s={focusTrack:async()=>({id:'track'}),read:async p=>({value:p in pins?pins[p]:p==='cursorTrack.channelId'?'track':p==='cursorDevice.equals.deviceProbe'?false:1}),set:async(p,v)=>{pins[p]=v;return{success:true};},page:async()=>{},call:async c=>c.op==='query'?{success:true,data:16}:c.op==='deviceBankItems'?{success:true,data:{items:[{index:0,exists:true,kind:'device',name:'EQ+',type:'audio-effect',handle:'devices.0',context:'fresh'}]}}:{success:true},invoke:async()=>({success:true})};
 await assert.rejects(selectDeviceRoute(s,{track:{id:'track'},route:[{index:0,name:'EQ+',type:'audio-effect'}]}),e=>e.code==='READBACK_MISMATCH');assert.deepEqual(pins,{'cursorDevice.isPinned':false,'deviceProbe.isPinned':false});
});
test('route rejects changed device names before probe capture or cursor selection',async()=>{
 let captures=0;const s={read:async p=>({value:p==='cursorTrack.channelId'?'track':1}),page:async()=>{},call:async c=>c.op==='query'?{success:true,data:16}:c.op==='deviceBankItems'?{success:true,data:{items:[{index:0,exists:true,kind:'device',name:'Different',type:'audio-effect',handle:'devices.0',context:'current'}]}}:(captures++,{success:true}),invoke:async()=>{throw new Error('Must not select stale target');}};
 await assert.rejects(bindRoute(s,{id:'track'},[{index:0,name:'Expected',type:'audio-effect'}]),e=>e.code==='STALE_TARGET');assert.equal(captures,0);
});

test('MCP bitwig_list_device_tree handler returns the verified empty synthetic chain',async()=>{
 const definition=definitions.find(item=>item.name==='bitwig_list_device_tree');assert.ok(definition);
 const input=z.object(definition.schema).parse({track:{id:'track'}}),pages=[];
 const service={
  focusTrack:async target=>({id:target.id,name:'Fixture Track'}),
  read:async path=>({value:path==='devices.itemCount'?0:0}),
  page:async(path,offset)=>pages.push({path,offset}),
  call:async()=>{throw new Error('Empty chain must not request item data');},
  set:async()=>{throw new Error('Empty chain must not pin a device cursor');},
 };
 const result=await definition.handler(service,input);
 assert.equal(result.success,true);assert.equal(result.verified,true);assert.equal(result.complete,true);
 assert.equal(result.rootCount,0);assert.deepEqual(result.tree,[]);assert.equal(pages.length,1);
 assert.deepEqual(pages[0],{path:'devices.scrollPosition',offset:0});
});

test('MCP bitwig_select_device_route handler rejects a stale route before capture or cursor selection',async()=>{
 const definition=definitions.find(item=>item.name==='bitwig_select_device_route');assert.ok(definition);
 const input=z.object(definition.schema).parse({track:{id:'track'},route:[{index:0,name:'Expected',type:'audio-effect'}]});
 const pins={'cursorDevice.isPinned':false,'deviceProbe.isPinned':false},commands=[];
 const service={
  focusTrack:async target=>({id:target.id}),
  read:async path=>({value:path in pins?pins[path]:path==='cursorTrack.channelId'?'track':1}),
  set:async(path,value)=>{pins[path]=value;return{success:true,verified:true,executed:true};},
  page:async()=>{},
  call:async command=>{
   commands.push(structuredClone(command));
   if(command.op==='query')return{success:true,data:16};
   if(command.op==='deviceBankItems')return{success:true,data:{items:[{index:0,exists:true,kind:'device',name:'Renamed',type:'audio-effect',handle:'devices.0',context:'fresh'}]}};
   throw new Error(`unexpected command ${command.op}`);
  },
  invoke:async()=>{throw new Error('A stale route must not select a cursor device');},
 };
 await assert.rejects(definition.handler(service,input),error=>error.code==='STALE_TARGET');
 assert.equal(commands.some(command=>command.op==='captureDevice'),false);
 assert.deepEqual(pins,{'cursorDevice.isPinned':false,'deviceProbe.isPinned':false});
});

test('device tree and route selection cases pass through the registered MCP SDK client',async t=>{
 await t.test('bitwig_list_device_tree returns the verified empty synthetic chain',async()=>{
  const pages=[];
  const service={
   focusTrack:async target=>({id:target.id,name:'Fixture Track'}),
   read:async path=>({value:path==='devices.itemCount'?0:0}),
   page:async(path,offset)=>pages.push({path,offset}),
   call:async()=>{throw new Error('Empty chain must not request item data');},
   set:async()=>{throw new Error('Empty chain must not pin a device cursor');},
  };
  const session=await connectOfflineMcpClient(service);
  try{
   const response=await session.client.callTool({name:'bitwig_list_device_tree',arguments:{track:{id:'track'}}});
   assert.equal(response.isError,false);assert.equal(response.structuredContent.verified,true);
   assert.equal(response.structuredContent.complete,true);assert.deepEqual(response.structuredContent.tree,[]);
   assert.deepEqual(pages,[{path:'devices.scrollPosition',offset:0}]);
  }finally{await session.close();}
 });

 await t.test('bitwig_select_device_route rejects stale identity before capture or selection',async()=>{
  const pins={'cursorDevice.isPinned':false,'deviceProbe.isPinned':false},commands=[];
  const service={
   focusTrack:async target=>({id:target.id}),
   read:async path=>({value:path in pins?pins[path]:path==='cursorTrack.channelId'?'track':1}),
   set:async(path,value)=>{pins[path]=value;return{success:true,verified:true,executed:true};},
   page:async()=>{},
   call:async command=>{
    commands.push(structuredClone(command));
    if(command.op==='query')return{success:true,data:16};
    if(command.op==='deviceBankItems')return{success:true,data:{items:[{index:0,exists:true,kind:'device',name:'Renamed',type:'audio-effect',handle:'devices.0',context:'fresh'}]}};
    throw new Error(`unexpected command ${command.op}`);
   },
   invoke:async()=>{throw new Error('A stale route must not select a cursor device');},
  };
  const session=await connectOfflineMcpClient(service);
  try{
   const response=await session.client.callTool({name:'bitwig_select_device_route',arguments:{track:{id:'track'},route:[{index:0,name:'Expected',type:'audio-effect'}]}});
   assert.equal(response.isError,true);assert.equal(response.structuredContent.error.code,'STALE_TARGET');
   assert.equal(commands.some(command=>command.op==='captureDevice'),false);
   assert.deepEqual(pins,{'cursorDevice.isPinned':false,'deviceProbe.isPinned':false});
  }finally{await session.close();}
 });

 await t.test('bitwig_select_device_route selects one synthetic target and verifies it through an independent cursor readback',async()=>{
  const pins={'cursorDevice.isPinned':false,'deviceProbe.isPinned':false},commands=[],reads=[],pages=[],sets=[],invokes=[];
  const service={
   focusTrack:async target=>({id:target.id,name:'Fixture Track'}),
   read:async path=>{
    reads.push(path);
    if(path in pins)return{value:pins[path]};
    if(path==='cursorTrack.channelId')return{value:'track'};
    if(path==='devices.itemCount')return{value:1};
    if(path==='devices.scrollPosition')return{value:0};
    if(path==='cursorDevice.equals.deviceProbe')return{value:true};
    if(path==='cursorDevice.name')return{value:'EQ+'};
    if(path==='cursorDevice.deviceType')return{value:'audio-effect'};
    throw new Error(`Unexpected read ${path}`);
   },
   set:async(path,value)=>{sets.push({path,value});pins[path]=value;return{success:true,verified:true,executed:false};},
   page:async(path,offset)=>pages.push({path,offset}),
   call:async command=>{
    commands.push(structuredClone(command));
    if(command.op==='query')return{success:true,data:16};
    if(command.op==='deviceBankItems')return{success:true,data:{capacity:16,offset:0,totalItems:1,items:[{index:0,exists:true,kind:'device',name:'EQ+',type:'audio-effect',handle:'devices.0',context:'fixture-chain-v1'}]}};
    if(command.op==='captureDevice')return{success:true,data:{context:'fixture-probe-v1'}};
    if(command.op==='inspect'&&command.path==='cursorDevice')return{success:true,data:{context:'fixture-selected-v1'}};
    throw new Error(`unexpected command ${command.op}`);
   },
   invoke:async(target,method,args,equality,expected)=>{
    invokes.push({target,method,args:structuredClone(args),equality,expected});
    return{success:true,verified:true,executed:false};
   },
  };
  const session=await connectOfflineMcpClient(service);
  try{
   const response=await session.client.callTool({name:'bitwig_select_device_route',arguments:{track:{id:'track'},route:[{index:0,name:'EQ+',type:'audio-effect'}]}});
   assert.equal(response.isError,false);
   assert.equal(response.structuredContent.success,true);assert.equal(response.structuredContent.verified,true);
   assert.equal(response.structuredContent.state,'TARGET_STATE_VERIFIED');
   assert.equal(response.structuredContent.context,'fixture-selected-v1');
   assert.equal(response.structuredContent.primaryCursorPinned,true);assert.equal(response.structuredContent.previousPrimaryPin,false);
   assert.deepEqual(response.structuredContent.route,[{index:0,name:'EQ+',type:'audio-effect'}]);
   assert.deepEqual(invokes,[{target:'cursorDevice',method:'selectDevice',args:[{handle:'deviceProbe'}],equality:'cursorDevice.equals.deviceProbe',expected:true}]);
   assert.ok(reads.includes('cursorDevice.equals.deviceProbe'));
   assert.ok(reads.includes('cursorDevice.name'));assert.ok(reads.includes('cursorDevice.deviceType'));
   assert.ok(commands.some(command=>command.op==='captureDevice'&&command.path==='devices.0'&&command.context==='fixture-chain-v1'));
   assert.deepEqual(pages,[{path:'devices.scrollPosition',offset:0}]);
   assert.deepEqual(sets,[
    {path:'cursorDevice.isPinned',value:true},
    {path:'deviceProbe.isPinned',value:true},
    {path:'deviceProbe.isPinned',value:false},
   ]);
   assert.deepEqual(pins,{'cursorDevice.isPinned':true,'deviceProbe.isPinned':false});
  }finally{await session.close();}
 });
});
