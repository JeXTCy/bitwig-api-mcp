// Actual HTTP/SDK/catalog/service/boundary, explicit API/model/authority mocks.
// No real Bitwig, Ollama, existing host, configuration or installation access.
import test from 'node:test';import assert from 'node:assert/strict';import express from 'express';
import {mkdtemp,realpath,open,readFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {resolve} from 'node:path';import {createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {createOpenCodeContextAdapter} from '../src/opencode-context-adapter.mjs';
import {mountMcpSessions} from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-sessions.mjs';
import {createMcp} from '../drafts/launcher-four-note-post-runtime-20261021/candidate-node.mjs';
import {fourNoteServiceFixture,fixtureBankResult,scope} from './post-four-note-service-fixture.mjs';
import {createSharedReadChannel} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/shared-read-channel.mjs';
import {createPublicReadSession} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/public-read-session.mjs';
import {normalizeTrackWindow} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/observations.mjs';
import {matchFourNoteReadReceipts} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/read-proofs.mjs';
import {checkNativeNoteCallResult} from '../drafts/launcher-four-note-post-runtime-20261021/native-call-contract.mjs';
import {runFourNoteWorkflow} from '../drafts/launcher-four-note-post-runtime-20261021/execution/workflow.mjs';
import {allowedPermissions} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/policy.mjs';
import {catalog} from './opencode-context-adapter-fixture.mjs';

test('normal191-tool HTTP session completes actual four-stage service workflow with opaque contexts and independent canonical readbacks',async()=>{
 const f=await fourNoteServiceFixture(),reader=createSharedReadChannel(),records=[],modelResults=[];
 const directory=await mkdtemp(resolve(await realpath(tmpdir()),'opencode-adapter-offline-')),file=resolve(directory,'adapter-journal.jsonl'),fd=await open(file,'wx');
 let chain='0'.repeat(64),index=0,activeRequest=null,canonicalResponse=null,lastAlias=null,http,sessionCreated=0;
 const adapter=createOpenCodeContextAdapter({catalog,scope,backendFactory:()=>createMcp(f.service),
  observeScope:async()=>({scopeVerified:true,executionUnknown:false,observedAt:Date.now(),scope:structuredClone(scope)}),
  admit:async r=>{assert.deepEqual(r,activeRequest);return true;},
  verifyResult:async(request,response)=>{
   assert.deepEqual(request,activeRequest);const value=response.structuredContent;
   if(request.name==='bitwig_get_notes')matchFourNoteReadReceipts({request,result:value,receipts:f.nativeLog().receipts.slice(-1),scope});
   else{
    assert.equal(f.boundary.status().phase,'READBACK');
    const op=request.name==='bitwig_set_notes'?'writeNotes':request.name==='bitwig_edit_notes'?'editNotes':'invoke',native=f.nativeLog().receipts.filter(r=>r.request.op===op).at(-1);assert.ok(native);assert.deepEqual(value.nativeCallEvidence,native.result.nativeCallEvidence);
    if(op!=='invoke')checkNativeNoteCallResult({command:native.request,result:native.result});
   }
   canonicalResponse=structuredClone(value);return true;
  },
  record:async record=>{const body={index:index++,previousSha256:chain,record},sum=createHash('sha256').update(JSON.stringify(body)).digest('hex');await fd.appendFile(JSON.stringify({...body,sha256:sum})+'\n');await fd.sync();chain=sum;return true;}
 });
 const app=express();app.use(express.json({limit:'2mb'}));const sessions=mountMcpSessions(app,()=>{sessionCreated++;return adapter.createMcp();});
 const model=new Client({name:'EXPLICIT_OFFLINE_MODEL_WITH_FULL_CATALOG',version:'1'});
 try{
  http=await new Promise((done,reject)=>{const s=app.listen(0,'127.0.0.1',()=>done(s));s.once('error',reject);});const port=http.address().port;assert.ok(port!==8875&&port!==8876);
  await model.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`),{reconnectionOptions:{initialReconnectionDelay:1000,maxReconnectionDelay:1000,reconnectionDelayGrowFactor:1,maxRetries:0}}));
  assert.deepEqual((await model.listTools()).tools,catalog);assert.equal(f.commands.length,0);
  // Establish the fixture's sampled root/name before independent reads, just
  // as the existing G0 occupancy fixture does. This is no native G0 evidence.
  for(const path of ['project.getRootTrackGroup.channelId','application.projectName'])assert.equal((await f.call({name:'bitwig_api_read',arguments:{path,mode:'normalized'}})).success,true);
  const readSequence=async requests=>{const s=await createPublicReadSession({scope,hostPid:88888,harnessManifestSha256:'a'.repeat(64),requests,expectedTools:catalog,fetchImpl:f.fetchImpl,readNativeLog:async()=>f.nativeLog(),record:async r=>records.push(r),readChannel:reader});try{const out=[];for(const _ of requests)out.push(await s.next());s.completed();return out;}finally{await s.closeLocal();}};
  const invokeModel=async({stage,request})=>{
   activeRequest=structuredClone(request);const proposal=structuredClone(request);if(stage!=='clip'){assert.match(lastAlias,/^[a-f0-9]{64}$/);proposal.arguments.context=lastAlias;}
   const response=await model.callTool(proposal),canonical=structuredClone(canonicalResponse);assert.equal(response.isError,false);lastAlias=stage==='clip'?response.structuredContent.clipContext:response.structuredContent.context;assert.match(lastAlias,/^[a-f0-9]{64}$/);assert.equal(JSON.parse(response.content[0].text)[stage==='clip'?'clipContext':'context'],lastAlias);modelResults.push(response);
   if(stage==='notes'){
    activeRequest={name:'bitwig_get_notes',arguments:{cursor:'selection',channel:0,context:canonical.context}};
    const exported=await model.callTool({...activeRequest,arguments:{...activeRequest.arguments,context:lastAlias}});assert.equal(exported.structuredContent.data.notes.length,4);assert.equal(exported.structuredContent.data.context,lastAlias);
   }
   return{result:canonical};
  };
  const result=await runFourNoteWorkflow({scope,bank:normalizeTrackWindow(fixtureBankResult(),scope),boundary:f.boundary,approval:{permissions:Object.fromEntries(allowedPermissions.map(k=>[k,true]))},readSequence,invokeModel,record:async r=>records.push(r),focusTrack:async()=>{throw Error('UNEXPECTED_FOCUS');},verifyContext:async()=>{}});
  assert.equal(result.notes.length,4);assert.equal(result.notes[0].velocity,0.5);assert.equal(result.notes[0].duration,0.125);assert.equal(records.filter(r=>r.type==='public_read_accepted').length,123);assert.equal(modelResults.length,4);assert.equal(adapter.status().forwarded,5);assert.equal(adapter.status().completed,5);assert.equal(adapter.status().held,false);assert.equal(adapter.status().context.tokens,1);assert.equal(sessionCreated,1);assert.equal(sessions.status.activeSessions,1);assert.equal(reader.status().leases,10);assert.equal(reader.status().optionalGetsDeclined,1);
  for(const[op,count]of[['invoke',1],['bindNoteCursor',1],['writeNotes',1],['editNotes',2],['set',0]])assert.equal(f.commands.filter(c=>c.op===op).length,count);
  const lines=(await readFile(file,'utf8')).trim().split('\n').map(JSON.parse);assert.equal(lines.length,15);let previous='0'.repeat(64);for(let i=0;i<lines.length;i++){const {sha256,...body}=lines[i];assert.equal(body.index,i);assert.equal(body.previousSha256,previous);assert.equal(createHash('sha256').update(JSON.stringify(body)).digest('hex'),sha256);previous=sha256;}assert.equal(previous,chain);
 }catch(error){console.log('OFFLINE_ADAPTER_DIAGNOSTIC',JSON.stringify({status:adapter.status(),mockCommands:f.commands.length,modelResults:modelResults.length}));throw error;}finally{await model.close();await adapter.close();await reader.closeLocal();await sessions.close();if(http){http.closeAllConnections();await new Promise(done=>http.close(done));}await fd.close();await f.close();}
});
