import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {createStageGateway} from '../drafts/launcher-four-note-context-runtime-20261021/execution/stage-gateway.mjs';
import {stageRequest} from '../drafts/launcher-four-note-review-20261021/review.mjs';
const catalog=JSON.parse(await readFile(new URL('../drafts/bounded-observation-queue-review-20261020/native-harness/contracts.json',import.meta.url),'utf8'));
async function fixture(t,{verify=async()=>true,response={content:[],structuredContent:{success:true,verified:true,executed:true,executionUnknown:false}}}={}){
 const calls=[],request=stageRequest('clip'),gateway=createStageGateway({stage:'clip',request,catalog,verifyBeforeForward:verify,forward:async r=>{calls.push(r);return response;}});
 const mcp=gateway.createMcp(),client=new Client({name:'offline-new-clip-stage',version:'1'}),[a,b]=InMemoryTransport.createLinkedPair();await mcp.connect(a);await client.connect(b);
 t.after(async()=>{await client.close();await mcp.close();});return{gateway,client,calls,request};
}
test('new clip SDK gateway exposes one original tool and exact single forward',async t=>{
 const f=await fixture(t),list=await f.client.listTools();assert.deepEqual(list.tools,[catalog.find(t=>t.name===f.request.name)]);assert.equal(f.calls.length,0);
 assert.equal((await f.client.callTool(f.gateway.modelRequest())).structuredContent.success,true);assert.deepEqual(f.calls,[f.request]);assert.equal(f.gateway.status().completed,1);
 await assert.rejects(f.client.callTool(f.gateway.modelRequest()));assert.equal(f.calls.length,1);assert.equal(f.gateway.status().held,true);
});
for(const [label,change]of[['track',r=>r.arguments.track.id+='other'],['scene',r=>r.arguments.sceneIndex++],['length',r=>r.arguments.lengthBeats=8],['confirm',r=>r.arguments.confirm=false],['dryRun',r=>r.arguments.dryRun=true]])test('new clip SDK gate rejects changed '+label+' before forwarding',async t=>{
 const f=await fixture(t),r=f.gateway.modelRequest();change(r);await assert.rejects(f.client.callTool(r));assert.equal(f.calls.length,0);
 await assert.rejects(f.client.callTool(f.gateway.modelRequest()));assert.equal(f.calls.length,0);
});
test('new clip fresh guard failure holds before upstream',async t=>{
 const f=await fixture(t,{verify:async()=>false});await assert.rejects(f.client.callTool(f.gateway.modelRequest()));assert.equal(f.calls.length,0);assert.equal(f.gateway.status().held,true);
});
test('new clip uncertain result cannot be promoted through a nested success',async t=>{
 const f=await fixture(t,{response:{content:[],structuredContent:{success:false,verified:false,executed:false,before:{success:true,verified:true,executed:true}}}});
 assert.equal((await f.client.callTool(f.gateway.modelRequest())).structuredContent.success,false);assert.equal(f.gateway.status().held,true);assert.equal(f.gateway.status().completed,0);
});
test('new clip concurrent repetition holds while original guard pending',async t=>{
 let enter,release;const pending=new Promise(done=>{release=done;}),entered=new Promise(done=>{enter=done;});
 const f=await fixture(t,{verify:async()=>{enter();await pending;return true;}}),first=f.client.callTool(f.gateway.modelRequest()).then(()=>false,()=>true);
 await entered;await assert.rejects(f.client.callTool(f.gateway.modelRequest()));release();assert.equal(await first,true);assert.equal(f.calls.length,0);
});
