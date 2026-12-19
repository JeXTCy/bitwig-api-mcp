import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
const load=async path=>JSON.parse(await readFile(new URL('../docs/'+path,import.meta.url),'utf8'));
const before=await load('NOTE_READ_TERMINAL_BASELINE_FIXTURES_20261019.json'),after=await load('NOTE_READ_TERMINAL_FIXED_SEALED_FIXTURES_20261019.json');
const getters=await load('NOTE_READ_TERMINAL_GETTER_SEALED_FIXTURES_20261019.json');
async function fixture(t,set,label){
 const {createMcp,createService}=await import('../builds/project-save-integration-workspace-20261019/src/server.mjs');
 const frame=set.cases.find(c=>c.label===label).result,calls=[];
 const bridge={connected:true,compatible:true,state:{buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'},async call(c){calls.push(structuredClone(c));return c.op==='notes'?structuredClone(frame):{success:true,verified:true,executed:false,value:false};}};
 const service=createService(bridge),mcp=createMcp(service),client=new Client({name:'offline-terminal-note-reader',version:'1'}),[a,b]=InMemoryTransport.createLinkedPair();await mcp.connect(a);await client.connect(b);
 t.after(async()=>{await client.close();await mcp.close();});
 return{service,bridge,calls,client,read:()=>client.callTool({name:'bitwig_get_notes',arguments:{cursor:frame.data.cursor,channel:15,cells:[{step:0,pitch:36}],...(frame.navigation?{context:frame.data.context,navigate:{method:'scrollToStep',args:[128]}}:{})}}),next:()=>client.callTool({name:'bitwig_api_read',arguments:{path:'project.isModified'}})};
}
async function offline(run){const {attempts}=await withOfflineHostImportGuards(run);assert.deepEqual(attempts,[]);}
for(const cursor of ['selection','arranger'])for(const change of ['root','receiver'])for(const corrected of [false,true])test((corrected?'bundle blocks ':'prior getter patch permits ')+cursor+' '+change+' loss',async t=>offline(async()=>{
 const f=await fixture(t,corrected?after:before,cursor+'-'+change),r=(await f.read()).structuredContent;
 assert.equal(r.state,'STALE_TARGET');assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.equal(r.guardExecutionUnknown,corrected);assert.equal(r.getterReadEvidence.executionUnknown,false);
 assert.equal(f.service.nativeSafety.isBlocked(),corrected);assert.equal(r.data.notes.length,0);
 if(corrected){assert.equal(r.bindingScopeUnconfirmed,true);assert.equal(r.noAutomaticRetry,true);for(let i=0;i<2;i++)assert.equal((await f.next()).structuredContent.error.code,'NATIVE_SCOPE_QUARANTINED');assert.equal(f.calls.length,1);}
 else{assert.equal((await f.next()).isError,false);assert.equal(f.calls.length,2);}
}));
for(const c of getters.cases.filter(c=>c.label!=='arranger-positive-still-partial'))test('bundle retains getter-failure quarantine '+c.label,async t=>offline(async()=>{
 const f=await fixture(t,getters,c.label),r=(await f.read()).structuredContent;assert.equal(r.guardExecutionUnknown,true);assert.equal(r.bindingScopeUnconfirmed,true);assert.equal(r.executionUnknown,false);assert.equal(r.executed,c.label==='navigation-then-getter-failure');
 assert.equal(r.getterReadEvidence.executionUnknown,true);
 // Direct Readback fixtures have no Extension.respond wrapper; dispatcher
 // fixtures explicitly report unavailable per-getter instrumentation.
 if(c.result.nativeCallEvidence===undefined)assert.equal(r.nativeCallEvidence,undefined);else assert.equal(r.nativeCallEvidence.available,false);
 assert.equal((await f.next()).structuredContent.error.code,'NATIVE_SCOPE_QUARANTINED');assert.equal(f.calls.length,1);
}));
for(const [set,label,verified]of [[after,'selection-positive',true],[getters,'arranger-positive-still-partial',false]])test('positive '+label+' preserves verification boundary',async t=>offline(async()=>{
 const f=await fixture(t,set,label),r=(await f.read()).structuredContent;assert.equal(r.success,true);assert.equal(r.verified,verified);assert.equal(r.executed,false);assert.equal(r.guardExecutionUnknown,false);assert.equal(r.bindingScopeUnconfirmed,false);
 assert.equal(f.service.nativeSafety.isBlocked(),false);assert.equal((await f.next()).isError,false);assert.equal(f.calls.length,2);
}));
test('input rejection has zero native dispatch and does not create a hold',async t=>offline(async()=>{
 const f=await fixture(t,after,'selection-positive'),r=await f.client.callTool({name:'bitwig_get_notes',arguments:{cursor:'unsupported',cells:[{step:0,pitch:36}]}});
 assert.equal(r.isError,true);assert.equal(f.calls.length,0);assert.equal(f.service.nativeSafety.isBlocked(),false);assert.equal((await f.next()).isError,false);
}));
test('scope-loss quarantine is shared with a second service and survives ABA',async t=>offline(async()=>{
 const f=await fixture(t,after,'arranger-root');await f.read();const {createService}=await import('../builds/project-save-integration-workspace-20261019/src/server.mjs'),other=createService(f.bridge);
 const prior=f.bridge.state;f.bridge.state={...prior,extensionInstanceId:'00000000-0000-4000-8000-000000000002'};f.bridge.state=prior;
 assert.equal(other.nativeSafety,f.service.nativeSafety);await assert.rejects(other.call({op:'read',path:'project.isModified'}),e=>e.code==='NATIVE_SCOPE_QUARANTINED');assert.equal(f.calls.length,1);
}));
