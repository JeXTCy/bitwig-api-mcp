import test from 'node:test';import assert from 'node:assert/strict';
import {checkNewContextReadiness} from '../drafts/launcher-four-note-context-runtime-20261021/execution/readiness.mjs';
import {projectName,decision,nativeBuildId,archiveSha256,allowedPermissions,forbiddenPermissions,checkInsertApproval} from '../drafts/launcher-four-note-context-runtime-20261021/runtime/policy.mjs';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';

function fixture(){
 const now=Date.now(),at=ms=>new Date(now-ms).toISOString(),binding='a'.repeat(64),file='C:\\OFFLINE\\'+projectName+'.bwproject';
 const target={file,sha256:'b'.repeat(64)},startedAt=at(2000);
 const context={bindings:{harnessManifestSha256:binding,reviewPlanSha256:'c'.repeat(64),nodeManifestSha256:'d'.repeat(64)},
  review:{timestamp:at(4000),nativeActionsAllowed:false,approvalGranted:false,baseline:target,previousEnds:{host:'UNKNOWN',bitwig:'UNKNOWN',observedAbsentAt:at(5000)}},
  approval:{issuedAt:at(1000)}};
 const witness={source:'AGENT_COMPUTER_USE_WINDOW_OBSERVATION',decision:'PREPARED_OWN_TEST_ACTIVE_NO_PERSONAL_TABS',observedAt:at(100),harnessManifestSha256:binding,
  expectedProjectName:projectName,file,sha256:target.sha256,openActionConfirmed:true,openDialogFileValue:file,observedWindowTitle:'Bitwig Studio - '+projectName,
  observedApp:'process:C:\\Program Files\\Bitwig Studio\\bin\\BitwigStudioApp.exe',visibleProjectTabs:[projectName],personalProjectsOpen:false,ownAudioEngineInactive:true};
 const started={source:'AGENT_PROCESS_OBSERVATION_AFTER_USER_MANUAL_START',harnessManifestSha256:binding,observedAt:at(100),userConfirmedManualStart:true,pid:99991,processStartedAt:startedAt};
 const os={observedAt:at(100),processes:[{name:'BitwigStudioApp.exe',pid:99991,startedAt,windowTitle:witness.observedWindowTitle}],listeners:[{LocalPort:8876,OwningProcess:99991}]};
 return {context,witness,started,os,now};
}
test('new supplied own scope accepts explicit manual start after review, keeps old ends UNKNOWN',()=>{
 const f=fixture(),r=checkNewContextReadiness(f);assert.equal(r.bitwigPid,99991);assert.equal(f.context.review.previousEnds.host,'UNKNOWN');
 assert.equal(f.context.review.previousEnds.bitwig,'UNKNOWN');assert.equal(projectName,'MCP TEST Four Notes Context 20261021');
});
for(const [name,change]of[
 ['missing UI decision',f=>delete f.witness.decision],['personal project tab',f=>f.witness.visibleProjectTabs.push('New 1')],
 ['active audio engine',f=>f.witness.ownAudioEngineInactive=false],['wrong file',f=>f.witness.file+='other'],
 ['different dialog path',f=>f.witness.openDialogFileValue+='other'],['modified window title',f=>f.witness.observedWindowTitle+=' *'],
 ['missing manual start confirmation',f=>f.started.userConfirmedManualStart=false],['agent automatic start source',f=>f.started.source='AGENT_AUTOMATIC_START'],
 ['manual start before reviewed handoff',f=>f.started.processStartedAt=new Date(f.now-6000).toISOString()],
 ['future manual start',f=>f.started.processStartedAt=new Date(f.now+1000).toISOString()],
 ['wrong PID',f=>f.started.pid++],['old host PID reused',f=>f.os.processes.push({name:'node.exe',pid:105712})],
 ['old Bitwig PID present',f=>f.os.processes.push({name:'node.exe',pid:62112})],['second Bitwig',f=>f.os.processes.push({...f.os.processes[0],pid:99992})],
 ['wrong bridge owner',f=>f.os.listeners[0].OwningProcess++],['host port occupied',f=>f.os.listeners.push({LocalPort:8875,OwningProcess:99994})],
 ['stale OS',f=>f.os.observedAt=new Date(f.now-20001).toISOString()],['wrong active OS title',f=>f.os.processes[0].windowTitle='Bitwig Studio - New 1'],
 ['replaced process start',f=>f.os.processes[0].startedAt=new Date(f.now-3000).toISOString()],
 ['old witness',f=>f.witness.observedAt=new Date(f.now-2000).toISOString()],['wrong binding',f=>f.witness.harnessManifestSha256='f'.repeat(64)],
 ['invented regular host end',f=>f.context.review.previousEnds.host='REGULARLY_CLOSED'],['invented regular Bitwig end',f=>f.context.review.previousEnds.bitwig='REGULARLY_CLOSED'],
])test('new readiness refuses '+name,()=>{const f=fixture();change(f);assert.throws(()=>checkNewContextReadiness(f));});
test('new context decision has exact new permissions and expiry, never authorizes installation/restart',()=>{
 const f=fixture(),approval={source:'DIRECT_HUMAN_MESSAGE_CURRENT_CHAT',approved:true,decision,issuedAt:new Date(f.now).toISOString(),...f.context.bindings,nativeBuildId,archiveSha256,
  permissions:{...Object.fromEntries(allowedPermissions.map(k=>[k,true])),...Object.fromEntries(forbiddenPermissions.map(k=>[k,false]))}};
 checkInsertApproval({...f.context,approval,now:f.now});
 for(const change of[a=>a.decision='DIRECT_USER_APPROVED_MANUAL_INSTALL_FOUR_NOTE_TEST_20261021',a=>a.permissions.acceptPreviousEndsUnknown=false,
  a=>a.permissions.extensionInstallation=true,a=>a.permissions.bitwigRestart=true,a=>a.permissions.automaticBitwigStart=true,
  a=>a.harnessManifestSha256='f'.repeat(64),a=>a.issuedAt=new Date(f.now-1800001).toISOString()]){
  const a=structuredClone(approval);change(a);assert.throws(()=>checkInsertApproval({...f.context,approval:a,now:f.now}));
 }
});
test('actual new native entry and model stage refuse missing decision before effects',async()=>{
 const r=await withOfflineHostImportGuards(async()=>{
  const {runNativeFourNotes}=await import('../drafts/launcher-four-note-context-runtime-20261021/execution/run-native.mjs');
  const {runOneModelStage}=await import('../drafts/launcher-four-note-context-runtime-20261021/execution/model-one-stage.mjs');
  await assert.rejects(runNativeFourNotes('0'.repeat(64)),/FRESH_CONTEXT_FOUR_NOTE_DECISION_REQUIRED/);
  await assert.rejects(runOneModelStage({}, {}, {stage:'notes',request:{}},()=>{}));
 });assert.deepEqual(r.attempts,[]);
});
