import test from 'node:test';
import assert from 'node:assert/strict';
import { assertControlledHostPlan, protectControlledHostBridge, controlledBuildId } from '../scripts/controlled-host-scope-20261019.mjs';
import { createService } from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import { DomainError } from '../release-candidates/note-preflight-evidence-20261010/src/core.mjs';
import { bridgeGateRejection, isBridgeGateRejection } from '../release-candidates/note-preflight-evidence-20261010/src/bridge-dispatch-scope.mjs';
const target = { expectedProjectName: 'MCP TEST Synthetic scope', file: 'SYNTHETIC_ONLY.bwproject', sha256: 'b'.repeat(64) };
const ready = () => ({ personalWorkReadyConfirmed: true, nativeActionsAllowed: true, userDecision: 'CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED', candidateBuildId: controlledBuildId, candidateArchiveSha256: '2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b', protectedProjects: ['New 1', 'all personal projects'], controlledHostStartTarget: { ...target } });
const error = (code, message) => Object.assign(new Error(message), { code });
function fixture(result = { success: true, executed: false, verified: true }) {
  let calls = 0; const records = [];
  const bridge = { connected: true, compatible: true, connectionGeneration: 1, scopeGeneration: 0, state: { projectName: target.expectedProjectName, buildId: controlledBuildId, extensionInstanceId: '10000000-0000-4000-8000-000000000001' }, async call(command) { calls++; return typeof result === 'function' ? result(command, calls) : result; } };
  protectControlledHostBridge(bridge, target, async row => { records.push(row); }, error);
  return { bridge, records, calls: () => calls };
}
test('pure target schema accepts complete synthetic readiness without opening any file', () => assert.deepEqual(assertControlledHostPlan(ready()), target));
for (const [name, mutate] of [
  ['missing readiness', p => { p.personalWorkReadyConfirmed = false; }],
  ['string readiness', p => { p.personalWorkReadyConfirmed = 'true'; }],
  ['wrong candidate', p => { p.candidateBuildId = 'c'.repeat(64); }],
  ['protected target name', p => { p.controlledHostStartTarget.expectedProjectName = 'New 1'; }],
  ['missing personal protection', p => { p.protectedProjects = []; }],
  ['missing target hash', p => { p.controlledHostStartTarget.sha256 = null; }]
]) test('reject ' + name, () => { const plan = ready(); mutate(plan); assert.throws(() => assertControlledHostPlan(plan)); });

test('stable own target receives exactly one call and an independent receipt record', async () => {
  const f = fixture(); await f.bridge.call({ op: 'read', path: 'owned.value' });
  assert.equal(f.calls(), 1); assert.equal(f.records.length, 1); assert.equal(f.records[0].ownScopeAfter, true);
});
for (const [name, mutate] of [
  ['other project', s => { s.projectName = 'PERSONAL_PROJECT_VALUE_MUST_NOT_BE_LOGGED'; }],
  ['other build', s => { s.buildId = 'd'.repeat(64); }],
  ['missing instance', s => { s.extensionInstanceId = null; }]
]) test(name + ' rejects before the bridge and records no personal metadata', async () => {
  const f = fixture(); mutate(f.bridge.state);
  await assert.rejects(f.bridge.call({ op: 'read' }), { code: 'STALE_TARGET' });
  assert.equal(f.calls(), 0); assert.deepEqual(f.records, []);
});
test('instance switch holds subsequent calls even if the original instance returns', async () => {
  const f = fixture(); await f.bridge.call({ op: 'read' });
  const original = f.bridge.state.extensionInstanceId;
  f.bridge.state.extensionInstanceId = '20000000-0000-4000-8000-000000000001';
  await assert.rejects(f.bridge.call({ op: 'read' }), { code: 'STALE_TARGET' });
  f.bridge.state.extensionInstanceId = original;
  await assert.rejects(f.bridge.call({ op: 'read' }), { code: 'STALE_TARGET' });
  assert.equal(f.calls(), 1);
});
for (const flag of ['executionUnknown', 'guardExecutionUnknown']) test(flag + ' is retained and forbids the next call', async () => {
  const f = fixture({ success: false, executed: null, [flag]: true });
  const result = await f.bridge.call({ op: 'invoke' }); assert.equal(result[flag], true);
  await assert.rejects(f.bridge.call({ op: 'read' }), { code: 'STALE_TARGET' });
  assert.equal(f.calls(), 1); assert.equal(f.records[0].result[flag], true);
});
test('known unsupported nonexecution does not prevent collection of another known read result', async () => {
  const f = fixture({ success: false, verified: false, executed: false, executionUnknown: false, error: { code: 'UNSUPPORTED' } });
  await f.bridge.call({ op: 'read' }); await f.bridge.call({ op: 'read' }); assert.equal(f.calls(), 2);
});
test('scope loss after dispatch omits any result from the other project and holds the boundary', async () => {
  let calls = 0; const records = [];
  const bridge = { connected: true, compatible: true, connectionGeneration: 1, scopeGeneration: 0, state: { projectName: target.expectedProjectName, buildId: controlledBuildId, extensionInstanceId: '10000000-0000-4000-8000-000000000001' }, async call() { calls++; bridge.state.projectName = 'PERSONAL_NAME_MUST_NOT_BE_LOGGED'; return { success: true, value: 'PERSONAL_CONTENT_MUST_NOT_BE_LOGGED' }; } };
  protectControlledHostBridge(bridge, target, async row => records.push(row), error);
  await assert.rejects(bridge.call({ op: 'read' }), { code: 'EXECUTION_UNKNOWN' });
  assert.equal(records[0].resultOmittedAfterScopeChange, true);
  assert.equal(JSON.stringify(records).includes('PERSONAL_'), false);
  await assert.rejects(bridge.call({ op: 'read' }), { code: 'STALE_TARGET' }); assert.equal(calls, 1);
});
test('receipt storage failure holds after exactly one dispatched operation', async () => {
  let calls = 0; const bridge = { connected: true, compatible: true, connectionGeneration: 1, scopeGeneration: 0, state: { projectName: target.expectedProjectName, buildId: controlledBuildId, extensionInstanceId: '10000000-0000-4000-8000-000000000001' }, async call() { calls++; return { success: true }; } };
  protectControlledHostBridge(bridge, target, async () => { throw Error('synthetic journal failure'); }, error);
  await assert.rejects(bridge.call({ op: 'invoke' }), { code: 'EXECUTION_UNKNOWN' });
  await assert.rejects(bridge.call({ op: 'read' }), { code: 'STALE_TARGET' }); assert.equal(calls, 1);
});
test('actual service retains pre-dispatch rejection instead of inventing a native unknown effect', async () => {
  let calls = 0;
  const bridge = { connected: true, compatible: true, connectionGeneration: 1, scopeGeneration: 0, state: { projectName: 'New 1', buildId: controlledBuildId, extensionInstanceId: '10000000-0000-4000-8000-000000000001' }, async call() { calls++; assert.fail('Protected project must not enter bridge'); } };
  protectControlledHostBridge(bridge, target, async () => assert.fail('No dispatched receipt exists'), (code, message) => new DomainError(code, message), bridgeGateRejection);
  const service = createService(bridge);
  await assert.rejects(service.call({ op: 'read', path: 'application.projectName' }), failure => failure.code === 'STALE_TARGET' && isBridgeGateRejection(failure));
  assert.equal(service.nativeSafety.status.quarantined, false, 'Known nonexecution is distinct from native uncertainty.');
  await assert.rejects(service.call({ op: 'read' }), failure => failure.code === 'STALE_TARGET' && isBridgeGateRejection(failure));
  assert.equal(calls, 0);
});
test('same-instance reconnect cannot reuse a previous connection generation', async () => {
  const f = fixture(); await f.bridge.call({ op: 'read' });
  f.bridge.connectionGeneration++;
  await assert.rejects(f.bridge.call({ op: 'read' }), { code: 'STALE_TARGET' });
  assert.equal(f.calls(), 1);
});
test('passive project away-and-back epoch change rejects before the next native call', async () => {
  const f = fixture(); await f.bridge.call({ op: 'read' });
  f.bridge.scopeGeneration += 2; // Final name/build/UUID are unchanged.
  await assert.rejects(f.bridge.call({ op: 'read' }), { code: 'STALE_TARGET' });
  assert.equal(f.calls(), 1);
});
test('scope epoch change during a received call does not yield an accepted own receipt', async () => {
  let f;
  f = fixture(() => { f.bridge.scopeGeneration++; return { success: true, executed: false, verified: true }; });
  await assert.rejects(f.bridge.call({ op: 'read' }), { code: 'EXECUTION_UNKNOWN' });
  assert.equal(f.records[0].resultOmittedAfterScopeChange, true);
  await assert.rejects(f.bridge.call({ op: 'read' }), { code: 'STALE_TARGET' }); assert.equal(f.calls(), 1);
});
const rootPath = 'project.getRootTrackGroup.channelId';
const rootReceipt = (value, revision) => ({ success: true, verified: true, executed: true, executionUnknown: false, value, observedRevision: revision });
for (const [name, second] of [
  ['different root with identical project name and epochs', rootReceipt('other-root', 1)],
  ['same-text root after revision change', rootReceipt('own-root', 3)]
]) test(name + ' stops on requested root read without any extra read', async () => {
  const f = fixture((_command, count) => count === 1 ? rootReceipt('own-root', 1) : second);
  await f.bridge.call({ op: 'read', path: rootPath });
  await assert.rejects(f.bridge.call({ op: 'read', path: rootPath }), { code: 'EXECUTION_UNKNOWN' });
  assert.equal(f.records[1].resultOmittedAfterScopeChange, true);
  await assert.rejects(f.bridge.call({ op: 'invoke' }), { code: 'STALE_TARGET' }); assert.equal(f.calls(), 2);
});
test('a requested root sample without positive observation revision is not an identity anchor', async () => {
  const f = fixture(rootReceipt('own-root', 0));
  await assert.rejects(f.bridge.call({ op: 'read', path: rootPath }), { code: 'EXECUTION_UNKNOWN' });
  await assert.rejects(f.bridge.call({ op: 'read' }), { code: 'STALE_TARGET' }); assert.equal(f.calls(), 1);
});
test('stable root samples preserve requested reads and add no implicit native operation', async () => {
  const f = fixture(rootReceipt('own-root', 1));
  for (let i = 0; i < 2; i++) {
    const result = await f.bridge.call({ op: 'read', path: rootPath });
    assert.equal(result.value, 'own-root'); assert.equal(result.observedRevision, 1);
  }
  assert.equal(f.calls(), 2); assert.equal(f.records.length, 2);
});
test('missing connection epoch cannot silently become a known current connection', async () => {
  const f = fixture(); delete f.bridge.connectionGeneration;
  await assert.rejects(f.bridge.call({ op: 'read' }), { code: 'STALE_TARGET' }); assert.equal(f.calls(), 0);
});
test('fresh project name mismatch overrides a matching but stale heartbeat name', async () => {
  const f = fixture(rootReceipt('PERSONAL_NAME_MUST_NOT_BE_LOGGED', 1));
  await assert.rejects(f.bridge.call({ op: 'read', path: 'application.projectName' }), { code: 'EXECUTION_UNKNOWN' });
  assert.equal(JSON.stringify(f.records).includes('PERSONAL_'), false);
  await assert.rejects(f.bridge.call({ op: 'invoke' }), { code: 'STALE_TARGET' }); assert.equal(f.calls(), 1);
});
test('same-text project name after observation revision change cannot rebind identity', async () => {
  const f = fixture((_command, count) => rootReceipt(target.expectedProjectName, count));
  await f.bridge.call({ op: 'read', path: 'application.projectName' });
  await assert.rejects(f.bridge.call({ op: 'read', path: 'application.projectName' }), { code: 'EXECUTION_UNKNOWN' });
  await assert.rejects(f.bridge.call({ op: 'invoke' }), { code: 'STALE_TARGET' }); assert.equal(f.calls(), 2);
});
test('explicit root nonexistence holds before any subsequent write', async () => {
  const f = fixture({ success: true, executed: true, verified: true, value: false });
  await assert.rejects(f.bridge.call({ op: 'read', path: 'project.getRootTrackGroup.exists' }), { code: 'EXECUTION_UNKNOWN' });
  await assert.rejects(f.bridge.call({ op: 'invoke' }), { code: 'STALE_TARGET' }); assert.equal(f.calls(), 1);
});
test('stable explicit root name and existence reads retain all three requested samples without adding a read', async () => {
  const f = fixture(command => command.path === rootPath ? rootReceipt('own-root', 1) : command.path === 'application.projectName' ? rootReceipt(target.expectedProjectName, 1) : { success: true, executed: true, verified: true, value: true });
  for (const path of [rootPath, 'application.projectName', 'project.getRootTrackGroup.exists']) await f.bridge.call({ op: 'read', path });
  assert.equal(f.calls(), 3); assert.equal(f.records.length, 3);
});
