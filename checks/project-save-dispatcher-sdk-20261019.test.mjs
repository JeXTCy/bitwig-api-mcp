import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,basename,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {McpServer} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/server/mcp.js';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import {createSaveObservationRegistry,registerSaveObservationTool} from '../drafts/project-save-integration-20261019/project-save-mcp.mjs';
import {stableLocalFileDigest} from '../release-candidates/note-preflight-evidence-20261010/src/local-file-evidence.mjs';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
const native=JSON.parse(await readFile(new URL('../docs/PROJECT_SAVE_DISPATCHER_SDK_FINAL_FIXTURES_20261019.json',import.meta.url),'utf8'));
const positive=native.positiveConversation,clone=structuredClone,scope=positive.saveRequest.expectedScope;
const now=Date.parse('2026-10-19T14:00:00Z'),before=Buffer.from('SYNTHETIC BEFORE, NOT A VALID BWPROJECT'),after=Buffer.from('SYNTHETIC AFTER, NO BITWIG FORMAT CLAIM');
const hash=b=>createHash('sha256').update(b).digest('hex');
async function setup(t,options={}){
  const scope=options.scope??positive.saveRequest.expectedScope;
  const parent=await realpath(tmpdir()),directory=await mkdtemp(join(parent,'bitwig-save-sdk-'));
  t.after(async()=>{assert.equal(dirname(resolve(directory)),parent);assert.ok(basename(directory).startsWith('bitwig-save-sdk-'));assert.equal(await realpath(directory),resolve(directory));await rm(directory,{recursive:true});});
  const file=join(directory,'own.bwproject');await writeFile(file,before);
  const target={expectedProjectName:scope.project,file,sha256:hash(before)},host={status:'OWN_PROCESS_LISTENER_HTTP_BUILD_VERIFIED_NATIVE_G0_PENDING',identityAndHttpVerified:true,candidateBuildId:scope.buildId,pid:12345,processStartedAt:'2026-10-19T13:00:00Z'};
  const admission={currentScopeHeld:false,ownRootDirectory:directory,expectedScope:scope,host,
    plan:{personalWorkReadyConfirmed:true,nativeActionsAllowed:true,userDecision:'CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED',candidateBuildId:scope.buildId,candidateArchiveSha256:'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b',protectedProjects:['New 1','all personal projects'],controlledHostStartTarget:target},
    witness:{source:'AGENT_COMPUTER_USE_WINDOW_OBSERVATION',decision:'PREPARED_OWN_TEST_ACTIVE_NO_PERSONAL_TABS',observedAt:'2026-10-19T13:59:00Z',openDialogFileValue:file,openActionConfirmed:true,
      observedWindowTitle:'Bitwig Studio - '+scope.project,observedApp:'process:C:\\Program Files\\Bitwig Studio\\bin\\BitwigStudioApp.exe',visibleProjectTabs:[scope.project],personalProjectsOpen:false,expectedProjectName:scope.project,file,sha256:target.sha256,hostPid:host.pid,hostStartedAt:host.processStartedAt}};
  let time=0,files=0;const calls=[],journal=[];
  const bridge={identity:{connected:true,buildId:scope.buildId,extensionInstanceId:scope.extensionInstanceId,connectionGeneration:1,scopeGeneration:1},async call(c){
    calls.push(clone(c));await options.onCall?.(c,{bridge});
    if(options.nativeCall){const result=await options.nativeCall(c);if(c.action==='save'&&result.success===true)await writeFile(file,after);return result;}
    assert.equal(c.op,'projectSaveObservation');
    if(c.action==='state')return clone(positive.state);
    assert.equal(c.context,positive.state.actual.context);
    if(c.action==='admit'){
      assert.equal(c.admissionId,positive.admitRequest.admissionId);assert.equal(c.witnessDigest,hash(JSON.stringify(admission.witness)));
      if(options.unknownAdmission)throw Error('PRIVATE_ADMISSION_TEXT');
      return options.rejectAdmission?{success:false,verified:false,executed:false,executionUnknown:false,state:'SAVE_ADMISSION_INVALID_OR_CONSUMED'}:clone(positive.admit);
    }
    assert.equal(c.action,'save');const {admissionId,...command}=c;
    const {id,deadline,admissionId:ignored,...expected}=positive.saveRequest;assert.deepEqual(command,expected);assert.equal(admissionId,positive.admitRequest.admissionId);
    if(options.unknownSave)throw Error('PRIVATE_SAVE_TEXT');
    if(options.changeFile!==false)await writeFile(file,after);
    const result=clone(options.receipt??positive.save);options.mutateResult?.(result);return result;
  }};
  const registry=createSaveObservationRegistry({bridge,record:async row=>{if(options.failJournal===row.type)throw Error('PRIVATE_JOURNAL_TEXT');journal.push(row);},now:()=>now,monotonic:()=>time,id:()=>positive.admitRequest.admissionId,
    inspectFile:async(...args)=>{files++;return stableLocalFileDigest(...args);}});
  const args={admissionId:positive.admitRequest.admissionId,expectedScope:scope,expectedAction:{id:'Save',name:'Sichern',menu:'Sichern'},confirm:true,acknowledgeNoAutomaticRetry:true};
  const mcp=new McpServer({name:'offline-staged-save',version:'0.0.0'});registerSaveObservationTool(mcp,registry);
  const client=new Client({name:'offline-sdk-check',version:'0.0.0'});const [a,b]=InMemoryTransport.createLinkedPair();await mcp.connect(a);await client.connect(b);
  t.after(async()=>{await client.close();await mcp.close();});
  return{registry,admission,args,calls,journal,bridge,file,client,files:()=>files,setTime:n=>time=n,issue:()=>registry.issue(admission),run:()=>client.callTool({name:'bitwig_observe_assigned_project_save',arguments:args})};
}
async function guarded(run){const r=await withOfflineHostImportGuards(run);assert.deepEqual(r.attempts,[]);return r.value;}
test('public SDK listing has one narrow tool, no caller-facing grant/path/action dispatcher',async t=>guarded(async()=>{
  const f=await setup(t),listed=await f.client.listTools();assert.equal(listed.tools.length,1);const tool=listed.tools[0];assert.equal(tool.name,'bitwig_observe_assigned_project_save');
  assert.equal(tool.annotations.idempotentHint,false);assert.equal(tool.inputSchema.additionalProperties,false);assert.equal(tool.inputSchema.properties.path,undefined);assert.equal(f.calls.length,0);
}));
test('real SDK consumes actual Extension.execute fixture and real temporary file handles; limited claim only',async t=>guarded(async()=>{
  const f=await setup(t);await f.issue();const r=await f.run();assert.equal(r.isError,false,JSON.stringify(r));assert.equal(r.structuredContent.state,'SAVE_FLAG_AND_WITNESSED_FILE_CHANGE_OBSERVED');
  assert.deepEqual(f.calls.map(c=>c.action),['state','admit','save']);assert.equal(f.files(),4);assert.equal(f.registry.status().held,false);
  for(const key of ['mcpSaveVerified','persistenceVerified','projectContentVerified','reopenVerified','saveCausationVerified'])assert.equal(r.structuredContent[key],false,key);
  assert.deepEqual(f.journal.map(r=>r.type),['save_before_known','save_dispatch_reserved','save_native_admission_reserved','save_native_admission_received','save_receipt_received','save_observation_completed']);
  const replay=await f.run();assert.equal(replay.isError,true);assert.equal(f.calls.length,3);
}));
for(const [name,change]of[
  ['caller path',a=>a.path='C:\\outside.bwproject'],['caller admission object',a=>a.admission={}],['Save As',a=>a.expectedAction={id:'Save as',name:'Sichern',menu:'Sichern'}],
  ['missing acknowledgement',a=>delete a.acknowledgeNoAutomaticRetry],['false confirm',a=>a.confirm=false]
])test('public SDK schema denies '+name+' before provider',async t=>guarded(async()=>{const f=await setup(t);await f.issue();change(f.args);const r=await f.run();assert.equal(r.isError,true);assert.equal(f.calls.length,0);}));
for(const [name,change]of[
  ['held native scope',f=>f.admission.currentScopeHeld=true],['personal tab',f=>f.admission.witness.visibleProjectTabs.push('New 1')],
  ['future UI witness',f=>f.admission.witness.observedAt='2026-10-19T14:00:01Z'],['wrong root binding',f=>f.admission.expectedScope={...scope,projectRootId:'other'}]
])test('trusted host refuses '+name,async t=>guarded(async()=>{
  const f=await setup(t);change(f);if(name==='wrong root binding'){await f.issue();const r=await f.run();assert.equal(r.isError,true);}else await assert.rejects(f.issue());assert.equal(f.calls.length,0);
}));
for(const kind of ['expired lease','connection changed','instance changed'])test('reject '+kind+' without a native command',async t=>guarded(async()=>{
  const f=await setup(t);await f.issue();if(kind==='expired lease')f.setTime(30_000);else if(kind==='connection changed')f.bridge.identity.connectionGeneration++;else f.bridge.identity.extensionInstanceId='20000000-0000-4000-8000-000000000002';
  const r=await f.run();assert.equal(r.isError,true);assert.equal(f.calls.length,0);
}));
test('unknown private admission preserves known zero Save invokes; no file post-read or retry',async t=>guarded(async()=>{
  const f=await setup(t,{unknownAdmission:true});await f.issue();const r=(await f.run()).structuredContent;
  assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.equal(r.guardExecutionUnknown,true);assert.equal(r.nativeScopeHeld,true);assert.equal(f.files(),2);
  assert.deepEqual(f.calls.map(c=>c.action),['state','admit']);await f.run();assert.equal(f.calls.length,2);assert.equal(JSON.stringify({r,j:f.journal}).includes('PRIVATE_'),false);
}));
test('unknown Save preserves UNKNOWN and denies subsequent public requests',async t=>guarded(async()=>{
  const f=await setup(t,{unknownSave:true});await f.issue();const r=(await f.run()).structuredContent;assert.equal(r.executed,null);assert.equal(r.executionUnknown,true);assert.equal(f.files(),2);await f.run();assert.equal(f.calls.length,3);assert.equal(f.registry.status().held,true);
}));
test('connection change after known Save prevents file post-read and keeps known execution',async t=>guarded(async()=>{
  let bridge;const f=await setup(t,{onCall(c,x){bridge=x.bridge;},mutateResult(){bridge.identity.connectionGeneration++;}});await f.issue();const r=(await f.run()).structuredContent;
  assert.equal(r.success,false);assert.equal(r.executed,true);assert.equal(r.guardExecutionUnknown,true);assert.equal(f.files(),2);assert.equal(f.registry.status().held,true);
}));
test('unchanged file after known Save stays held without another native call',async t=>guarded(async()=>{
  const f=await setup(t,{changeFile:false});await f.issue();const r=(await f.run()).structuredContent;assert.equal(r.success,false);assert.equal(r.executed,true);assert.equal(r.error.code,'SAVE_FILE_CHANGE_UNCONFIRMED');assert.equal(f.files(),4);await f.run();assert.equal(f.calls.length,3);
}));
test('admission journal failure never dispatches admit or Save',async t=>guarded(async()=>{
  const f=await setup(t,{failJournal:'save_native_admission_reserved'});await f.issue();const r=(await f.run()).structuredContent;assert.equal(r.executed,false);assert.equal(r.guardExecutionUnknown,true);assert.deepEqual(f.calls.map(c=>c.action),['state']);assert.equal(f.files(),2);
}));
test('concurrent execution is rejected, rather than queued for another Save',async t=>guarded(async()=>{
  let release,entered;const pending=new Promise(r=>release=r),atState=new Promise(r=>entered=r);
  const f=await setup(t,{async onCall(c){if(c.action==='state'){entered();await pending;}}});await f.issue();const first=f.registry.execute(f.args);await atState;
  const second=await f.registry.execute(f.args);assert.equal(second.error.code,'SAVE_HOST_BUSY');release();assert.equal((await first).success,true);assert.equal(f.calls.filter(c=>c.action==='save').length,1);
}));
test('cancellation before request uses no native command',async t=>guarded(async()=>{
  const f=await setup(t);await f.issue();const r=await f.registry.execute(f.args,{signal:AbortSignal.abort()});assert.equal(r.executed,false);assert.equal(f.calls.length,0);
}));
test('cancellation during private admission does not send Save or post-file callbacks',async t=>guarded(async()=>{
  const controller=new AbortController();const f=await setup(t,{onCall(c){if(c.action==='admit')controller.abort();}});await f.issue();const r=await f.registry.execute(f.args,{signal:controller.signal});assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.equal(f.files(),2);assert.deepEqual(f.calls.map(c=>c.action),['state','admit']);
}));
test('known admission rejection preserves zero Save action execution',async t=>guarded(async()=>{
  const f=await setup(t,{rejectAdmission:true});await f.issue();const r=(await f.run()).structuredContent;assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.deepEqual(f.calls.map(c=>c.action),['state','admit']);assert.equal(f.files(),2);
}));
test('lease expiry while admitting prevents a delayed Save',async t=>guarded(async()=>{
  let advance;const f=await setup(t,{onCall(c){if(c.action==='admit')advance();}});advance=()=>f.setTime(30_000);await f.issue();const r=(await f.run()).structuredContent;
  assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.deepEqual(f.calls.map(c=>c.action),['state','admit']);assert.equal(f.files(),2);
}));
for(const phase of ['state','admit'])test('identity changes during '+phase+' stop before Save',async t=>guarded(async()=>{
  const f=await setup(t,{onCall(c,{bridge}){if(c.action===phase)bridge.identity.scopeGeneration++;}});await f.issue();const r=(await f.run()).structuredContent;
  assert.equal(r.executed,false);assert.equal(r.guardExecutionUnknown,true);assert.equal(r.nativeScopeHeld,true);assert.equal(f.calls.some(c=>c.action==='save'),false);assert.equal(f.files(),2);
}));

async function javaFixture(t,mode){
  const cp=['checks/project-save-dispatcher-integration-20261019','builds/scope-terminal-candidate-20261019-cc53b711f479/Bitwig-API-MCP.bwextension','C:/Program Files/Bitwig Studio/bin/bitwig.jar','C:/Program Files/Bitwig Studio/bin/libs.jar'].map(p=>resolve(p)).join(';');
  // Exact offline test executable/class only; never launch Bitwig or a host.
  // Spawn precedes the no-provider guard, which still denies any other spawn.
  const child=spawn('C:/Users/JeXTCy-Razer/.jdks/dragonwell-ex-21.0.10/bin/java.exe',['-classpath',cp,'de.jextcy.bitwigmcp.ProjectSaveStdioFixture',...(mode?[mode]:[])],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  const queued=[],waiters=[];let stderr='';child.stderr.on('data',b=>stderr+=b.toString());
  const lines=createInterface({input:child.stdout});lines.on('line',line=>{const row=JSON.parse(line),next=waiters.shift();if(next)next.resolve(row);else queued.push(row);});
  const ended=new Promise(resolve=>child.on('exit',(code,signal)=>resolve({code,signal})));
  child.on('error',error=>{for(const w of waiters.splice(0))w.reject(error);});
  child.on('exit',code=>{for(const w of waiters.splice(0))w.reject(Error('OFFLINE_JAVA_FIXTURE_EXIT_'+code));});
  const next=()=>queued.length?Promise.resolve(queued.shift()):new Promise((resolve,reject)=>waiters.push({resolve,reject}));
  t.after(async()=>{child.stdin.end();const result=await ended;assert.equal(result.code,0,stderr);assert.equal(result.signal,null);lines.close();});
  const ready=await next();assert.equal(ready.fixtureReady,true);let sequence=0,invokes=0;
  return{scope:ready.scope,invokes:()=>invokes,async call(command){const id='stdio-'+(++sequence);child.stdin.write(JSON.stringify({...command,id,deadline:Date.now()+10_000})+'\n');const row=await next();assert.equal(row.id,id);invokes=row.fixtureSaveInvokes;return row.result;}};
}
for(const mode of ['', 'throw-invoke'])test('public SDK -> host registry -> actual Java Extension.execute via offline stdio '+(mode||'positive'),{timeout:10_000},async t=>{
  const java=await javaFixture(t,mode);
  await guarded(async()=>{const f=await setup(t,{scope:java.scope,nativeCall:c=>java.call(c)});await f.issue();const r=(await f.run()).structuredContent;
    assert.equal(java.invokes(),1);assert.equal(r.executed,mode?null:true);assert.equal(r.success,!mode);assert.equal(r.mcpSaveVerified,false);assert.equal(f.files(),mode?2:4);
    assert.deepEqual(f.calls.map(c=>c.action),['state','admit','save']);await f.run();assert.equal(java.invokes(),1);assert.equal(f.calls.length,3);
  });
});
