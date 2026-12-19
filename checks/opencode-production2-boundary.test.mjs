import test from 'node:test';
import assert from 'node:assert/strict';
import { createProductionGroupBoundary, validateProductionGroupEntry } from '../scripts/opencode-production2-boundary.mjs';
import { controlledBuildId } from '../scripts/controlled-host-scope-20261019.mjs';

const now = Date.parse('2026-10-20T11:00:00Z');
function input() {
  const plan = { personalWorkReadyConfirmed: true, nativeActionsAllowed: true, userDecision: 'CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED',
    decision: 'DIRECT_USER_AUTHORIZED_SEPARATE_CC53B7_TEST_20261020', candidateBuildId: controlledBuildId,
    candidateArchiveSha256: '2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b',
    protectedProjects: ['New 1', 'all personal projects'], personalProjectActionsAllowed: false,
    controlledHostStartTarget: { expectedProjectName: 'MCP TEST OpenCode E2E 20261020', file: 'SYNTHETIC_ONLY.bwproject', sha256: 'b'.repeat(64) },
    priorHeldScope: { held: true, noFurtherNativeRequests: true, historicalUnknownPreserved: true, oldHostPid: 47188, checkpointSha256: 'c'.repeat(64), journalSha256: 'd'.repeat(64) },
    readOnlyHostHandoff:{pid:48564,knownReadOnlyComplete:true},
    previousCompletedGroup: {status:'SAVED_KNOWN_COMPLETE_NO_UNKNOWN',hostPid:22572,savedSha256:'b'.repeat(64)},
    extensionReplacementAllowed: false, globalSettingsAllowed: false,
    run: { directory: 'logs/opencode-transition-20261020/production2', bridgeJournal: 'docs/OPENCODE_PRODUCTION2_BRIDGE_20261020.ndjson' } };
  return { plan, preflight: { observedAt: '2026-10-20T10:59:59Z', bitwigProcessCount: 1, oldHostPresent: false, previousReadOnlyHostPresent:false,ownTestUiConfirmed:true,bitwigBridgeOwnerMatches:true, previousCompletedHostPresent:false, listenPorts: [], installedArchiveSha256: plan.candidateArchiveSha256, personalPreservationFileStable: true } };
}
test('new authorized closed lifecycle validates without declaring old UNKNOWN resolved', () => {
  const { plan, preflight } = input(); assert.equal(validateProductionGroupEntry(plan, preflight, now), plan.controlledHostStartTarget);
  assert.equal(plan.priorHeldScope.held, true);
});
for (const [name, mutate] of [
  ['missing fresh decision', x => { x.plan.decision = 'PENDING'; }],
  ['read-only predecessor still present', x=>{x.preflight.previousReadOnlyHostPresent=true;}],
  ['read-only predecessor not complete',x=>{x.plan.readOnlyHostHandoff.knownReadOnlyComplete=false;}],
  ['wrong bridge process',x=>{x.preflight.bitwigBridgeOwnerMatches=false;}],
  ['previous completed host still present', x => { x.preflight.previousCompletedHostPresent = true; }],
  ['previous state not confirmed', x => { x.plan.previousCompletedGroup.status = 'UNKNOWN'; }],
  ['saved file differs', x => { x.plan.previousCompletedGroup.savedSha256 = 'e'.repeat(64); }],
  ['old scope cleared', x => { x.plan.priorHeldScope.held = false; }],
  ['old journal requests allowed', x => { x.plan.priorHeldScope.noFurtherNativeRequests = false; }],
  ['personal projects allowed', x => { x.plan.personalProjectActionsAllowed = true; }],
  ['running Bitwig', x => { x.preflight.bitwigProcessCount = 2; }],
  ['old host present', x => { x.preflight.oldHostPresent = true; }],
  ['busy port', x => { x.preflight.listenPorts = [8876]; }],
  ['stale OS witness', x => { x.preflight.observedAt = '2026-10-20T10:59:00Z'; }],
  ['future OS witness', x => { x.preflight.observedAt = '2026-10-20T11:00:01Z'; }],
  ['unpreserved personal state', x => { x.preflight.personalPreservationFileStable = false; }]
]) test('new entry rejects ' + name, () => { const x = input(); mutate(x); assert.throws(() => validateProductionGroupEntry(x.plan, x.preflight, now)); });

function boundary(result = { success: true, verified: true, executed: false }) {
  const { plan } = input(), calls = [];
  const bridge = { connected: true, compatible: true, connectionGeneration: 1, scopeGeneration: 0,
    state: { buildId: controlledBuildId, projectName: plan.controlledHostStartTarget.expectedProjectName, extensionInstanceId: 'a1111111-1111-4111-8111-111111111111' },
    async call(c) { calls.push(c); return result; } };
  const error = code => Object.assign(Error(code), { code });
  return { calls, bridge, boundary: createProductionGroupBoundary({ bridge, target: plan.controlledHostStartTarget, record: async () => {}, makeError: error, makeGateError: error }) };
}
test('corrected master read passes but a pre-G0 mutation is denied without poisoning reader', async () => {
  const x = boundary();
  await x.boundary.bridge.call({ op: 'master' });
  await assert.rejects(x.boundary.bridge.call({ op: 'invoke', path: 'application', method: 'createInstrumentTrack' }), /G0_REQUIRED/);
  await x.boundary.bridge.call({ op: 'read', path: 'transport.isPlaying' }); assert.equal(x.calls.length, 2);
});
test('music admission never allows global actions, Save, delete, playback or settings', async () => {
  const x = boundary();
  x.boundary.admit({ project: x.bridge.state.projectName, buildId: controlledBuildId, extensionInstanceId: x.bridge.state.extensionInstanceId, projectRootId: 'SYNTHETIC_ROOT' });
  for (const c of [{ op: 'invoke', path: 'application', method: 'action', args: ['Save'] }, { op: 'invoke', path: 'transport', method: 'play' },
    { op: 'set', path: 'transport.isArrangerRecordEnabled', value: true }, { op: 'invoke', path: 'tracks.0', method: 'deleteObject' }, { op: 'projectSaveObservation', action: 'save' }]) {
    await assert.rejects(x.boundary.bridge.call(c), /GROUP_OPERATION_DENIED/);
  }
  assert.equal(x.calls.length, 0);
});
test('real lifecycle disconnect stops all later reads without reset', async () => {
  const x = boundary(); x.bridge.call = x.boundary.bridge.call;
  // A delegate throwing after admission is conservatively terminal.
  x.bridge.connected = false;
  await assert.rejects(x.boundary.bridge.call({ op: 'read', path: 'transport.isPlaying' }), /STALE_TARGET/);
  x.bridge.connected = true;
  await assert.rejects(x.boundary.bridge.call({ op: 'master' }), /OPENCODE_NATIVE_SCOPE_HELD/); assert.equal(x.calls.length, 0);
});
test('an actual unknown delegate result holds before any next reader', async () => {
  const x = boundary({ success: false, verified: false, executed: null, executionUnknown: true });
  await x.boundary.bridge.call({ op: 'read', path: 'transport.isPlaying' });
  await assert.rejects(x.boundary.bridge.call({ op: 'master' }), /OPENCODE_NATIVE_SCOPE_HELD/);
  assert.equal(x.calls.length, 1);
});
test('known command execution permits the semantic tool to perform independent readback', async () => {
  const x = boundary({ success: true, executed: true, verified: false, executionUnknown: false });
  x.boundary.admit({ project: x.bridge.state.projectName, buildId: controlledBuildId, extensionInstanceId: x.bridge.state.extensionInstanceId, projectRootId: 'SYNTHETIC_ROOT' });
  await x.boundary.bridge.call({ op: 'invoke', path: 'application', method: 'createInstrumentTrack' });
  await x.boundary.bridge.call({ op: 'read', path: 'tracks.itemCount' });
  assert.equal(x.calls.length, 2); assert.equal(x.boundary.status().held, false);
});
