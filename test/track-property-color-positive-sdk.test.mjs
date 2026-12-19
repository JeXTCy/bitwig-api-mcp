import assert from 'node:assert/strict';
import test from 'node:test';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';

const project={project:'Offline Track Color',projectRootId:'10000000-0000-4000-8000-000000000001'};
const extension={extensionInstanceId:'20000000-0000-4000-8000-000000000001',buildId:'a'.repeat(64)};
const context='synthetic-track-color-context';
const original=[0.2,0.3,0.4,1];
const requested=[0.8,0.6,0.4,1];

function service(){
 const values={'tracks.0.channelId':'track-1','tracks.0.name':'Lead','tracks.0.color':[...original]};
 const commands=[];
 const read=async path=>{
  assert.ok(Object.hasOwn(values,path),'unexpected synthetic read '+path);
  return{success:true,verified:true,executed:false,executionUnknown:false,value:structuredClone(values[path]),context,observedRevision:1};
 };
 const svc={
  synthetic:true,
  nativeBitwigVerified:false,
  bridge:{connected:true,compatible:true,state:extension},
  commands,
  async track(target){
   assert.deepEqual(target,{id:'track-1',nameMatch:'exact'});
   return{id:'track-1',name:'Lead',handle:'tracks.0',context};
  },
  async read(path){return read(path);},
  async set(path,value,options={}){
   const before=await read(path);
   return svc.call({...options,op:'set',path,value,expectedCurrent:options.expectedCurrent??before.value,context:before.context});
  },
  async call(command){
   commands.push(structuredClone(command));
   if(command.op==='projectIdentity')return{success:true,verified:true,executed:false,data:project};
   if(command.op==='read')return read(command.path);
   if(command.op==='set'){
    assert.equal(command.path,'tracks.0.color');
    assert.deepEqual(command.value,requested);
    assert.deepEqual(command.expectedCurrent,original,'guard must preserve the exact pre-write RGBA including alpha');
    assert.equal(command.context,context);
    assert.equal(command.colorRepresentation,'exact');
    values[command.path]=structuredClone(command.value);
    return{success:true,verified:true,executed:true,executionUnknown:false,state:'SYNTHETIC_TRACK_COLOR_SET',actual:structuredClone(values[command.path]),nativeBitwigVerified:false};
   }
   if(command.op==='sessionSnapshot'){
    assert.deepEqual(command,{op:'sessionSnapshot',path:'tracks.0.',offset:0,limit:256});
    const entries=['tracks.0.channelId','tracks.0.color','tracks.0.name'].sort().map(target=>{
     const sample={target,context,value:structuredClone(values[target])};
     return{target,verified:true,state:'PUBLIC_GETTER_READ',sample};
    });
    return{
     success:true,verified:true,executed:false,executionUnknown:false,
     projectIdentity:project,
     entries,
     data:Object.fromEntries(entries.map(entry=>[entry.target,entry.sample])),
     coverage:{prefix:'tracks.0.',offset:0,limit:256,totalRegisteredValues:entries.length,returnedEntries:entries.length,nextOffset:null,valuesRead:entries.length,unavailableTargets:0,failedValues:0},
    };
   }
   throw new Error('unexpected synthetic operation '+command.op);
  },
 };
 return svc;
}

test('MCP SDK bitwig_set_track_property sets exact synthetic RGBA and separate track getter reads it back',async()=>{
 const setTool=definitions.find(item=>item.name==='bitwig_set_track_property');
 const getTool=definitions.find(item=>item.name==='bitwig_get_track');
 assert.ok(setTool);assert.ok(getTool);
 const setArgs=z.object(setTool.schema).strict().parse({track:{id:'track-1'},property:'color',value:requested,colorRepresentation:'exact',confirm:true,dryRun:false});
 const getArgs=z.object(getTool.schema).strict().parse({track:{id:'track-1'}});
 const svc=service(),session=await connectOfflineMcpClient(svc);
 try{
  const setResponse=await session.client.callTool({name:'bitwig_set_track_property',arguments:setArgs});
  assert.equal(setResponse.isError,false,JSON.stringify(setResponse.structuredContent));
  assert.equal(setResponse.structuredContent.success,true);
  assert.equal(setResponse.structuredContent.verified,true);
  assert.equal(setResponse.structuredContent.executed,true);
  assert.deepEqual(setResponse.structuredContent.actual,requested);
  assert.equal(setResponse.structuredContent.nativeBitwigVerified,false);

  const getResponse=await session.client.callTool({name:'bitwig_get_track',arguments:getArgs});
  assert.equal(getResponse.isError,false,JSON.stringify(getResponse.structuredContent));
  assert.equal(getResponse.structuredContent.success,true);
  assert.equal(getResponse.structuredContent.verified,true);
  assert.equal(getResponse.structuredContent.executed,false);
  assert.deepEqual(getResponse.structuredContent.state['tracks.0.color'].value,requested);
  assert.equal(svc.synthetic,true);
  assert.equal(svc.nativeBitwigVerified,false);
  assert.equal(svc.commands.filter(command=>command.op==='set').length,1);
  assert.equal(svc.commands.filter(command=>command.op==='sessionSnapshot').length,1);
 }finally{await session.close();}
});
