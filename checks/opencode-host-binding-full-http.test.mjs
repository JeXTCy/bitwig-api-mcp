// Actual191-tool HTTP/service/boundary with explicit API/model/approval mocks.
import test from 'node:test';import assert from 'node:assert/strict';import express from 'express';
import {open,mkdtemp,realpath,readFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {resolve} from 'node:path';import {createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {mountMcpSessions} from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-sessions.mjs';
import {hostFixture,scope,catalog} from './opencode-host-binding-fixture.mjs';
import {environmentFixture} from './opencode-host-environment-fixture.mjs';
import {fixtureBankResult} from './post-four-note-service-fixture.mjs';
import {createSharedReadChannel} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/shared-read-channel.mjs';
import {createPublicReadSession} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/public-read-session.mjs';
import {normalizeTrackWindow} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/observations.mjs';
import {runFourNoteWorkflow} from '../drafts/launcher-four-note-post-runtime-20261021/execution/workflow.mjs';

test('normal191-tool HTTP host binds four exact stages to real guards and new receipt ranges, then independently reads all123 states',async()=>{
 const directory=await mkdtemp(resolve(await realpath(tmpdir()),'opencode-host-binding-offline-')),file=resolve(directory,'adapter.jsonl'),fd=await open(file,'wx');let previous='0'.repeat(64),index=0;
 const environment=await environmentFixture(),h=await hostFixture({authorization:environment.context,environment:environment.verify,record:async event=>{const body={index:index++,previousSha256:previous,event},sha256=createHash('sha256').update(JSON.stringify(body)).digest('hex');await fd.appendFile(JSON.stringify({...body,sha256})+'\n');await fd.sync();previous=sha256;return true;}}),reader=createSharedReadChannel(),records=[],modelResults=[],client=new Client({name:'EXPLICIT_OFFLINE_NORMAL191_MODEL',version:'1'});let http,lastAlias,lastNotes=[],sessions;
 try{
  const app=express();app.use(express.json({limit:'2mb'}));sessions=mountMcpSessions(app,()=>h.binding.createMcp());http=await new Promise((done,reject)=>{const s=app.listen(0,'127.0.0.1',()=>done(s));s.once('error',reject);});const port=http.address().port;assert.ok(port!==8875&&port!==8876);
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`),{reconnectionOptions:{initialReconnectionDelay:1000,maxReconnectionDelay:1000,reconnectionDelayGrowFactor:1,maxRetries:0}}));assert.deepEqual((await client.listTools()).tools,catalog);assert.equal(h.f.commands.length,0);
  for(const path of ['project.getRootTrackGroup.channelId','application.projectName'])await h.f.call({name:'bitwig_api_read',arguments:{path,mode:'normalized'}});
  const readSequence=async requests=>{const s=await createPublicReadSession({scope,hostPid:88888,harnessManifestSha256:'a'.repeat(64),requests,expectedTools:catalog,fetchImpl:h.f.fetchImpl,readNativeLog:async()=>h.f.nativeLog(),record:async r=>records.push(r),readChannel:reader});try{const values=[];for(const _ of requests)values.push(await s.next());s.completed();return values;}finally{await s.closeLocal();}};
  const invokeModel=async({stage,request})=>{
   await h.binding.armStage({stage,request,input:stage==='clip'?{}:{context:h.f.boundary.context(),before:lastNotes}});const proposal=structuredClone(request);if(stage!=='clip'){assert.match(lastAlias,/^[a-f0-9]{64}$/);proposal.arguments.context=lastAlias;}
   const response=await client.callTool(proposal);assert.equal(response.isError,false);const result=structuredClone(response.structuredContent),field=stage==='clip'?'clipContext':'context';lastAlias=result[field];assert.match(lastAlias,/^[a-f0-9]{64}$/);assert.notEqual(lastAlias,h.f.boundary.context());assert.equal(result.verified,true);modelResults.push(response);
   // Trusted orchestration already owns the independently receipt-matched
   // canonical binding. Only its local semantic review receives these bytes.
   result[field]=h.f.boundary.context();return{result};
  };
  const result=await runFourNoteWorkflow({scope,bank:normalizeTrackWindow(fixtureBankResult(),scope),boundary:h.f.boundary,approval:h.authorization.approval,readSequence,invokeModel,record:async r=>{records.push(r);if(/^stage_.*_readback_verified$/.test(r.type))lastNotes=structuredClone(r.notes);},focusTrack:async()=>{throw Error('UNEXPECTED_FOCUS');},verifyContext:async()=>{}});
  assert.equal(result.stageResults.length,4);assert.equal(result.notes.length,4);assert.equal(result.notes[0].velocity,0.5);assert.equal(result.notes[0].duration,0.125);assert.equal(records.filter(r=>r.type==='public_read_accepted').length,123);assert.equal(modelResults.length,4);assert.equal(h.binding.status().completedStages,4);assert.equal(h.binding.status().scopeChecks,12);assert.equal(h.binding.status().held,false);assert.equal(h.binding.status().adapter.context.tokens,1);assert.equal(h.binding.status().adapter.forwarded,4);assert.equal(sessions.status.activeSessions,1);assert.equal(reader.status().leases,10);assert.equal(reader.status().optionalGetsDeclined,1);assert.equal(h.f.boundary.status().phase,'DONE');assert.equal(environment.snapshots(),32);
  for(const[op,count]of[['invoke',1],['bindNoteCursor',1],['writeNotes',1],['editNotes',2],['targetTrack',0],['set',0]])assert.equal(h.f.commands.filter(c=>c.op===op).length,count);
  const lines=(await readFile(file,'utf8')).trim().split('\n').map(JSON.parse);assert.equal(lines.length,16);let prior='0'.repeat(64);for(let i=0;i<lines.length;i++){const {sha256,...body}=lines[i];assert.equal(body.index,i);assert.equal(body.previousSha256,prior);assert.equal(createHash('sha256').update(JSON.stringify(body)).digest('hex'),sha256);prior=sha256;}assert.equal(prior,previous);
 }catch(error){console.log('OFFLINE_HOST_DIAGNOSTIC',JSON.stringify({binding:h.binding.status(),boundary:h.f.boundary.status(),journalReceipts:h.log().receipts.length,journalBytes:Buffer.byteLength(JSON.stringify(h.log())),events:h.events.map(e=>e.type),mutations:h.f.commands.filter(c=>['invoke','bindNoteCursor','writeNotes','editNotes'].includes(c.op)).map(c=>c.op)}));throw error;}finally{await client.close();await reader.closeLocal();await h.close();await sessions?.close();if(http){http.closeAllConnections();await new Promise(done=>http.close(done));}await fd.close();}
});
