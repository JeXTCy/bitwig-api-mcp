import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNativeScopeAdmissionRuntime } from '../src/legacy/native-scope-admission-runtime.mjs';
import { openNativeScopeQuarantineLedger } from '../src/legacy/native-scope-quarantine-ledger.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const fixturePath = process.env.FULL192_SCOPE_RECEIPT_JSON;
assert.ok(fixturePath, 'Set FULL192_SCOPE_RECEIPT_JSON to the new JSON emitted by ScopeProbeReceiptTest; handwritten receipts are not accepted as a substitute');
const document = JSON.parse(await readFile(fixturePath, 'utf8'));
assert.equal(document.schemaVersion, 1);
assert.equal(document.producer, 'Graph.scopeProbeValue+CommandEvidence.withReceipt');
assert.deepEqual(Object.keys(document.receipts), ['project.getRootTrackGroup.channelId', 'application.projectName']);

async function withRuntime(mutateReceipt, run) {
  const directory = await mkdtemp(join(tmpdir(), 'full192-java-receipt-'));
  let ledger;
  try {
    ledger = await openNativeScopeQuarantineLedger(directory, { initialize: true, legacyProcessHold: {
      buildId: 'old-offline-build', extensionInstanceId: '11111111-1111-4111-8111-111111111111', projectNameHash: hash('MCP TEST Old Java Receipt'),
      apiVersion: 25, bitwigVersion: '6.1', blockedScopeCount: 1, unidentifiedFailure: false, capacityExceeded: false, reasonCode: 'LEGACY_PROCESS_QUARANTINE',
    } });
    const calls = [];
    const bridge = {
      connected: true, compatible: true, connectionGeneration: 1, scopeGeneration: 1,
      state: { buildId: 'java-receipt-offline-build', extensionInstanceId: '22222222-2222-4222-8222-222222222222', projectName: document.projectName, apiVersion: 25, bitwigVersion: '6.1' },
      async call(command) {
        calls.push(structuredClone(command));
        assert.equal(command.op, 'read', 'production receipt regression must never dispatch a mutation');
        assert.equal(command.scopeProbe, true, 'admission must explicitly request the dedicated single-getter scope route');
        const receipt = structuredClone(document.receipts[command.path]);
        assert.ok(receipt, 'only the exact Java-emitted scope getter paths are allowed');
        mutateReceipt?.(receipt);
        return receipt;
      },
    };
    await run({ runtime: createNativeScopeAdmissionRuntime({ bridge, ledger }), ledger, calls });
  } finally { await ledger?.close(); await rm(directory, { recursive: true, force: true }); }
}

test('production Java getter receipts pass the real repeated scope probe and exact TEST admission', async () => withRuntime(null, async ({ runtime, ledger, calls }) => {
  const probe = await runtime.probeScope();
  assert.equal(probe.verified, true);
  assert.equal(probe.scope.projectNameHash, hash(document.projectName));
  assert.equal(probe.scope.rootIdHash, hash(document.rootId.toLowerCase()));
  assert.deepEqual(calls.map(command => command.path), ['project.getRootTrackGroup.channelId', 'application.projectName', 'project.getRootTrackGroup.channelId']);
  assert.equal(ledger.status.sequence, 2, 'probe itself does not alter the durable history');
  await runtime.admitCurrentTestScope({ userConfirmed: true, approvalRef: 'JAVA-PRODUCTION-RECEIPT-OFFLINE-QA', allowedOperations: ['bitwig_get_parameter'], maxDispatches: 1 });
  assert.equal(ledger.isScopeAllowed(probe.scope, 'bitwig_get_parameter'), true);
  assert.equal(ledger.status.legacyBlockedScopeCount, 1);
  assert.equal(ledger.isLegacyObservedProjectNameHashBlocked(hash('MCP TEST Old Java Receipt')), true);
}));

for (const [name, mutate] of [
  ['invented getter parentheses', r => { r.nativeCallEvidence.effects[0].apiCall += '()'; }],
  ['missing getter return', r => { r.nativeCallEvidence.effects[0].returned = false; }],
  ['untracked mutation', r => { r.nativeCallEvidence.untrackedMutationPossible = true; }],
  ['additional effect', r => { r.nativeCallEvidence.effects.push(structuredClone(r.nativeCallEvidence.effects[0])); }],
]) {
  test(`production receipt with ${name} fails closed before admission`, async () => withRuntime(mutate, async ({ runtime, ledger, calls }) => {
    await assert.rejects(runtime.probeScope(), { code: 'NATIVE_SCOPE_UNVERIFIED' });
    assert.equal(calls.length, 1);
    assert.equal(ledger.status.sequence, 2);
    assert.equal(ledger.status.activeTestAdmissionCount, 0);
  }));
}
