import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {EventEmitter} from 'node:events';
import {createServer} from 'node:net';
import {request} from 'node:http';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),load=async path=>JSON.parse(await readFile(path,'utf8'));
const selection=await load(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_SELECTION.json'));
const staged=await load(join(root,'docs/BROWSER_BUDGET_STAGED_RELEASE.json'));
const preview=await import(pathToFileURL(join(selection.directory,'src/server.mjs')));
const base=await import(pathToFileURL(staged.serverEntrypoint));
const {Bridge}=await import(pathToFileURL(join(selection.directory,'src/bridge.mjs')));
const {ownedSession}=await import(pathToFileURL(join(staged.releaseDirectory,'scripts/owned-session.mjs')));
const id='00000000-0000-4000-8000-000000000001',trackId='00000000-0000-4000-8000-000000000002';
const marker='hidden-fixture-marker';
const port=()=>new Promise((done,fail)=>{const s=createServer();s.once('error',fail);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(e=>e?fail(e):done(p));});});
const rebind=p=>new Promise((done,fail)=>{const s=createServer();s.once('error',fail);s.listen(p,'127.0.0.1',()=>s.close(e=>e?fail(e):done()));});
function fixture(connected=true){
 const b=Object.assign(new EventEmitter(),{connected,compatible:connected,pending:new Map(),lastEvent:Date.now(),state:{buildId:selection.previewBuildId,extensionInstanceId:id,extensionVersion:'0.1.0',bitwigVersion:'6.1',apiVersion:25,trackCount:2,selectedTrackId:trackId,pendingCommands:2,playing:false,secret:marker}});
 b.calls=[];b.failInventory=false;b.closed=false;b.close=()=>{b.closed=true;};
 b.call=async command=>{b.calls.push(command);if(b.failInventory)throw Error(marker);
  if(command.op==='read'){
   const values={'application.projectName':'Fixture','project.getRootTrackGroup.channelId':id,'project.getRootTrackGroup.exists':true,'tracks.itemCount':2,'tracks.scrollPosition':0};
   assert.ok(Object.hasOwn(values,command.path),'Nicht vorgesehenen nativen Pfad abweisen');return {success:true,verified:true,value:values[command.path],observedRevision:1};
  }
  if(command.op==='tracks')return {success:true,verified:true,data:[{id:trackId,name:'Fixture',index:0},{id,name:'Master',index:1,isMaster:true}]};
  if(command.op==='master')return {success:true,verified:true,data:{id,name:'Master',index:1,isMaster:true}};
  throw Error('UNEXPECTED_FIXTURE_OPERATION');
 };return b;
}
async function start(b,options={}){const p=await port();assert.ok(![8875,8876].includes(p));const runtime=await preview.startServer({port:p,bridge:b,token:options.token});return{runtime,p,url:`http://127.0.0.1:${p}`};}
async function get(f,headers={}){return new Promise((done,fail)=>{const req=request(f.url+'/debug/state',{headers},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('error',fail);res.on('end',()=>{try{const r=new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers});done({r,data:JSON.parse(Buffer.concat(chunks).toString('utf8'))});}catch(e){fail(e);}});});req.once('error',fail);req.setTimeout(5000,()=>req.destroy(Error('FIXTURE_HTTP_TIMEOUT')));req.end();});}

test('actual HTTP debug uses real projector/feed status, separated queues and metadata with no extra DAW requests',async()=>{
 const b=fixture(),f=await start(b);let releaseQueue;
 try{
  assert.equal(await f.runtime.semanticFeed.refresh(),true);
  b.emit('event',{event:'transport.value_changed',data:{scopeVerified:true,atomic:false,schemaVersion:1,source:'public_api_observer_and_current_getters',projectRootId:id,projectName:'Fixture',readAt:Date.now(),target:'transport.isPlaying',value:false,observedRevision:1,context:'[]',secret:marker}});
  const held=f.runtime.service.serial.run(()=>new Promise(r=>{releaseQueue=r;}));await new Promise(r=>setImmediate(r));b.pending.set('fixture-pending',{});
  const before=b.calls.length,{r,data}=await get(f);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(b.calls.length,before);assert.equal(data.dawCallsIssued,0);
  assert.equal(data.stateCache.cachedValues,1);assert.equal(data.stateCache.inventoryPasses,1);assert.equal(data.stateCache.completeTrackInventoryKnown,true);assert.equal(data.stateCache.freshnessVerified,false);assert.equal(data.stateCache.lastSuccessfulInventoryAt,null);
  assert.deepEqual(data.queues,{serialExecutor:1,bridgeAwaitingResponses:1,nativeController:2,aggregateCount:null,countsMayOverlap:true});assert.equal(data.selectedDevice,null);assert.equal(data.numberOfTracks,2);assert.match(data.trackCountScope,/Master/);assert.equal(data.selectedTrack,trackId);assert.equal(data.lastBitwigEvent.name,'transport.value_changed');assert.ok(!JSON.stringify(data).includes(marker));
  releaseQueue();await held;await new Promise(r=>setImmediate(r));releaseQueue=null;b.pending.clear();
  b.failInventory=true;assert.equal(await f.runtime.semanticFeed.refresh(),false);const failure=await get(f);assert.equal(failure.data.stateCache.inventoryFailures,1);assert.equal(failure.data.stateCache.lastInventoryError,'EVENT_INVENTORY_READ_FAILED');assert.ok(!JSON.stringify(failure.data).includes(marker));
  b.emit('event',{event:'device.selection_changed',data:marker});assert.equal((await get(f)).data.lastBitwigEvent.name,'device.selection_changed');
  b.connected=false;b.compatible=false;b.emit('event',{event:'state'});let s=(await get(f)).data;assert.equal(s.lastBitwigEvent,null);assert.equal(s.selectedTrack,null);assert.equal(s.numberOfTracks,null);assert.equal(s.stateCache.scopeAvailable,false);
  b.connected=true;b.compatible=true;b.state.extensionInstanceId='00000000-0000-4000-8000-000000000003';s=(await get(f)).data;assert.equal(s.lastBitwigEvent,null);assert.equal(s.stateCache.freshnessVerified,false);
  assert.equal(b.calls.filter(c=>!['read','tracks','master'].includes(c.op)).length,0);
 }finally{releaseQueue?.();await f.runtime.close();}
 assert.equal(b.closed,true);assert.equal(b.listenerCount('event'),1,'Nur bestehender Raw-SSE-Listener bleibt an der Test-Brücke; Feed und Debug entfernt');await rebind(f.p);
});

test('HTTP host/origin/token guards reject debug before native requests and never echo fixture credentials',async()=>{
 const b=fixture(false),f=await start(b,{token:marker});
 try{
  for(const [headers,status,code]of [[{},401,'AUTH_REQUIRED'],[{Host:'outside.invalid',Authorization:'Bearer '+marker},403,'HOST_NOT_ALLOWED'],[{Origin:'https://outside.invalid',Authorization:'Bearer '+marker},403,'ORIGIN_NOT_ALLOWED']]){
   const {r,data}=await get(f,headers);assert.equal(r.status,status);assert.equal(data.error.data.error.code,code);assert.ok(!JSON.stringify(data).includes(marker));
  }
  const {r,data}=await get(f,{Authorization:'Bearer '+marker});assert.equal(r.status,200);assert.equal(data.connected,false);assert.equal(data.selectedTrack,null);assert.equal(data.stateCache.scopeAvailable,false);assert.equal(b.calls.length,0);
 }finally{await f.runtime.close();}await rebind(f.p);
});

test('real Streamable HTTP discovery keeps all 72 tool schemas and both resources identical to candidate',async()=>{
 async function discover(module,bridge){const p=await port();assert.ok(![8875,8876].includes(p));const runtime=await module.startServer({port:p,bridge,token:undefined}),client=new Client({name:'debug-preview-owned-fixture',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${p}/mcp`)),owned=ownedSession(client,transport);let result;
  try{await client.connect(transport);result={tools:(await client.listTools()).tools,resources:(await client.listResources()).resources,capabilities:JSON.parse((await client.readResource({uri:'bitwig://capabilities'})).contents[0].text)};}
  finally{try{const lifecycle=await owned.close();assert.equal(lifecycle.ownSessionTerminated,true);assert.equal(lifecycle.unresolvedRequests,0);}finally{await runtime.close();}}
  await rebind(p);assert.equal(bridge.calls.length,0);return result;
 }
 const old=await discover(base,fixture(false)),current=await discover(preview,fixture(false));assert.equal(current.tools.length,72);assert.equal(current.resources.length,2);assert.deepEqual(current,old);
});

test('source preview refuses a real native Bridge before opening HTTP or calling connect',async()=>{
 const bridge=new Bridge();let connects=0;bridge.connect=()=>{connects++;};
 await assert.rejects(preview.startServer({port:await port(),bridge,token:undefined}),/SOURCE_PREVIEW_REQUIRES_INJECTED_BRIDGE/);assert.equal(connects,0);bridge.close();
});
