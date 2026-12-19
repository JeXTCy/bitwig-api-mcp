import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {ListToolsRequestSchema,CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {AjvJsonSchemaValidator} from '@modelcontextprotocol/sdk/validation/ajv';
import {createReviewedContextGateway} from '../drafts/four-note-context-relay-20261021/mcp-context-gateway.mjs';
import {createReviewedContextRelay} from '../drafts/four-note-context-relay-20261021/context-relay.mjs';
import {stageRequest} from '../drafts/launcher-four-note-review-20261021/review.mjs';
const context=JSON.stringify([['projectRoot','offline-sdk-test',2],'MCP TEST offline',[0,'']]);
const request=()=>stageRequest('notes',{context});
const receipt={content:[{type:'text',text:JSON.stringify({success:true,verified:true,executed:true,executionUnknown:false})}],isError:false};

async function fixture(t,{verify=async()=>true,response=receipt,throws=false,input=request()}={}) {
 const calls=[],upstream=new Server({name:'offline-upstream-no-bridge',version:'1'},{capabilities:{tools:{}}});
 upstream.setRequestHandler(ListToolsRequestSchema,async()=>({tools:[]}));
 upstream.setRequestHandler(CallToolRequestSchema,async rpc=>{calls.push(structuredClone(rpc.params));if(throws)throw Error('offline-upstream-fault');return structuredClone(response);});
 const upstreamClient=new Client({name:'offline-gateway-upstream-client',version:'1'});
 const [a,b]=InMemoryTransport.createLinkedPair();await upstream.connect(a);await upstreamClient.connect(b);
 const gateway=createReviewedContextGateway({request:input,verifyBeforeForward:verify,forward:args=>upstreamClient.callTool(args)});
 const sessions=new Set();
 const http=createServer(async(req,res)=>{
  if(req.url!=='/mcp'||req.method!=='POST'){res.writeHead(405);res.end();return;}
  const mcp=gateway.createMcp(),transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
  const close=()=>{sessions.delete(mcp);void mcp.close();void transport.close();};sessions.add(mcp);res.once('close',close);
  try{await mcp.connect(transport);await transport.handleRequest(req,res);}catch{if(!res.headersSent)res.writeHead(500);res.end();}
 });
 http.listen(0,'127.0.0.1');await once(http,'listening');
 assert.notEqual(http.address().port,8875);assert.notEqual(http.address().port,8876);
 const client=new Client({name:'offline-model-side-sdk',version:'1'});
 t.after(async()=>{await client.close();for(const m of sessions)await m.close();http.closeAllConnections();await new Promise(done=>http.close(done));await upstreamClient.close();await upstream.close();});
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+http.address().port+'/mcp')));
 return {client,gateway,calls};
}

test('original tuple schema fails installed draft-07 validator; replacement accepts actual proposal',async t=>{
 const r=createReviewedContextRelay(request()),validator=new AjvJsonSchemaValidator();
 assert.equal(validator.getValidator(r.modelTool().inputSchema)(r.modelRequest().arguments).valid,false);
 const f=await fixture(t),list=await f.client.listTools();assert.equal(list.tools.length,1);
 const tool=list.tools[0];assert.equal(tool.name,'bitwig_set_notes');assert.equal(JSON.stringify(tool).includes(context),false);
 assert.equal(JSON.stringify(tool).includes('prefixItems'),false);
 assert.equal(validator.getValidator(tool.inputSchema)(f.gateway.modelRequest().arguments).valid,true);
 assert.equal(f.calls.length,0);assert.equal(f.gateway.status().forwarded,0);
});
test('actual SDK HTTP initialization/discovery/call forwards exact bound arguments once',async t=>{
 let guards=0;const f=await fixture(t,{verify:async()=>{guards++;return true;}});
 await f.client.ping();await f.client.listTools();assert.equal(guards,0);
 const result=await f.client.callTool(f.gateway.modelRequest());assert.deepEqual(result,receipt);
 assert.equal(guards,1);assert.deepEqual(f.calls,[request()]);assert.equal(f.gateway.status().completed,1);
 await assert.rejects(f.client.callTool(f.gateway.modelRequest()));assert.equal(f.calls.length,1);
});
for(const [name,mutate] of [
 ['corrupt alias',r=>r.arguments.context+=':'],
 ['changed duration',r=>r.arguments.notes[0].duration=0.5],
 ['extra argument',r=>r.arguments.other=true],
 ['wrong tool',r=>r.name='bitwig_get_notes'],
 ['reordered notes with otherwise schema-valid entries',r=>r.arguments.notes.reverse()],
])test(name+' holds SDK gateway without upstream request',async t=>{
 let guards=0;const f=await fixture(t,{verify:async()=>{guards++;return true;}}),proposal=f.gateway.modelRequest();mutate(proposal);
 await assert.rejects(f.client.callTool(proposal));assert.equal(f.calls.length,0);assert.equal(guards,0);
 await assert.rejects(f.client.callTool(f.gateway.modelRequest()));assert.equal(f.calls.length,0);
 assert.equal(f.gateway.status().held,true);
});
test('failed fresh scope check consumes intent and prevents upstream/retry',async t=>{
 const f=await fixture(t,{verify:async()=>false});
 await assert.rejects(f.client.callTool(f.gateway.modelRequest()));assert.equal(f.calls.length,0);
 await assert.rejects(f.client.callTool(f.gateway.modelRequest()));assert.equal(f.calls.length,0);
 assert.equal(f.gateway.status().admission.consumed,true);
});
test('parallel duplicate holds before guard returns, zero dispatch',async t=>{
 let release,entered;const wait=new Promise(done=>{release=done;}),ready=new Promise(done=>{entered=done;});
 const f=await fixture(t,{verify:async()=>{entered();await wait;return true;}});
 const first=f.client.callTool(f.gateway.modelRequest()).then(()=>({ok:true}),()=>({ok:false}));await ready;
 await assert.rejects(f.client.callTool(f.gateway.modelRequest()));release();
 assert.equal((await first).ok,false);assert.equal(f.calls.length,0);assert.equal(f.gateway.status().held,true);
});
for(const [name,response] of [
 ['outer MCP error',{...receipt,isError:true}],
 ['unknown domain receipt',{content:[],structuredContent:{success:true,verified:true,executed:true,executionUnknown:true}}],
 ['outer failure with nested success',{content:[],structuredContent:{success:false,verified:false,executed:false,before:{success:true,verified:true,executed:true}}}],
])test(name+' is returned unchanged and held without repeat',async t=>{
 const f=await fixture(t,{response});assert.deepEqual(await f.client.callTool(f.gateway.modelRequest()),response);
 assert.equal(f.gateway.status().completed,0);assert.equal(f.gateway.status().held,true);
 await assert.rejects(f.client.callTool(f.gateway.modelRequest()));assert.equal(f.calls.length,1);
});
test('upstream throw holds, no automatic dispatch retry',async t=>{
 const f=await fixture(t,{throws:true});await assert.rejects(f.client.callTool(f.gateway.modelRequest()));
 assert.equal(f.gateway.status().completed,0);assert.equal(f.gateway.status().held,true);
 await assert.rejects(f.client.callTool(f.gateway.modelRequest()));assert.equal(f.calls.length,1);
});
for(const changes of [{velocity:0.5},{duration:0.125}])test('actual edit SDK path preserves '+Object.keys(changes)[0]+' CAS and only replaces alias',async t=>{
 const input={name:'bitwig_edit_notes',arguments:{cursor:'selection',context,confirm:true,dryRun:false,notes:[{channel:0,step:0,pitch:60,expectedCurrent:{velocity:0.5,duration:0.25,pressure:0},changes}]}};
 const f=await fixture(t,{input});
 const tool=(await f.client.listTools()).tools[0],v=new AjvJsonSchemaValidator().getValidator(tool.inputSchema);
 assert.equal(v(f.gateway.modelRequest().arguments).valid,true);
 assert.deepEqual(await f.client.callTool(f.gateway.modelRequest()),receipt);assert.deepEqual(f.calls,[input]);
});
test('scope guard throw holds without forwarding or exposing its message',async t=>{
 const f=await fixture(t,{verify:async()=>{throw Error('private diagnostic must not be forwarded');}});
 await assert.rejects(f.client.callTool(f.gateway.modelRequest()),e=>!e.message.includes('private diagnostic'));
 assert.equal(f.calls.length,0);assert.equal(f.gateway.status().held,true);
});
