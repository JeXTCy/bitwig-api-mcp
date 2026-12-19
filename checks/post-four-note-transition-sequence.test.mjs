// Real durable transition journal. All process/UI/OS actions explicitly mocked.
import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,realpath,readFile,writeFile,access} from 'node:fs/promises';import {tmpdir} from 'node:os';import {resolve} from 'node:path';import {createHash} from 'node:crypto';
import {executeTransitionSequence} from '../drafts/launcher-four-note-post-runtime-20261021/execution/transition-sequence.mjs';
import {createTransitionJournal,readPhaseJournal} from '../drafts/launcher-four-note-post-runtime-20261021/execution/transition-journal.mjs';
import {checkHostTransition} from '../drafts/launcher-four-note-post-runtime-20261021/execution/host-transition.mjs';
import {allowedPermissions,forbiddenPermissions,decision,nativeBuildId,archiveSha256} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/policy.mjs';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
async function scenario(kind){
 const dir=await mkdtemp(resolve(await realpath(tmpdir()),'session-transition-offline-')),journal=resolve(dir,'transition.jsonl'),resultFile=resolve(dir,'result.json');
 const now=Date.now(),at=ms=>new Date(now-ms).toISOString(),host={pid:88888,name:'node.exe',startedAt:at(5000),handleStartedAt:at(5000).replace('Z','0001Z'),executablePath:'C:\\OFFLINE\\node.exe',commandLineSha256:'e'.repeat(64)},bitwig={pid:99991,startedAt:at(6000)},held='MCP TEST Four Notes Sessions 20261021';
 const bindings={harnessManifestSha256:'a'.repeat(64),reviewPlanSha256:'b'.repeat(64),nodeManifestSha256:'c'.repeat(64)};
 const context={bindings,review:{timestamp:at(2000),nativeActionsAllowed:false,approvalGranted:false,transition:{host,bitwig,heldProjectName:held,heldProjectNames:['MCP TEST Four Notes Manual 20261021','MCP TEST Four Notes Context 20261021',held]}},approval:{source:'DIRECT_HUMAN_MESSAGE_CURRENT_CHAT',approved:true,decision,issuedAt:at(1000),...bindings,nativeBuildId,archiveSha256,permissions:{...Object.fromEntries(allowedPermissions.map(k=>[k,true])),...Object.fromEntries(forbiddenPermissions.map(k=>[k,false]))}}};
 const witness={source:'AGENT_COMPUTER_USE_WINDOW_OBSERVATION',decision:'OWN_HELD_TEST_TABS_PRESERVED_NO_PERSONAL_PROJECTS',observedAt:at(10),harnessManifestSha256:bindings.harnessManifestSha256,personalProjectsOpen:false,heldTestStillOpen:true,saveOrClosePerformed:false,observedWindowTitle:'Bitwig Studio - '+held,observedApp:'process:C:\\Program Files\\Bitwig Studio\\bin\\BitwigStudioApp.exe',visibleProjectTabs:[...context.review.transition.heldProjectNames]};
 const daw={name:'BitwigStudioApp.exe',pid:bitwig.pid,startedAt:bitwig.startedAt,windowTitle:witness.observedWindowTitle};
 const before={observedAt:at(5),processes:[daw,{pid:host.pid,name:host.name,startedAt:host.startedAt}],listeners:[{LocalPort:8876,OwningProcess:bitwig.pid},{LocalPort:8875,OwningProcess:host.pid}]};
 if(kind==='absent'){before.processes.pop();before.listeners.pop();}
 let snapshots=0,stops=0,verifies=0,saved=false,error,result;
 const guard=await withOfflineHostImportGuards(async()=>{
  try{result=await executeTransitionSequence(context,{
   witness:async()=>witness,
   snapshot:async()=>{snapshots++;if(snapshots===1)return structuredClone(before);const after={observedAt:new Date().toISOString(),processes:[structuredClone(daw)],listeners:[{LocalPort:8876,OwningProcess:bitwig.pid}]};if(kind==='after_daw_changed')after.processes[0].startedAt+='x';return after;},
   identity:async()=>{if(kind==='absent')return null;const identity={...host,observedAt:at(5)};if(kind==='wrong_handle_time')identity.handleStartedAt=identity.startedAt;return identity;},checkAdmission:checkHostTransition,
   verifyFiles:async()=>{verifies++;if(kind==='file_verify_after_stop'&&verifies===2)throw Error('OFFLINE_CHANGED_FILE');},
   createJournal:async()=>{const j=await createTransitionJournal(journal,{...bindings,approvalSha256:'f'.repeat(64),host,explicitMockProcess:true});if(kind==='reservation_failure')return{...j,record:r=>r.type==='stop_reserved'?Promise.reject(Error('OFFLINE_RESERVATION_FAILURE')):j.record(r)};return j;},
   terminate:async intent=>{assert.deepEqual(intent,host);stops++;if(kind==='stop_throw')throw Error('OFFLINE_PROCESS_STOP_UNKNOWN');return{alreadyAbsent:false,killInvoked:true,processExitConfirmed:true};},
   readJournal:async()=>({...await readPhaseJournal(journal),fileSha256:createHash('sha256').update(await readFile(journal)).digest('hex')}),
   saveResult:async r=>{if(kind==='save_failure')throw Error('OFFLINE_RESULT_SAVE_FAILURE');await writeFile(resultFile,JSON.stringify({...r,explicitMockProcess:true}),{flag:'wx'});saved=true;}
  });}catch(e){error=e;}
 });assert.deepEqual(guard.attempts,[]);
 let records=[];try{records=(await readPhaseJournal(journal)).records;}catch(e){assert.equal(e.code,'ENOENT');}
 return{dir,stops,snapshots,verifies,saved,error,result,records,resultFile};
}
test('actual transition sequence persists all four ordered durable journal phases before publishing mocked exit',async()=>{const r=await scenario('success');assert.equal(r.error,undefined);assert.equal(r.stops,1);assert.equal(r.saved,true);assert.deepEqual(r.records.map(x=>x.type),['reserved','stop_reserved','stop_returned','ended']);assert.equal(r.result.status,'EXACT_OWN_HOST_CONTROLLED_TERMINATION_VERIFIED');assert.equal(r.result.nativeRequests,0);});
test('already absent host writes UNKNOWN and never invokes the mock stop adapter',async()=>{const r=await scenario('absent');assert.equal(r.error,undefined);assert.equal(r.stops,0);assert.equal(r.result.previousHostEnd,'UNKNOWN');assert.equal(r.result.controlledTerminationInvoked,false);});
test('wrong exact handle time prevents journal reservation and any process stop',async()=>{const r=await scenario('wrong_handle_time');assert.ok(r.error);assert.equal(r.stops,0);assert.equal(r.records.length,0);assert.equal(r.saved,false);});
test('failed durable stop reservation prevents process effects',async()=>{const r=await scenario('reservation_failure');assert.ok(r.error);assert.equal(r.stops,0);assert.equal(r.saved,false);assert.equal(r.records.at(-1).type,'held');});
test('unconfirmed process stop is terminal without a second stop',async()=>{const r=await scenario('stop_throw');assert.ok(r.error);assert.equal(r.stops,1);assert.equal(r.saved,false);assert.equal(r.records.at(-1).type,'held');assert.ok(!r.records.some(x=>x.type==='stop_returned'));});
test('post-stop DAW identity loss holds but retains actual returned stop evidence',async()=>{const r=await scenario('after_daw_changed');assert.ok(r.error);assert.equal(r.stops,1);assert.equal(r.saved,false);assert.equal(r.records.at(-1).type,'held');assert.equal(r.records.find(x=>x.type==='stop_returned').actual.processExitConfirmed,true);});
test('post-stop file drift holds without publishing transition readiness',async()=>{const r=await scenario('file_verify_after_stop');assert.ok(r.error);assert.equal(r.stops,1);assert.equal(r.saved,false);assert.equal(r.records.at(-1).type,'held');assert.equal(r.verifies,2);});
test('failed result persistence never fabricates a usable stop-result artifact',async()=>{const r=await scenario('save_failure');assert.ok(r.error);assert.equal(r.stops,1);assert.equal(r.saved,false);assert.equal(r.records.at(-1).type,'ended');await assert.rejects(access(r.resultFile));});
