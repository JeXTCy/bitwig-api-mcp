import {createSharedReadChannel} from '../drafts/launcher-four-note-session-runtime-20261021/runtime/shared-read-channel.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
import {fourNoteServiceFixture,fixtureBankResult,scope} from './session-four-note-service-fixture.mjs';
import {normalizeTrackWindow} from '../drafts/launcher-four-note-session-runtime-20261021/runtime/observations.mjs';
import {createPublicReadSession} from '../drafts/launcher-four-note-session-runtime-20261021/runtime/public-read-session.mjs';
import {runFourNoteWorkflow} from '../drafts/launcher-four-note-session-runtime-20261021/execution/workflow.mjs';
import {allowedPermissions} from '../drafts/launcher-four-note-session-runtime-20261021/runtime/policy.mjs';
import {createStageGateway} from '../drafts/launcher-four-note-session-runtime-20261021/execution/stage-gateway.mjs';

async function exercise({fault,corruptStage,guardStage}={}){
 const f=await fourNoteServiceFixture({fault}),records=[],gateways=[],readChannel=createSharedReadChannel();
 const catalog=JSON.parse(await readFile(new URL('../drafts/bounded-observation-queue-review-20261020/native-harness/contracts.json',import.meta.url),'utf8'));
 await f.boundary.bridge.call({op:'read',path:'project.getRootTrackGroup.channelId',mode:'normalized'});
 await f.boundary.bridge.call({op:'read',path:'application.projectName',mode:'normalized'});
 const bank=normalizeTrackWindow(fixtureBankResult(),scope),approval={permissions:Object.fromEntries(allowedPermissions.map(k=>[k,true]))};
 const readSequence=async requests=>{
  const s=await createPublicReadSession({scope,hostPid:88888,harnessManifestSha256:'a'.repeat(64),requests,expectedTools:catalog,fetchImpl:f.fetchImpl,readNativeLog:async()=>f.nativeLog(),record:async r=>records.push(r),readChannel});
  try{const out=[];for(const _ of requests)out.push(await s.next());s.completed();return out;}finally{await s.closeLocal();}
 };
 const invokeModel=async({stage,request})=>{
  // Explicit offline model proposal: this is no real inference/model proof.

  const gateway=createStageGateway({stage,request,catalog,verifyBeforeForward:async()=>stage!==guardStage,
   forward:async args=>{const r=await f.call(args);return {content:[],structuredContent:r,isError:r.success===false};}});
  gateways.push(gateway);
  const mcp=gateway.createMcp(),client=new Client({name:'offline-workflow-proposal',version:'1'}),[a,b]=InMemoryTransport.createLinkedPair();
  await mcp.connect(a);await client.connect(b);
  try{
   const tools=(await client.listTools()).tools;assert.equal(tools.length,1);
   if(stage!=='clip')assert.equal(JSON.stringify(tools).includes(request.arguments.context),false);
   const proposal=gateway.modelRequest();if(stage===corruptStage)proposal.arguments.context+=':';
   const result=await client.callTool(proposal);
   return {result:result.structuredContent};
  }finally{await client.close();await mcp.close();}
 };
 let result,error;
 try{result=await runFourNoteWorkflow({scope,bank,boundary:f.boundary,approval,readSequence,invokeModel,record:async r=>records.push(r),focusTrack:async()=>{throw Error('UNEXPECTED_FOCUS');},verifyContext:async()=>{}});}
 catch(e){error=e;f.boundary.hold();}
 finally{await readChannel.closeLocal();await f.close();}
 return {f,records,gateways,result,error};
}

test('new runtime completes all four actual service stages through stage SDK gateways; API and model explicitly mocked',async()=>{
 const r=await withOfflineHostImportGuards(async()=>{
  const x=await exercise();if(x.error)throw x.error;
  assert.equal(x.result.stageResults.length,4);assert.equal(x.result.notes.length,4);
  assert.equal(x.result.notes[0].velocity,0.5);assert.equal(x.result.notes[0].duration,0.125);
  assert.equal(x.f.boundary.status().phase,'DONE');assert.equal(x.gateways.length,4);
  assert.ok(x.gateways.every(g=>g.status().forwarded===1&&g.status().completed===1&&!g.status().held));
  for(const [op,n] of [['invoke',1],['bindNoteCursor',1],['writeNotes',1],['editNotes',2],['set',0]])assert.equal(x.f.commands.filter(c=>c.op===op).length,n);
  assert.equal(x.records.filter(r=>r.type==='public_read_accepted').length,123);
 });assert.deepEqual(r.attempts,[]);
});
for(const [stage,writes,edits]of [['notes',0,0],['velocity',1,0],['duration',1,1]])test('corrupt model alias at '+stage+' stops before that setter and never retries',async()=>{
 const r=await withOfflineHostImportGuards(async()=>{
  const x=await exercise({corruptStage:stage});assert.ok(x.error);assert.equal(x.result,undefined);
  assert.equal(x.f.commands.filter(c=>c.op==='writeNotes').length,writes);
  assert.equal(x.f.commands.filter(c=>c.op==='editNotes').length,edits);
  assert.equal(x.gateways.at(-1).status().forwarded,0);assert.equal(x.f.held(),true);
 });assert.deepEqual(r.attempts,[]);
});
test('fresh scope check failure prevents write after actual empty-clip verification',async()=>{
 const r=await withOfflineHostImportGuards(async()=>{
  const x=await exercise({guardStage:'notes'});assert.ok(x.error);
  assert.ok(x.records.some(r=>r.type==='stage_clip_readback_verified'));
  assert.equal(x.f.commands.filter(c=>c.op==='writeNotes').length,0);assert.equal(x.gateways.at(-1).status().forwarded,0);
 });assert.deepEqual(r.attempts,[]);
});
for(const fault of ['writeUntracked','notesGetterUnknown','nonzeroPressure','neighborChange'])test('existing native/readback guard '+fault+' remains effective through alias gateways',async()=>{
 const r=await withOfflineHostImportGuards(async()=>{
  const x=await exercise({fault});assert.ok(x.error);assert.equal(x.result,undefined);assert.equal(x.f.held(),true);
  assert.equal(x.f.commands.filter(c=>c.op==='invoke').length,1);
  assert.ok(x.f.commands.filter(c=>c.op==='writeNotes').length<=1);assert.ok(x.f.commands.filter(c=>c.op==='editNotes').length<=2);
  assert.equal(x.f.commands.filter(c=>c.op==='writeNotes').length,1,'fault case must actually reach the intended write path');
  assert.ok(x.gateways.length>=1);
  if(fault==='nonzeroPressure')assert.equal(x.f.commands.filter(c=>c.op==='editNotes').length,0);
 });assert.deepEqual(r.attempts,[]);
});
