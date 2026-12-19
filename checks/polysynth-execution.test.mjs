import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,readFile,writeFile,realpath} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
import {createPhaseJournal,readPhaseJournal} from '../drafts/polysynth-insert-review-20261020/execution/phase-journal.mjs';
import {checkReadinessSnapshot} from '../drafts/polysynth-insert-review-20261020/execution/readiness.mjs';
import {createControlledG0Assessment} from '../drafts/polysynth-insert-review-20261020/execution/g0/controlled-g0-assessment-20261019.mjs';
import {collectControlledG0} from '../drafts/polysynth-insert-review-20261020/execution/g0/controlled-g0-collector-20261019.mjs';
import {runtimeFixture} from './structure-runtime-fixture.mjs';
import {decision,projectName} from '../drafts/polysynth-insert-review-20261020/runtime/policy.mjs';
async function g0Fixture(){
 const f=await runtimeFixture(),plan=structuredClone(f.plan);plan.userDecision=decision;plan.controlledHostStartTarget={file:'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\logs\\polysynth-insert-transition-20261020\\'+projectName+'.bwproject',sha256:'f'.repeat(64),expectedProjectName:projectName};plan.run={directory:resolve('logs/polysynth-insert-transition-20261020/g0'),bridgeJournal:resolve('docs/POLYSYNTH_SINGLE_INSERT_NATIVE_20261020.ndjson')};
 for(const s of f.frames){for(const h of[s.healthBefore,s.healthAfter])h.state.projectName=projectName;const r=s.response.structuredContent;if(s.request.arguments?.path==='application.projectName')r.value=projectName;if(r.actual)r.actual.project=projectName;}
 return{...f,plan};
}
test('new execution imports and its actual run function refuse absent distinct consent before effects',async()=>{
 const guard=await withOfflineHostImportGuards(async()=>{const{runNativeInsert}=await import('../drafts/polysynth-insert-review-20261020/execution/run-native.mjs');await assert.rejects(runNativeInsert('0'.repeat(64)),/FRESH_POLYSYNTH_DECISION_REQUIRED/);});assert.deepEqual(guard.attempts,[]);
});
test('new copied strict G0 assessment accepts exactly25 simulated reads under its own project and run',async()=>{
 const f=await g0Fixture(),a=createControlledG0Assessment(f.plan);for(const s of f.frames)a.accept(s);const done=a.finish();assert.equal(done.samples,25);assert.equal(done.nativeG0Passed,false);assert.equal(done.writeAuthorizationGranted,false);
});
test('new G0 collector stops at one unknown sample without automatic follow-up',async()=>{
 const f=await g0Fixture(),records=[];let calls=0;const bad=structuredClone(f.frames[0].response);bad.structuredContent.executionUnknown=true;
 const result=await collectControlledG0({plan:f.plan,adapters:{health:async()=>f.frames[0].healthBefore,callTool:async()=>{calls++;return bad;}},reserveJournal:async()=>({record:async r=>records.push(r),close:async()=>{}})});
 assert.equal(result.held,true);assert.equal(calls,1);assert.equal(result.durablyRecordedSamples,0);assert.ok(records.some(r=>r.type==='held'));
});
test('old Create consent, changed file/run and injected paging cannot be reused for the new G0',async()=>{
 const f=await g0Fixture();for(const change of[p=>p.userDecision='DIRECT_USER_APPROVED_STRUCTURE_SETTLE_TEST_20261020',p=>p.controlledHostStartTarget.file='C:\\personal.bwproject',p=>p.run.directory=resolve('logs/old'),p=>p.priorities[0].readOnlyPreparation.requests[0].name='bitwig_list_tracks']){const p=structuredClone(f.plan);change(p);assert.throws(()=>createControlledG0Assessment(p));}
});
async function journalFixture(){const dir=await mkdtemp(join(await realpath(tmpdir()),'bitwig-poly-phase-offline-')),file=join(dir,'phase.jsonl'),metadata={harnessManifestSha256:'a'.repeat(64),approvalSha256:'b'.repeat(64)};return{file,metadata};}
test('durable phase byte chain follows the complete simulated group without native success claims',async()=>{
 const f=await journalFixture(),j=await createPhaseJournal(f.file,f.metadata);for(const type of['host_started','g0_verified','preparation_verified','model_insert_verified','independent_readback_verified','ended'])await j.record({type,fixture:true});await j.close();const r=await readPhaseJournal(f.file);assert.equal(r.byteChainVerified,true);assert.equal(r.nativeProvenanceVerified,false);assert.equal(r.records.length,7);assert.equal(r.records[0].nativeSuccess,false);await assert.rejects(createPhaseJournal(f.file,f.metadata),{code:'EEXIST'});
});
test('journal failure latches and no phase can be skipped or retried',async()=>{
 const f=await journalFixture(),j=await createPhaseJournal(f.file,f.metadata);await assert.rejects(j.record({type:'model_insert_verified'}));assert.equal(j.status().failed,true);await assert.rejects(j.record({type:'host_started'}));await assert.rejects(j.close());const r=await readPhaseJournal(f.file);assert.equal(r.records.length,1);
});
test('held journal never accepts a later completed phase',async()=>{const f=await journalFixture(),j=await createPhaseJournal(f.file,f.metadata);await j.record({type:'held',fixture:true});await assert.rejects(j.record({type:'host_started'}));await j.close();assert.equal((await readPhaseJournal(f.file)).records.at(-1).type,'held');});
test('phase replay rejects altered bytes and missing final newline',async()=>{
 const f=await journalFixture(),j=await createPhaseJournal(f.file,f.metadata);await j.close();const original=await readFile(f.file,'utf8');await writeFile(f.file,original.replace('reserved','reserver'));await assert.rejects(readPhaseJournal(f.file));await writeFile(f.file,original.slice(0,-1));await assert.rejects(readPhaseJournal(f.file),/PHASE_JOURNAL_TRUNCATED/);
});
test('fresh transition snapshot requires the previous own host absent and exact Bitwig start/owner',()=>{
 const now=Date.now(),at=new Date(now).toISOString(),previousHost={pid:123},bitwig={pid:456,startedAt:'2026-10-20T18:14:05.6443920Z'},target={expectedProjectName:projectName};const s={observedAt:at,processes:[{name:'BitwigStudioApp.exe',pid:456,startedAt:bitwig.startedAt,windowTitle:'Bitwig Studio - '+projectName}],listeners:[{LocalPort:8876,OwningProcess:456}]};assert.equal(checkReadinessSnapshot(s,{previousHost,bitwig,target},now),true);
 for(const change of[x=>x.processes.push({name:'node.exe',pid:123}),x=>x.processes[0].startedAt='2026-10-20T18:14:05.6443921Z',x=>x.processes[0].windowTitle='Personal',x=>x.listeners[0].OwningProcess++,x=>x.listeners.push({LocalPort:8875,OwningProcess:789}),x=>x.observedAt=new Date(now-20001).toISOString()]){const x=structuredClone(s);change(x);assert.throws(()=>checkReadinessSnapshot(x,{previousHost,bitwig,target},now));}
});
