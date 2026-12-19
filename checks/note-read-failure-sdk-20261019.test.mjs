import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
const load=async name=>JSON.parse(await readFile(new URL('../docs/'+name,import.meta.url),'utf8'));
const baseline=await load('NOTE_READ_FAILURE_BASELINE_SEALED_FIXTURES_20261019.json');
const fixed=await load('NOTE_READ_FAILURE_FIXED_SEALED_FIXTURES_20261019.json');
const frames=(set,label)=>structuredClone(set.cases.find(c=>c.label===label).result);
async function setup(t,frame){
  const {createService,createMcp}=await import('../builds/project-save-integration-workspace-20261019/src/server.mjs');
  const calls=[],bridge={connected:true,compatible:true,state:{buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'},async call(c){calls.push(structuredClone(c));return c.op==='notes'?structuredClone(frame):{success:true,verified:true,executed:false,value:false};}};
  const service=createService(bridge),mcp=createMcp(service),client=new Client({name:'offline-note-failure-regression',version:'1'});
  const [a,b]=InMemoryTransport.createLinkedPair();await mcp.connect(a);await client.connect(b);
  t.after(async()=>{await client.close();await mcp.close();});
  return{calls,bridge,service,client,notes:args=>client.callTool({name:'bitwig_get_notes',arguments:{cursor:frame.data.cursor,channel:15,cells:[{step:0,pitch:36}],...args}}),next:()=>client.callTool({name:'bitwig_api_read',arguments:{path:'project.isModified'}})};
}
async function offline(run){const r=await withOfflineHostImportGuards(run);assert.deepEqual(r.attempts,[]);}
for(const cursor of ['selection','arranger'])for(const fault of ['getStep','selected']){
  test('baseline confirms unquarantined failed pure reader '+cursor+'/'+fault,async t=>offline(async()=>{
    const frame=frames(baseline,cursor+'-'+fault),f=await setup(t,frame),r=(await f.notes()).structuredContent;
    assert.equal(r.state,'READBACK_FAILED');assert.equal(r.executed,false);assert.equal(f.service.nativeSafety.isBlocked(),false);
    assert.equal((await f.next()).isError,false);assert.deepEqual(f.calls.map(c=>c.op),['notes','read']);
  }));
  test('fixed Java receipt quarantines before another SDK dispatch '+cursor+'/'+fault,async t=>offline(async()=>{
    const frame=frames(fixed,cursor+'-'+fault),f=await setup(t,frame),r=(await f.notes()).structuredContent;
    assert.equal(r.state,'READBACK_FAILED');assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.equal(r.guardExecutionUnknown,true);
    assert.equal(r.nativeCallEvidence.available,false);assert.equal(r.getterReadEvidence.preciseGetterEntryCountAvailable,false);
    assert.equal(f.service.nativeSafety.isBlocked(),true);
    for(let i=0;i<2;i++){const next=await f.next();assert.equal(next.isError,true);assert.equal(next.structuredContent.error.code,'NATIVE_SCOPE_QUARANTINED');}
    assert.equal(f.calls.length,1);
  }));
}
test('known navigation return survives unknown read completion, no implicit retry',async t=>offline(async()=>{
  const frame=frames(fixed,'navigation-then-getter-failure'),f=await setup(t,frame);
  const r=(await f.notes({context:frame.data.context,navigate:{method:'scrollToStep',args:[128]}})).structuredContent;
  assert.equal(r.executed,true);assert.equal(r.navigation.executed,true);assert.equal(r.executionUnknown,false);assert.equal(r.guardExecutionUnknown,true);
  assert.equal((await f.next()).structuredContent.error.code,'NATIVE_SCOPE_QUARANTINED');assert.equal(f.calls.length,1);
}));
for(const label of ['constructor-root-failure','foreign-illegal-argument-root-failure'])for(const corrected of [false,true])test((corrected?'fixed ':'baseline ')+label+' through public SDK',async t=>offline(async()=>{
  const f=await setup(t,frames(corrected?fixed:baseline,label)),r=(await f.notes()).structuredContent;
  assert.equal(r.success,false);assert.equal(r.executed,false);assert.equal(f.service.nativeSafety.isBlocked(),corrected);
  if(corrected){assert.equal(r.state,'READBACK_FAILED');assert.equal(r.guardExecutionUnknown,true);assert.equal((await f.next()).isError,true);assert.equal(f.calls.length,1);}
  else {assert.equal((await f.next()).isError,false);assert.equal(f.calls.length,2);}
}));
test('arranger successful samples remain partial and permit a separate pure read',async t=>offline(async()=>{
  const f=await setup(t,frames(fixed,'arranger-positive-still-partial')),r=(await f.notes()).structuredContent;
  assert.equal(r.success,true);assert.equal(r.verified,false);assert.equal(r.executed,false);assert.equal(r.guardExecutionUnknown,false);
  for(const key of ['clipIdentityVerified','stableClipIdentityKnown','notesReadbackVerified','fullClipVerified'])assert.equal(r.data[key],false);
  assert.equal(r.data.samplesConsistent,true);assert.equal(f.service.nativeSafety.isBlocked(),false);assert.equal((await f.next()).isError,false);assert.equal(f.calls.length,2);
}));
test('schema rejection before getter entry is not an uncertain native receipt',async t=>offline(async()=>{
  const f=await setup(t,frames(fixed,'arranger-positive-still-partial'));
  const r=await f.notes({cells:[{step:128,pitch:36}]});assert.equal(r.isError,true);assert.equal(f.calls.length,0);assert.equal(f.service.nativeSafety.isBlocked(),false);
  assert.equal((await f.next()).isError,false);assert.equal(f.calls.length,1);
}));
test('shared quarantine survives another service and reconnect identity changes',async t=>offline(async()=>{
  const f=await setup(t,frames(fixed,'arranger-getStep'));await f.notes();
  const {createService}=await import('../builds/project-save-integration-workspace-20261019/src/server.mjs');const other=createService(f.bridge);
  assert.equal(other.nativeSafety,f.service.nativeSafety);f.bridge.state={...f.bridge.state,extensionInstanceId:'00000000-0000-4000-8000-000000000002'};
  await assert.rejects(other.call({op:'read',path:'project.isModified'}),e=>e.code==='NATIVE_SCOPE_QUARANTINED');assert.equal(f.calls.length,1);
}));
