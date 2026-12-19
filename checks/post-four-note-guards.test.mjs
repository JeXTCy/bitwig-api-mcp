import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {ListToolsRequestSchema,CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {mountMcpSessions} from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-sessions.mjs';
import {createSharedReadChannel} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/shared-read-channel.mjs';
const request={name:'bitwig_api_read',arguments:{path:'application.projectName',mode:'normalized'}};
const tool={name:request.name,inputSchema:{type:'object',properties:{path:{type:'string'},mode:{type:'string'}},required:['path','mode']},annotations:{readOnlyHint:true}};
const noReconnect={initialReconnectionDelay:1000,maxReconnectionDelay:1000,reconnectionDelayGrowFactor:1,maxRetries:0};
async function fixture(){
 let calls=0;const app=express();app.use(express.json());
 const sessions=mountMcpSessions(app,()=>{
  const mcp=new Server({name:'EXPLICIT_OFFLINE_SESSION_FIXTURE',version:'1'},{capabilities:{tools:{}}});
  mcp.setRequestHandler(ListToolsRequestSchema,async()=>({tools:[tool]}));
  mcp.setRequestHandler(CallToolRequestSchema,async r=>{assert.deepEqual(r, {...r,params:request});calls++;return{content:[{type:'text',text:'EXPLICIT_OFFLINE_API_MOCK'}],structuredContent:{success:true,value:'OFFLINE_FIXTURE'}};});
  return mcp;
 });
 const http=await new Promise((done,reject)=>{const s=app.listen(0,'127.0.0.1',()=>done(s));s.once('error',reject);});
 const port=http.address().port;assert.ok(port!==8875&&port!==8876);
 const counts={initialize:0,tools:0,delete:0,requests:0};
 const fetchImpl=async(input,init={})=>{
  const u=new URL(input instanceof Request?input.url:String(input));assert.equal(u.href,'http://127.0.0.1:8875/mcp');
  counts.requests++;if(init.method==='DELETE')counts.delete++;
  if(init.body){const r=JSON.parse(init.body);if(r.method==='initialize')counts.initialize++;if(r.method==='tools/call')counts.tools++;}
  // Strictly isolated test fixture port, never the actual8875/8876 services.
  return fetch(`http://127.0.0.1:${port}/mcp`,{...init,redirect:'error'});
 };
 const clients=[];
 const connect=async()=>{const client=new Client({name:'offline-session-lifetime',version:'1'});clients.push(client);await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'),{fetch:fetchImpl,reconnectionOptions:noReconnect}));return client;};
 return {sessions,fetchImpl,counts,connect,calls:()=>calls,async close(){for(const c of clients)await c.close();await sessions.close();http.closeAllConnections();await new Promise(done=>http.close(done));}};
}
test('actual unchanged session manager reproduces ninth initialization failure after eight local closes',async()=>{
 const f=await fixture();try{
  for(let i=0;i<8;i++){const c=await f.connect();await c.listTools();await c.close();}
  assert.equal(f.sessions.status.activeSessions,8);
  await assert.rejects(f.connect(),e=>e.code===503&&/MCP_SESSION_LIMIT/.test(e.message));
  assert.equal(f.counts.initialize,9);assert.equal(f.counts.delete,0);assert.equal(f.calls(),0);
 }finally{await f.close();}
});
test('ten read sequences reuse one session beside five retained model or G0 sessions without DELETE',async()=>{
 const f=await fixture(),owner=createSharedReadChannel();try{
  for(let i=0;i<5;i++){const c=await f.connect();await c.close();}
  for(let i=0;i<10;i++){
   const lease=owner.acquire({fetchImpl:f.fetchImpl,onError:()=>{}});
   await lease.client.connect();assert.equal((await lease.client.listTools()).tools.length,1);
   const r=await lease.client.callTool(request);assert.equal(r.structuredContent.value,'OFFLINE_FIXTURE');lease.release({completed:true});
   assert.equal(f.sessions.status.activeSessions,6);
  }
  assert.equal(f.counts.initialize,6);assert.equal(f.counts.tools,10);assert.equal(f.counts.delete,0);
  assert.equal(owner.status().held,false);assert.equal(owner.status().leases,10);
  assert.throws(()=>owner.acquire({fetchImpl:f.fetchImpl,onError:()=>{}}),/SHARED_READ_LEASE_LIMIT/);
 }finally{await owner.closeLocal();await f.close();}
});
test('incomplete release and attempted writes hold without additional HTTP or native work',async()=>{
 const f=await fixture(),owner=createSharedReadChannel();try{
  const lease=owner.acquire({fetchImpl:f.fetchImpl,onError:()=>{}});await lease.client.connect();
  const before=f.counts.requests;
  await assert.rejects(lease.client.callTool({name:'bitwig_set_notes',arguments:{}}),/SHARED_CHANNEL_READ_TOOLS_ONLY/);
  assert.equal(f.counts.requests,before);assert.equal(f.calls(),0);lease.release({completed:false});
  assert.throws(()=>owner.acquire({fetchImpl:f.fetchImpl,onError:()=>{}}),/SHARED_READ_CHANNEL_HELD_OR_CLOSED/);
 }finally{await owner.closeLocal();await f.close();}
});
test('overlapping lease holds before any connection, failed channel cannot reopen',async()=>{
 const owner=createSharedReadChannel();let fetches=0;const fetchImpl=async()=>{fetches++;throw Error('NO_NETWORK_EXPECTED');};
 const lease=owner.acquire({fetchImpl,onError:()=>{}});
 assert.throws(()=>owner.acquire({fetchImpl,onError:()=>{}}),/SHARED_READ_LEASE_ALREADY_ACTIVE/);
 await assert.rejects(lease.client.connect(),/SHARED_READ_CHANNEL_HELD_OR_CLOSED/);lease.release({completed:false});
 await owner.closeLocal();assert.equal(fetches,0);
});
test('concurrent RPC holds a pending read and cannot turn its later response into accepted evidence',async()=>{
 const f=await fixture(),owner=createSharedReadChannel();let unblock,entered;
 const barrier=new Promise(done=>{unblock=done;}),seen=new Promise(done=>{entered=done;});
 const fetchImpl=async(input,init)=>{if(init?.body&&JSON.parse(init.body).method==='tools/call'){entered();await barrier;}return f.fetchImpl(input,init);};
 try{
  const lease=owner.acquire({fetchImpl,onError:()=>{}});await lease.client.connect();await lease.client.listTools();
  const pending=lease.client.callTool(request);await seen;
  await assert.rejects(lease.client.listTools(),/SHARED_READ_CONCURRENT_RPC/);assert.equal(owner.status().busy,true);
  unblock();await assert.rejects(pending,/SHARED_READ_CHANNEL_HELD_OR_CLOSED/);
  assert.equal(f.calls(),1);assert.equal(f.counts.tools,1);lease.release({completed:false});
  assert.throws(()=>owner.acquire({fetchImpl,onError:()=>{}}),/SHARED_READ_CHANNEL_HELD_OR_CLOSED/);
 }finally{unblock?.();await owner.closeLocal();await f.close();}
});
test('failed initialization is terminal and never automatically retries or reconnects',async()=>{
 const owner=createSharedReadChannel();let attempts=0;
 const lease=owner.acquire({fetchImpl:async()=>{attempts++;throw Error('EXPLICIT_OFFLINE_TRANSPORT_FAILURE');},onError:()=>{}});
 await assert.rejects(lease.client.connect(),/EXPLICIT_OFFLINE_TRANSPORT_FAILURE/);
 await assert.rejects(lease.client.connect(),/SHARED_READ_CHANNEL_HELD_OR_CLOSED/);
 assert.equal(attempts,1);assert.equal(owner.status().held,true);lease.release({completed:false});await owner.closeLocal();
});
