import test from 'node:test';import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {createOneShotUpstreamFetch,noReconnect} from '../drafts/launcher-four-note-session-runtime-20261021/execution/upstream-admission.mjs';
const request={name:'bitwig_set_notes',arguments:{context:'EXACT_OPAQUE_CONTEXT',notes:[{pitch:60}],confirm:true}},url='http://127.0.0.1:8875/mcp';
const rpc=()=>({jsonrpc:'2.0',id:1,method:'tools/call',params:structuredClone(request)});
const post=value=>({method:'POST',body:JSON.stringify(value)});
function fixture(fetchImpl=async()=>Response.json({jsonrpc:'2.0',id:1,result:{content:[]}})){
 const calls=[],gate=createOneShotUpstreamFetch({request,fetchImpl:async(...args)=>{calls.push(args);return fetchImpl(...args);}});return{calls,gate};
}
test('upstream metadata does not consume exact single write; duplicate never reaches fetch',async()=>{
 const f=fixture();await f.gate.fetch(url,post({method:'tools/list'}));assert.equal(f.gate.status().admission.consumed,false);
 await f.gate.fetch(url,post(rpc()));await assert.rejects(f.gate.fetch(url,post(rpc())));assert.equal(f.calls.length,2);assert.equal(f.gate.status().held,true);assert.equal(noReconnect.maxRetries,0);
});
for(const [label,target,init]of[
 ['foreign origin','http://127.0.0.1:8876/mcp',post(rpc())],['wrong path','http://127.0.0.1:8875/health',post(rpc())],
 ['query',url+'?other=1',post(rpc())],['fragment',url+'#other',post(rpc())],['DELETE',url,{method:'DELETE'}],
 ['malformed URL','invalid',post(rpc())],['malformed JSON',url,{method:'POST',body:'{'}],['null RPC',url,post(null)],
 ['unsupported method',url,post({method:'resources/list'})],['changed arguments',url,post({...rpc(),params:{...request,arguments:{...request.arguments,confirm:false}}})],
])test('upstream refuses '+label+' terminally before HTTP',async()=>{
 const f=fixture();await assert.rejects(f.gate.fetch(target,init));assert.equal(f.calls.length,0);assert.equal(f.gate.status().held,true);
 await assert.rejects(f.gate.fetch(url,post(rpc())));assert.equal(f.calls.length,0);
});
for(const status of [302,401,404,405,500])test('POST status '+status+' holds without repeat',async()=>{
 const f=fixture(async()=>new Response(null,{status}));await assert.rejects(f.gate.fetch(url,post(rpc())));assert.equal(f.calls.length,1);
 await assert.rejects(f.gate.fetch(url,post(rpc())));assert.equal(f.calls.length,1);
});
test('network throw consumes write and forbids any further HTTP',async()=>{
 const f=fixture(async()=>{throw Error('offline injected network error');});await assert.rejects(f.gate.fetch(url,post(rpc())));
 assert.equal(f.gate.status().admission.consumed,true);await assert.rejects(f.gate.fetch(url,{method:'GET'}));assert.equal(f.calls.length,1);
});
test('actual SDK uses guarded fetch and sends exactly one requested tool; no reconnect option defaults',async()=>{
 let toolCalls=0;const f=fixture(async(_url,init)=>{
  if(init.method==='GET')return new Response(null,{status:405});const r=JSON.parse(init.body);
  if(r.method==='notifications/initialized')return new Response(null,{status:202});
  let result;if(r.method==='initialize')result={protocolVersion:r.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'offline-sdk-guard',version:'1'}};
  else if(r.method==='tools/list')result={tools:[]};else{toolCalls++;assert.deepEqual(r.params,request);result={content:[],structuredContent:{success:true,verified:true,executed:true}};}
  return Response.json({jsonrpc:'2.0',id:r.id,result});
 });
 const client=new Client({name:'offline-upstream-safety',version:'1'});
 try{await client.connect(new StreamableHTTPClientTransport(new URL(url),{fetch:f.gate.fetch,reconnectionOptions:noReconnect}));await client.listTools();assert.equal((await client.callTool(request)).structuredContent.success,true);await assert.rejects(client.callTool(request));assert.equal(toolCalls,1);}
 finally{await client.close();}
});
