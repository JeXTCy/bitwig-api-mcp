import test from 'node:test';import assert from 'node:assert/strict';import {z} from 'zod';
import {definitions,browserDeviceReadback} from '../src/server.mjs';import {DomainError} from '../src/legacy/core.mjs';import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';
const eq={name:'EQ+',type:'audio-effect'},tool={name:'Tool',type:'audio-effect'};
test('browser commit waits for later independent end insertion and executes only once',async()=>{
 let reads=0,commits=0;const s={browserBinding:{trackId:'track',revision:1},read:async p=>({value:p==='application.projectName'?'Project':p.endsWith('.name')?'Tool':true,observedRevision:1}),page:async()=>{},set:async()=>({success:true,verified:true}),call:async()=>{commits++;return{executed:true,success:false,verified:false};},listDevices:async()=>++reads<3?{count:1,devices:[eq]}:{count:2,devices:[eq,tool]}};
 const result=await definitions.find(d=>d.name==='bitwig_browser_load').handler(s,{index:0,resultName:'Tool',expectedDeviceName:'Tool',confirm:true,dryRun:false});assert.equal(result.verified,true);assert.equal(commits,1);assert.equal(reads,3);assert.equal(s.browserBinding,null);
});
test('bitwig_browser_load dry-run passes its checked result through the registered MCP SDK client',async()=>{
 const definition=definitions.find(d=>d.name==='bitwig_browser_load');
 const args=z.object(definition.schema).parse({index:0,resultName:'Tool',expectedDeviceName:'Tool',confirm:true,dryRun:true});
 const reads=[],pages=[];let listCalls=0,setCalls=0,commitCalls=0;
 const service={browserBinding:{trackId:'track',revision:1},
  read:async path=>{reads.push(path);if(path==='popupBrowser.exists')return{value:true,observedRevision:1};if(path==='application.projectName')return{value:'Project'};if(path==='browserResults.0.name')return{value:'Tool'};throw new Error('Unexpected browser read '+path);},
  listDevices:async track=>{listCalls++;assert.deepEqual(track,{id:'track'});return{count:1,devices:[eq]};},
  page:async(path,offset)=>pages.push({path,offset}),
  set:async()=>{setCalls++;throw new Error('Dry-run must not select the result');},
  call:async()=>{commitCalls++;throw new Error('Dry-run must not commit the browser result');},
 };
 const session=await connectOfflineMcpClient(service);
 try{
  const response=await session.client.callTool({name:'bitwig_browser_load',arguments:args});
  assert.equal(response.isError,false);assert.equal(response.structuredContent.state,'DRY_RUN');
  assert.equal(response.structuredContent.verified,false);assert.equal(response.structuredContent.executed,false);
  assert.equal(response.structuredContent.resultName,'Tool');assert.equal(response.structuredContent.trackId,'track');
  assert.deepEqual(pages,[{path:'browserResults.scrollPosition',offset:0}]);
  assert.equal(listCalls,1);assert.equal(setCalls,0);assert.equal(commitCalls,0);
  assert.deepEqual(service.browserBinding,{trackId:'track',revision:1});
  assert.equal(service.bridge.connected,false);
 }finally{await session.close();}
});
test('browser post-commit disconnect retains executed=true and never retries commit',async()=>{
 let reads=0,commits=0;const s={browserBinding:{trackId:'track',revision:1},read:async p=>({value:p==='application.projectName'?'Project':p.endsWith('.name')?'Tool':true,observedRevision:1}),page:async()=>{},set:async()=>({success:true}),call:async()=>{commits++;return{executed:true};},listDevices:async()=>{if(++reads>1)throw new DomainError('EXTENSION_NOT_CONNECTED','Disconnected');return{count:1,devices:[eq]};}};
 const result=await definitions.find(d=>d.name==='bitwig_browser_load').handler(s,{index:0,resultName:'Tool',expectedDeviceName:'Tool',confirm:true});assert.equal(result.success,false);assert.equal(result.executed,true);assert.equal(commits,1);assert.equal(result.error.code,'EXTENSION_NOT_CONNECTED');
});
test('browser readback refuses project switch before accepting coincidental chain labels',async()=>{
 const s={read:async()=>({value:'Other Project'}),listDevices:async()=>({count:2,devices:[eq,tool]})};await assert.rejects(browserDeviceReadback(s,'track','Project',{count:1,devices:[eq]},'Tool'),e=>e.code==='STALE_TARGET');
});
