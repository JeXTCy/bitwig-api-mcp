import test from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';import{resolve}from'node:path';
import{assertControlledHostPlan,controlledBuildId}from'../drafts/bounded-observation-queue-review-20261020/native-harness/controlled-host-scope-20261019.mjs';
import{createOpenCodeNativeBoundary}from'../drafts/bounded-observation-queue-review-20261020/native-harness/native-boundary.mjs';
import{createControlledG0Assessment}from'../drafts/bounded-observation-queue-review-20261020/native-harness/controlled-g0-assessment-20261019.mjs';
import{auditControlledG0McpSources}from'../drafts/bounded-observation-queue-review-20261020/native-harness/candidate-g0-source-audit.mjs';
import{readControlledG0Journal}from'../scripts/controlled-g0-attempt-journal-20261019.mjs';
import{checkControlledG0OpenWitness}from'../drafts/bounded-observation-queue-review-20261020/native-harness/controlled-g0-session-runner-20261019.mjs';
const plan=JSON.parse(await readFile(new URL('../drafts/bounded-observation-queue-review-20261020/native-harness/NATIVE_PLAN.json',import.meta.url),'utf8'));
const own=plan.controlledHostStartTarget.expectedProjectName,id='12345678-1234-4234-8234-123456789abc';
function fixture(result={success:true,verified:true,executed:false}){let calls=0;const raw={connected:true,compatible:true,state:{buildId:controlledBuildId,projectName:own,extensionInstanceId:id},connectionGeneration:1,scopeGeneration:1,async call(){calls++;return result;}};
 const boundary=createOpenCodeNativeBoundary({bridge:raw,target:plan.controlledHostStartTarget,record:async()=>{},makeError:(code,message)=>Object.assign(Error(message),{code}),makeGateError:(code,message)=>Object.assign(Error(message),{code})});return{boundary,raw,get calls(){return calls;}};}
test('new exact candidate requires separate approved readiness and cannot accept old build',()=>{
 assert.equal(assertControlledHostPlan(plan).expectedProjectName,own);
 for(const change of [p=>p.nativeActionsAllowed=false,p=>p.personalWorkReadyConfirmed=false,p=>p.candidateBuildId='cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',p=>p.userDecision='CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED']){const p=structuredClone(plan);change(p);assert.throws(()=>assertControlledHostPlan(p));}
});
test('pre-G0 mutation denied; safe metadata reader remains available',async()=>{const f=fixture();await assert.rejects(f.raw.call({op:'targetTrack',trackId:'own'}),{code:'FOCUS_SAFE_NATIVE_G0_REQUIRED'});assert.equal(f.calls,0);await f.raw.call({op:'capabilities'});assert.equal(f.calls,1);});
test('old cc53b7 instance rejected before delegate even with current project name',async()=>{const f=fixture();f.raw.state.buildId='cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824';await assert.rejects(f.raw.call({op:'capabilities'}),{code:'STALE_TARGET'});assert.equal(f.calls,0);});
test('G0 admission never permits Save, playback, deletion or global settings',async()=>{for(const command of [{op:'invoke',path:'application',method:'saveProject'},{op:'invoke',path:'transport',method:'play'},{op:'invoke',path:'tracks.0',method:'deleteObject'},{op:'set',path:'settings.audioEngine',value:true}]){const f=fixture();f.boundary.admit({project:own,buildId:controlledBuildId,extensionInstanceId:id,projectRootId:'own-root'});await assert.rejects(f.raw.call(command),{code:'FOCUS_SAFE_NATIVE_GROUP_OPERATION_DENIED'});assert.equal(f.calls,0);}});
test('actual uncertainty holds all later native requests without reset',async()=>{const f=fixture({success:false,verified:false,executed:null,executionUnknown:true});await f.raw.call({op:'capabilities'});await assert.rejects(f.raw.call({op:'capabilities'}));assert.equal(f.calls,1);assert.equal(f.boundary.status().automaticRetryAllowed,false);});
test('new G0 source binding verifies own source and SDK bytes without a provider',async()=>{const r=await auditControlledG0McpSources(plan);assert.equal(r.expectedTools.length,191);assert.equal(r.nativeCalls,0);});
test('new UI witness requires exact observed app, own file and host identity',()=>{
 const host={status:'OWN_PROCESS_LISTENER_HTTP_BUILD_VERIFIED_NATIVE_G0_PENDING',identityAndHttpVerified:true,candidateBuildId:controlledBuildId,pid:12345,processStartedAt:new Date().toISOString()};
 const witness={observedAt:new Date().toISOString(),source:'AGENT_COMPUTER_USE_WINDOW_OBSERVATION',decision:'PREPARED_OWN_TEST_ACTIVE_NO_PERSONAL_TABS',openDialogFileValue:plan.controlledHostStartTarget.file,openActionConfirmed:true,observedWindowTitle:'Bitwig Studio - '+own,observedApp:'process:C:\\Program Files\\Bitwig Studio\\bin\\BitwigStudioApp.exe',visibleProjectTabs:[own],personalProjectsOpen:false,expectedProjectName:own,file:plan.controlledHostStartTarget.file,sha256:plan.controlledHostStartTarget.sha256,hostPid:host.pid,hostStartedAt:host.processStartedAt};
 assert.equal(checkControlledG0OpenWitness(plan,witness,host).agentObservedOwnFile,true);assert.throws(()=>checkControlledG0OpenWitness(plan,{...witness,observedApp:'Other'},host));assert.throws(()=>checkControlledG0OpenWitness(plan,{...witness,visibleProjectTabs:['New 1']},host));
});
test('new incremental assessor retains complete 25-sample checks; transformed historical data is offline fixture only',async()=>{
 const historical=await readControlledG0Journal(resolve('logs/opencode-focus-safe-20261020/native'));const rows=historical.records.filter(r=>r.type==='sample_accepted');assert.equal(rows.length,25);
 const sample=JSON.parse(JSON.stringify(rows).replaceAll('cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',controlledBuildId).replaceAll('MCP TEST OpenCode Focus Safe 20261020',own));
 const a=createControlledG0Assessment(plan);for(const r of sample)a.accept(r);const end=a.finish();assert.equal(end.samples,25);assert.equal(end.nativeG0Passed,false);assert.equal(end.writeAuthorizationGranted,false);
 const b=createControlledG0Assessment(plan),wrong=structuredClone(sample[0]);wrong.healthBefore.state.buildId='cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824';assert.throws(()=>b.accept(wrong));assert.throws(()=>b.accept(sample[0]));
});
