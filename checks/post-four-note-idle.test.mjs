// Real SDK and HTTP session manager on a random isolated port. No DAW/model.
import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import express from 'express';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {ListToolsRequestSchema,CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {mountMcpSessions} from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-sessions.mjs';
import {createSharedReadChannel as original} from '../drafts/launcher-four-note-session-runtime-20261021/runtime/shared-read-channel.mjs';
import {createSharedReadChannel as corrected} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/shared-read-channel.mjs';
const request={name:'bitwig_api_read',arguments:{path:'application.projectName',mode:'normalized'}};
async function fixture({failRead=false,readDelay=0,postTimeoutMs=5000}={}){
 const counts={initialize:0,get:0,post:0,delete:0,read:0,streamAborts:0,rpcs:[],received:[],responded:[]};
 const app=express();app.use(express.json());app.use((req,res,next)=>{const method=req.body?.method??req.method;counts.received.push(method);res.on('finish',()=>counts.responded.push({method,status:res.statusCode}));next();});
 const sessions=mountMcpSessions(app,()=>{
  const mcp=new Server({name:'EXPLICIT_OFFLINE_IDLE_FIXTURE',version:'1'},{capabilities:{tools:{}}});
  mcp.setRequestHandler(ListToolsRequestSchema,async()=>({tools:[{name:request.name,inputSchema:{type:'object'},annotations:{readOnlyHint:true}}]}));
  mcp.setRequestHandler(CallToolRequestSchema,async()=>{counts.read++;if(readDelay)await delay(readDelay);return{content:[{type:'text',text:'OFFLINE_API_MOCK'}],structuredContent:{success:true,value:'OFFLINE'}};});return mcp;
 });
 const http=await new Promise((done,reject)=>{const s=app.listen(0,'127.0.0.1',()=>done(s));s.once('error',reject);});
 const port=http.address().port;assert.ok(port!==8875&&port!==8876);
 const fetchImpl=async(input,init={})=>{
  assert.equal(String(input),'http://127.0.0.1:8875/mcp');const method=init.method??'GET';
  if(method==='GET'){counts.get++;const signal=AbortSignal.any([init.signal,AbortSignal.timeout(500)].filter(Boolean));signal.addEventListener('abort',()=>counts.streamAborts++,{once:true});return fetch(`http://127.0.0.1:${port}/mcp`,{...init,signal,redirect:'error'});}
  if(method==='DELETE')counts.delete++;
  if(method==='POST'){counts.post++;const r=JSON.parse(init.body);counts.rpcs.push({method:r.method,aborted:init.signal?.aborted});if(r.method==='initialize')counts.initialize++;if(failRead&&r.method==='tools/call')throw Error('EXPLICIT_OFFLINE_POST_FAILURE');}
  return fetch(`http://127.0.0.1:${port}/mcp`,{...init,signal:AbortSignal.any([init.signal,AbortSignal.timeout(postTimeoutMs)].filter(Boolean)),redirect:'error'});
 };
 return{counts,sessions,fetchImpl,async close(){await sessions.close();http.closeAllConnections();await new Promise(done=>http.close(done));}};
}
test('frozen native channel reproduces terminal hold when optional GET deadline expires between leases',async()=>{
 const f=await fixture(),owner=original();try{
  const lease=owner.acquire({fetchImpl:f.fetchImpl,onError:()=>{}});await lease.client.connect();await lease.client.listTools();await lease.client.callTool(request);lease.release({completed:true});
  assert.equal(owner.status().held,false);await delay(750);
  assert.equal(f.counts.get,1);assert.equal(f.counts.streamAborts,1);assert.equal(owner.status().held,true);
  const before=f.counts.post;assert.throws(()=>owner.acquire({fetchImpl:f.fetchImpl,onError:()=>{}}),/SHARED_READ_CHANNEL_HELD_OR_CLOSED/);assert.equal(f.counts.post,before);assert.equal(f.counts.initialize,1);assert.equal(f.counts.read,1);
 }catch(e){console.log('OFFLINE_DIAGNOSTIC',JSON.stringify(f.counts),JSON.stringify(owner.status()));throw e;}finally{await owner.closeLocal();await f.close();}
});
test('corrected channel spans a model-like idle gap and ten leases with one session, no GET or DELETE',async()=>{
 const f=await fixture(),owner=corrected();try{
  for(let i=0;i<10;i++){
   const lease=owner.acquire({fetchImpl:f.fetchImpl,onError:()=>{}});await lease.client.connect();await lease.client.listTools();assert.equal((await lease.client.callTool(request)).structuredContent.value,'OFFLINE');lease.release({completed:true});
   if(i===0)await delay(750);
   assert.equal(owner.status().held,false);
  }
  assert.equal(f.counts.get,0);assert.equal(f.counts.streamAborts,0);assert.equal(f.counts.initialize,1);assert.equal(f.counts.read,10);assert.equal(f.sessions.status.activeSessions,1);assert.equal(f.counts.delete,0);assert.equal(owner.status().leases,10);
 }catch(e){console.log('OFFLINE_DIAGNOSTIC',JSON.stringify(f.counts),JSON.stringify(owner.status()));throw e;}finally{await owner.closeLocal();await f.close();}
});
test('real POST failure remains terminal with no reconnection or replay',async()=>{
 const f=await fixture({failRead:true}),owner=corrected();try{
  const lease=owner.acquire({fetchImpl:f.fetchImpl,onError:()=>{}});await lease.client.connect();await lease.client.listTools();await assert.rejects(lease.client.callTool(request),/EXPLICIT_OFFLINE_POST_FAILURE/);
  assert.equal(owner.status().held,true);const before=f.counts.post;await assert.rejects(lease.client.callTool(request),/SHARED_READ_CHANNEL_HELD_OR_CLOSED/);assert.equal(f.counts.post,before);assert.equal(f.counts.initialize,1);assert.equal(f.counts.read,0);lease.release({completed:false});
 }finally{await owner.closeLocal();await f.close();}
});
test('POST response deadline still holds exactly one pending read without retry',async()=>{
 const f=await fixture({readDelay:750,postTimeoutMs:500}),owner=corrected();try{
  const lease=owner.acquire({fetchImpl:f.fetchImpl,onError:()=>{}});await lease.client.connect();await lease.client.listTools();await assert.rejects(lease.client.callTool(request));assert.equal(owner.status().held,true);
  const before=f.counts.post;assert.throws(()=>owner.acquire({fetchImpl:f.fetchImpl,onError:()=>{}}),/SHARED_READ_CHANNEL_HELD_OR_CLOSED/);assert.equal(f.counts.post,before);assert.equal(f.counts.initialize,1);assert.equal(f.counts.read,1);lease.release({completed:false});
 }finally{await owner.closeLocal();await f.close();}
});
