// Real SDK HTTP + real session manager/service; DAW and model are explicit mocks.
import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import express from 'express';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {mountMcpSessions} from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-sessions.mjs';
import {fourNoteServiceFixture,fixtureBankResult,scope} from './post-four-note-service-fixture.mjs';
import {createSharedReadChannel} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/shared-read-channel.mjs';
import {createPublicReadSession} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/public-read-session.mjs';
import {normalizeTrackWindow} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/observations.mjs';
import {runFourNoteWorkflow} from '../drafts/launcher-four-note-post-runtime-20261021/execution/workflow.mjs';
import {allowedPermissions} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/policy.mjs';
import {createStageGateway} from '../drafts/launcher-four-note-post-runtime-20261021/execution/stage-gateway.mjs';
import {createOneShotUpstreamFetch,noReconnect} from '../drafts/launcher-four-note-post-runtime-20261021/execution/upstream-admission.mjs';

test('complete four-stage service workflow uses six retained real HTTP sessions under unchanged limit eight',async()=>{
 const f=await fourNoteServiceFixture(),owner=createSharedReadChannel(),records=[],clients=[];
 const{createMcp}=await import('../drafts/launcher-four-note-post-runtime-20261021/candidate-node.mjs');
 const catalog=JSON.parse(await readFile(new URL('../drafts/bounded-observation-queue-review-20261020/native-harness/contracts.json',import.meta.url),'utf8'));
 let initialized=0,deleted=0,highWater=0,http;
 const app=express();app.use(express.json({limit:'2mb'}));
 app.get('/health',(_req,res)=>res.json({ok:true,bitwigConnected:true,buildMatches:true,pendingCommands:0,state:f.bridge.state,bridgeLifecycle:{connected:true,pending:0,generation:1,scopeGeneration:0},nativeSafety:f.service.nativeSafety.status}));
 const sessions=mountMcpSessions(app,()=>createMcp(f.service));
 try{
  http=await new Promise((done,reject)=>{const s=app.listen(0,'127.0.0.1',()=>done(s));s.once('error',reject);});const port=http.address().port;assert.ok(port!==8875&&port!==8876);
  const fetchFixture=async(input,init={})=>{
   const u=new URL(input instanceof Request?input.url:String(input));assert.equal(u.origin,'http://127.0.0.1:8875');assert.ok(['/health','/mcp'].includes(u.pathname));
   if(init.method==='DELETE')deleted++;if(init.body&&JSON.parse(init.body).method==='initialize')initialized++;
   const response=await fetch(`http://127.0.0.1:${port}${u.pathname}`,{...init,redirect:'error'});highWater=Math.max(highWater,sessions.status.activeSessions);return response;
  };
  const connect=async fetchImpl=>{const c=new Client({name:'EXPLICIT_OFFLINE_HTTP_MODEL_OR_G0',version:'1'});clients.push(c);await c.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'),{fetch:fetchImpl,reconnectionOptions:noReconnect}));return c;};
  // Explicit G0 session occupancy fixture, not a native or complete G0 claim.
  const g0=await connect(fetchFixture);
  for(const path of ['project.getRootTrackGroup.channelId','application.projectName'])assert.equal((await g0.callTool({name:'bitwig_api_read',arguments:{path,mode:'normalized'}})).structuredContent.success,true);
  await g0.close();
  const readSequence=async requests=>{
   const s=await createPublicReadSession({scope,hostPid:88888,harnessManifestSha256:'a'.repeat(64),requests,timeoutMs:2000,expectedTools:catalog,fetchImpl:fetchFixture,readNativeLog:async()=>f.nativeLog(),record:async r=>records.push(r),readChannel:owner});
   try{const values=[];for(const _ of requests)values.push(await s.next());s.completed();return values;}finally{await s.closeLocal();}
  };
  const invokeModel=async({stage,request})=>{
   const gate=createOneShotUpstreamFetch({request,fetchImpl:fetchFixture}),upstream=await connect(gate.fetch);
   assert.deepEqual((await upstream.listTools()).tools,catalog);
   const gateway=createStageGateway({stage,request,catalog,verifyBeforeForward:async()=>true,forward:args=>upstream.callTool(args)});
   const mcp=gateway.createMcp(),model=new Client({name:'EXPLICIT_OFFLINE_MODEL_PROPOSAL',version:'1'}),[a,b]=InMemoryTransport.createLinkedPair();await mcp.connect(a);await model.connect(b);
   try{const response=await model.callTool(gateway.modelRequest());assert.equal(gate.status().admission.admitted.length,1);assert.equal(gateway.status().completed,1);if(stage==='clip')await new Promise(done=>setTimeout(done,2500));return{result:response.structuredContent};}
   finally{await model.close();await mcp.close();await upstream.close();}
  };
  const result=await runFourNoteWorkflow({scope,bank:normalizeTrackWindow(fixtureBankResult(),scope),boundary:f.boundary,approval:{permissions:Object.fromEntries(allowedPermissions.map(k=>[k,true]))},readSequence,invokeModel,record:async r=>records.push(r),focusTrack:async()=>{throw Error('UNEXPECTED_FOCUS');},verifyContext:async()=>{}});
  assert.equal(result.stageResults.length,4);assert.equal(result.notes.length,4);assert.equal(result.notes[0].velocity,0.5);assert.equal(result.notes[0].duration,0.125);
  assert.equal(records.filter(r=>r.type==='public_read_accepted').length,123);
  assert.equal(initialized,6);assert.equal(highWater,6);assert.equal(sessions.status.activeSessions,6);assert.equal(deleted,0);assert.equal(owner.status().leases,10);assert.equal(owner.status().held,false);assert.equal(owner.status().optionalGetsDeclined,1);assert.equal(owner.status().failure,null);
  for(const[op,count]of[['invoke',1],['bindNoteCursor',1],['writeNotes',1],['editNotes',2],['set',0]])assert.equal(f.commands.filter(c=>c.op===op).length,count);
 }finally{await owner.closeLocal();for(const c of clients)await c.close();await sessions.close();if(http){http.closeAllConnections();await new Promise(done=>http.close(done));}await f.close();}
});
