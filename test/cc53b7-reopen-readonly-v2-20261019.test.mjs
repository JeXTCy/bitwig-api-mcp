import test from 'node:test';
import assert from 'node:assert/strict';
import { protectReopenReadOnlyBridge } from '../scripts/cc53b7-reopen-readonly-policy-v2-20261019.mjs';
import { controlledBuildId } from '../scripts/controlled-host-scope-20261019.mjs';
import { createService } from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import { DomainError } from '../release-candidates/note-preflight-evidence-20261010/src/core.mjs';
import { bridgeGateRejection, isBridgeGateRejection } from '../release-candidates/note-preflight-evidence-20261010/src/bridge-dispatch-scope.mjs';
const target = { expectedProjectName: 'MCP TEST Offline readonly regression' };
function fixture(result = { success: true, verified: true, executed: false, executionUnknown: false, value: true }) {
  const records = []; let calls = 0;
  const bridge = { connected: true, compatible: true, connectionGeneration: 1, scopeGeneration: 0,
    state: { projectName: target.expectedProjectName, buildId: controlledBuildId, extensionInstanceId: '10000000-0000-4000-8000-000000000001' },
    async call() { calls++; return structuredClone(result); } };
  protectReopenReadOnlyBridge(bridge, target, async r => records.push(r), (c,m)=>new DomainError(c,m), bridgeGateRejection);
  return { bridge, service: createService(bridge), records, calls:()=>calls };
}
test('actual Service master read used by track resolution reaches the native reader once', async () => {
  const f = fixture(); await f.service.call({ op: 'master' }); assert.equal(f.calls(),1); assert.equal(f.records.length,1);
});
test('denied mutation stays before scope wrapper and cannot poison later known reader', async () => {
  const f = fixture();
  await assert.rejects(f.service.call({ op: 'set', path: 'protected', value: true }), e=>isBridgeGateRejection(e));
  assert.equal(f.calls(),0); assert.equal(f.records.length,0); assert.equal(f.service.nativeSafety.status.quarantined,false);
  await f.service.call({op:'read',path:'own.value'}); assert.equal(f.calls(),1);
});
test('notes navigation is denied before any native effect and later reader remains usable', async () => {
  const f=fixture(); await assert.rejects(f.service.call({op:'notes',cursor:'selection',navigate:{method:'scrollToStep',args:[0]}}),e=>isBridgeGateRejection(e));
  assert.equal(f.calls(),0); assert.equal(f.records.length,0); await f.service.call({op:'read',path:'own.value'}); assert.equal(f.calls(),1);
});
test('real lifecycle change still holds and returning old epoch cannot reset it', async () => {
  const f=fixture(); await f.bridge.call({op:'read'}); f.bridge.scopeGeneration++;
  await assert.rejects(f.bridge.call({op:'read'}),{code:'STALE_TARGET'}); f.bridge.scopeGeneration--;
  await assert.rejects(f.bridge.call({op:'read'}),{code:'STALE_TARGET'}); assert.equal(f.calls(),1);
});
test('real unknown receipt still holds without another native read', async () => {
  const f=fixture({success:false,verified:false,executed:null,executionUnknown:true}); const r=await f.bridge.call({op:'read'}); assert.equal(r.executionUnknown,true);
  await assert.rejects(f.bridge.call({op:'read'}),{code:'STALE_TARGET'}); assert.equal(f.calls(),1); assert.equal(f.records[0].result.executionUnknown,true);
});
test('personal project never reaches native reader or receipt content', async () => {
  const f=fixture(); f.bridge.state.projectName='PERSONAL_MUST_NOT_LEAK'; await assert.rejects(f.service.call({op:'master'}),e=>isBridgeGateRejection(e));
  assert.equal(f.calls(),0); assert.equal(f.records.length,0);
});
