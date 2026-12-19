import test from 'node:test';
import assert from 'node:assert/strict';
import { validateReopenV2Readiness, reopenV2RequiredSources } from '../scripts/cc53b7-reopen-v2-readiness-20261019.mjs';
const now = Date.parse('2026-10-19T13:00:00Z');
function input() {
  const target={expectedProjectName:'MCP TEST Synthetic V2 readiness',file:'C:\\OWN_TEST_SYNTHETIC_ONLY.bwproject',sha256:'b'.repeat(64)};
  const host={status:'OWN_PROCESS_LISTENER_HTTP_BUILD_VERIFIED_NATIVE_G0_PENDING',identityAndHttpVerified:true,
    candidateBuildId:'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',pid:12345,processStartedAt:'2026-10-19T12:00:00Z'};
  const plan={mode:'EXPLICIT_NEW_READ_ONLY_HOST_AFTER_OWN_SAVED_REOPEN',personalWorkReadyConfirmed:true,nativeActionsAllowed:true,
    userDecision:'CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED',candidateBuildId:host.candidateBuildId,
    candidateArchiveSha256:'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b',protectedProjects:['New 1','all personal projects'],
    controlledHostStartTarget:target,sources:reopenV2RequiredSources.map(path=>({path,sha256:'c'.repeat(64)})),currentHostReceipt:host,
    uiOpenWitness:{source:'AGENT_COMPUTER_USE_WINDOW_OBSERVATION',decision:'PREPARED_OWN_TEST_ACTIVE_NO_PERSONAL_TABS',observedAt:'2026-10-19T12:59:00Z',
      openDialogFileValue:target.file,openActionConfirmed:true,observedWindowTitle:'Bitwig Studio - '+target.expectedProjectName,
      observedApp:'process:C:\\Program Files\\Bitwig Studio\\bin\\BitwigStudioApp.exe',visibleProjectTabs:[target.expectedProjectName],
      personalProjectsOpen:false,expectedProjectName:target.expectedProjectName,file:target.file,sha256:target.sha256,hostPid:host.pid,hostStartedAt:host.processStartedAt}};
  return {plan,checkpoint:{currentScopeHeld:false,nativeActionsAllowedByCurrentDecision:true,candidateBuildId:host.candidateBuildId}};
}
test('complete synthetic readiness returns no native acceptance or new permission',()=>{
  const {plan,checkpoint}=input(),r=validateReopenV2Readiness(plan,checkpoint,now);
  assert.equal(r.nativeG0Passed,false);assert.equal(r.nativePermissionGrantedByThisFunction,false);assert.equal(r.providerCalls,0);assert.equal(r.processActions,0);
});
test('existing direct-human exact-file witness stays distinct and supported without inventing agent observation',()=>{
  const {plan,checkpoint}=input();
  plan.uiOpenWitness.source='DIRECT_HUMAN_MESSAGE_IN_CURRENT_CHAT';plan.uiOpenWitness.decision='ONLY_PREPARED_OWN_TEST_OPEN';
  const r=validateReopenV2Readiness(plan,checkpoint,now);
  assert.equal(r.humanReportedOwnFile,true);assert.equal(r.agentObservedOwnFile,false);assert.equal(r.nativeG0Passed,false);
});
for(const [name,mutate] of [
  ['held scope',x=>{x.checkpoint.currentScopeHeld=true;}],
  ['missing scope resolution state',x=>{delete x.checkpoint.currentScopeHeld;}],
  ['missing current authority',x=>{x.checkpoint.nativeActionsAllowedByCurrentDecision=false;}],
  ['wrong current build',x=>{x.checkpoint.candidateBuildId='d'.repeat(64);}],
  ['missing manifest',x=>{delete x.plan.sources;}],
  ['empty manifest',x=>{x.plan.sources=[];}],
  ['omitted policy source',x=>{x.plan.sources.splice(1,1);}],
  ['duplicate source',x=>{x.plan.sources[1]={...x.plan.sources[0]};}],
  ['invalid digest',x=>{x.plan.sources[0].sha256='not-a-digest';}],
  ['path outside declared source set',x=>{x.plan.sources[0].path='../personal';}],
  ['future UI observation',x=>{x.plan.uiOpenWitness.observedAt='2026-10-19T13:01:00Z';}],
  ['expired UI observation',x=>{x.plan.uiOpenWitness.observedAt='2026-10-19T12:29:59Z';}],
  ['personal tab',x=>{x.plan.uiOpenWitness.visibleProjectTabs.push('New 1');}],
  ['personal projects open',x=>{x.plan.uiOpenWitness.personalProjectsOpen=true;}],
  ['wrong exact dialog path',x=>{x.plan.uiOpenWitness.openDialogFileValue='C:\\other.bwproject';}],
  ['unconfirmed Open',x=>{x.plan.uiOpenWitness.openActionConfirmed=false;}],
  ['wrong window',x=>{x.plan.uiOpenWitness.observedWindowTitle='Bitwig Studio - New 1';}],
  ['wrong app',x=>{x.plan.uiOpenWitness.observedApp='process:C:\\other.exe';}],
  ['wrong host pid',x=>{x.plan.uiOpenWitness.hostPid++;}],
  ['missing human TEST readiness',x=>{x.plan.personalWorkReadyConfirmed=false;}],
  ['wrong candidate archive',x=>{x.plan.candidateArchiveSha256='d'.repeat(64);}],
  ['different mode',x=>{x.plan.mode='WRITE_ALL_TOOLS';}]
])test('reject '+name+' before any runtime effect',()=>{const x=input();mutate(x);assert.throws(()=>validateReopenV2Readiness(x.plan,x.checkpoint,now));});
