import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createService, definitions } from '../src/server.mjs';
import { installErrorContract } from '../src/legacy/error-contract-adapter.mjs';
import { nativeScopeSafety } from '../src/legacy/native-scope-safety.mjs';
import { recordBridgeSend } from '../src/legacy/bridge-dispatch-scope.mjs';
import { createNativeScopeAdmissionRuntime } from '../src/legacy/native-scope-admission-runtime.mjs';
import { openNativeScopeQuarantineLedger } from '../src/legacy/native-scope-quarantine-ledger.mjs';

assert.ok(process.env.FULL192_INSPECT_RECEIPT_JSON, 'Set FULL192_INSPECT_RECEIPT_JSON to the fresh actual InspectReceiptTest dispatcher JSON');
const document = JSON.parse(await readFile(process.env.FULL192_INSPECT_RECEIPT_JSON, 'utf8'));
assert.equal(document.producer, 'Extension.execute+Network.emitResponse');
const hash = value => createHash('sha256').update(value).digest('hex');

test('actual inspect receipt quarantines createTrack before the invoke reaches bridge.call, and UNKNOWN survives reopen', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'full192-inspect-order-'));
  let ledger, service;
  try {
    ledger = await openNativeScopeQuarantineLedger(directory, { initialize: true, legacyProcessHold: {
      buildId: 'old-build', extensionInstanceId: '11111111-1111-4111-8111-111111111111', projectNameHash: hash('MCP TEST Previous Hold'),
      apiVersion: 25, bitwigVersion: '6.1', blockedScopeCount: 1, unidentifiedFailure: false, capacityExceeded: false, reasonCode: 'LEGACY_PROCESS_QUARANTINE',
    } });
    const order = [];
    const bridge = {
      connected: true, compatible: true, connectionGeneration: 1, scopeGeneration: 1,
      state: { buildId: 'offline-inspect-producer', extensionInstanceId: '22222222-2222-4222-8222-222222222222', projectName: document.projectName, apiVersion: 25, bitwigVersion: '6.1' },
      async call(command) {
        recordBridgeSend();
        if (command.scopeProbe === true) return structuredClone(document.scopeReceipts[command.path]);
        order.push({ op: command.op, path: command.path, method: command.method });
        if (command.op === 'read' && command.path === 'application.projectName') return structuredClone(document.projectRead);
        if (command.op === 'inspect' && command.path === 'application') return structuredClone(document.inspect);
        assert.fail('No actual invoke or other Bridge dispatch is allowed after the missing inspect execution receipt');
      },
    };
    const safety = nativeScopeSafety(bridge);
    const admission = createNativeScopeAdmissionRuntime({ bridge, ledger, nativeSafety: safety });
    service = createService(bridge, { nativeAdmission: admission, nativeSafetyOverride: safety });
    // Only inventory is supplied locally; actual create handler, service.call, admission, adapter and inspect JSON are used.
    service.listTracks = async () => { order.push({ op: 'listTracks' }); return { count: 0, bankItemCount: 1, tracks: [], master: { id: 'offline-master' } }; };
    const definition = definitions.find(item => item.name === 'bitwig_create_track');
    let handler;
    installErrorContract({ server: { setRequestHandler(_schema, callback) { handler = callback; } } }, [definition], service, { audit: async () => {}, lifecycle: {} });
    await admission.admitCurrentTestScope({ userConfirmed: true, approvalRef: 'INSPECT-ORDER-OFFLINE-QA', allowedOperations: ['bitwig_create_track'], maxDispatches: 1 });
    const response = await handler({ params: { name: 'bitwig_create_track', arguments: { type: 'instrument', name: 'TEST Offline Instrument', position: -1, confirm: true } } }, { requestId: 'offline-inspect-create-reproduction' });
    assert.deepEqual(order, [{ op: 'listTracks' }, { op: 'read', path: 'application.projectName', method: undefined }, { op: 'inspect', path: 'application', method: undefined }]);
    assert.equal(response.structuredContent.success, false);
    assert.equal(response.structuredContent.error.code, 'NATIVE_SCOPE_QUARANTINED');
    assert.equal(response.structuredContent.executed, null);
    assert.equal(response.structuredContent.executionUnknown, true);
    assert.equal(ledger.status.globalUnknown, true);
    assert.equal(ledger.status.unresolvedIntentCount, 0);
    const before = await readFile(join(directory, 'native-scope-quarantine.jsonl'));
    const events = before.toString('utf8').trimEnd().split('\n').map(line => JSON.parse(line).event);
    assert.deepEqual(events.slice(3).map(event => event.type), ['DISPATCH_INTENT', 'DISPATCH_RECEIPT', 'DISPATCH_RECEIPT', 'GLOBAL_UNKNOWN', 'TOOL_TERMINAL']);
    assert.equal(events[4].executed, true, 'the preceding project getter returned normally');
    assert.equal(events[5].executed, null, 'missing inspect execution metadata is durably unknown');
    assert.equal(events[6].reasonCode, 'RECEIPT_EXECUTION_UNKNOWN');
    assert.equal(events[7].executed, null);
    await ledger.close();
    ledger = await openNativeScopeQuarantineLedger(directory);
    assert.equal(ledger.status.globalUnknown, true);
    assert.equal(ledger.status.legacyBlockedScopeCount, 1);
    assert.deepEqual(await readFile(join(directory, 'native-scope-quarantine.jsonl')), before);
  } finally {
    service?.serial.stopAccepting();
    await service?.serial.drain();
    await ledger?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
