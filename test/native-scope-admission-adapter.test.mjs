import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createService, definitions } from '../src/server.mjs';
import { installErrorContract } from '../src/legacy/error-contract-adapter.mjs';
import { nativeScopeSafety } from '../src/legacy/native-scope-safety.mjs';
import { createNativeScopeAdmissionRuntime } from '../src/legacy/native-scope-admission-runtime.mjs';
import { openNativeScopeQuarantineLedger } from '../src/legacy/native-scope-quarantine-ledger.mjs';

const hash = value => createHash('sha256').update(value, 'utf8').digest('hex');
const OLD_INSTANCE = '11111111-1111-4111-8111-111111111111';
const TEST_INSTANCE = '22222222-2222-4222-8222-222222222222';
const ROOT_ID = '33333333-3333-4333-8333-333333333333';

function scopeGetterReceipt(command, projectName) {
  const value = command.path === 'application.projectName' ? projectName : ROOT_ID;
  return {
    success: true,
    verified: true,
    executed: true,
    executionUnknown: false,
    executionScope: 'requested_public_getter_only',
    enteredApiCalls: 1,
    returnedApiCalls: 1,
    nativeCallEvidence: {
      available: true,
      coverage: 'instrumented_public_api_calls_only',
      entered: 1,
      returned: 1,
      effectsTruncated: false,
      untrackedMutationPossible: false,
      effects: [{ target: command.path, apiCall: 'StringValue.get', returned: true }],
    },
    value,
    observedRevision: command.path === 'application.projectName' ? 4 : 9,
  };
}

test('public MCP adapter carries a persistent intent through service.call and terminal receipt', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'native-admission-adapter-'));
  const ledger = await openNativeScopeQuarantineLedger(directory, {
    initialize: true,
    legacyProcessHold: {
      buildId: 'old-build',
      extensionInstanceId: OLD_INSTANCE,
      projectNameHash: hash('MCP TEST Old'),
      apiVersion: 25,
      bitwigVersion: '6.1',
      blockedScopeCount: 1,
      unidentifiedFailure: false,
      capacityExceeded: false,
      reasonCode: 'LEGACY_PROCESS_QUARANTINE',
    },
  });
  const bridgeCalls = [];
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 2,
    scopeGeneration: 3,
    state: {
      buildId: 'fresh-build',
      extensionInstanceId: TEST_INSTANCE,
      projectName: 'MCP TEST Adapter Scope',
      apiVersion: 25,
      bitwigVersion: '6.1',
    },
    async call(command) {
      bridgeCalls.push(structuredClone(command));
      if (command.path === 'project.getRootTrackGroup.channelId' || command.path === 'application.projectName') {
        return scopeGetterReceipt(command, this.state.projectName);
      }
      return { success: true, verified: true, executed: false, value: 0.375, observedRevision: 18, context: 'fresh-parameter-read' };
    },
  };
  const nativeSafety = nativeScopeSafety(bridge);
  const nativeAdmission = createNativeScopeAdmissionRuntime({ bridge, ledger, nativeSafety });
  const service = createService(bridge, { nativeAdmission, nativeSafetyOverride: nativeSafety });
  let handler;
  const definition = {
    name: 'bitwig_get_parameter',
    schema: {},
    strictInput: true,
    readOnly: true,
    handler: async currentService => {
      const receipt = await currentService.call({ op: 'read', path: 'device.remoteControl.value', mode: 'normalized' });
      return { success: true, verified: receipt.verified, executed: false, value: receipt.value };
    },
  };
  installErrorContract({ server: { setRequestHandler(_schema, callback) { handler = callback; } } }, [definition], service, { audit: async () => {}, lifecycle: {} });
  try {
    await nativeAdmission.admitCurrentTestScope({ userConfirmed: true, approvalRef: 'ADAPTER-TEST-APPROVAL', allowedOperations: ['bitwig_get_parameter'], maxDispatches: 1 });
    const response = await handler({ params: { name: definition.name, arguments: {} } }, { requestId: 'adapter-test-request' });
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.value, 0.375);
    assert.equal(bridgeCalls.length, 7, 'three admission reads, three dispatch-binding reads, and one admitted parameter read');
    assert.equal(ledger.status.unresolvedIntentCount, 0);
    assert.equal(ledger.status.globalUnknown, false);
    assert.equal(nativeSafety.status.quarantined, false);
  } finally {
    service.serial.stopAccepting();
    await service.serial.drain();
    await ledger.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('bitwig_get_notes scrollToKey known-unverified receipt stays distinct from UNKNOWN and quarantines the scope', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'native-admission-notes-navigation-'));
  const projectName = 'MCP TEST Notes Navigation';
  const ledger = await openNativeScopeQuarantineLedger(directory, {
    initialize: true,
    legacyProcessHold: {
      buildId: 'old-build',
      extensionInstanceId: OLD_INSTANCE,
      projectNameHash: hash('MCP TEST Old'),
      apiVersion: 25,
      bitwigVersion: '6.1',
      blockedScopeCount: 1,
      unidentifiedFailure: false,
      capacityExceeded: false,
      reasonCode: 'LEGACY_PROCESS_QUARANTINE',
    },
  });
  const bridgeCalls = [];
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 5,
    scopeGeneration: 8,
    state: {
      buildId: 'fresh-build',
      extensionInstanceId: TEST_INSTANCE,
      projectName,
      apiVersion: 25,
      bitwigVersion: '6.1',
    },
    async call(command) {
      bridgeCalls.push(structuredClone(command));
      if (command.op === 'read') return scopeGetterReceipt(command, projectName);
      if (command.op === 'notes') {
        return {
          success: false,
          verified: false,
          executed: true,
          executionUnknown: false,
          state: 'COMMAND_EXECUTED',
          noAutomaticRetry: true,
          data: { notesReadbackVerified: true, absoluteCoordinatesVerified: false, keyOriginIndependentlyRead: false },
          error: { code: 'VERIFICATION_UNAVAILABLE', message: 'Absolute note-grid origin has no independent API-25 getter.' },
        };
      }
      assert.fail('unexpected Bridge operation: ' + command.op);
    },
  };
  const nativeSafety = nativeScopeSafety(bridge);
  const nativeAdmission = createNativeScopeAdmissionRuntime({ bridge, ledger, nativeSafety });
  const service = createService(bridge, { nativeAdmission, nativeSafetyOverride: nativeSafety });
  const definition = definitions.find(item => item.name === 'bitwig_get_notes');
  assert.ok(definition);
  assert.equal(definition.readOnly, false, 'navigation must not be reclassified as a pure read');
  let handler;
  installErrorContract({ server: { setRequestHandler(_schema, callback) { handler = callback; } } }, [definition], service, { audit: async () => {}, lifecycle: {} });
  try {
    await nativeAdmission.admitCurrentTestScope({
      userConfirmed: true,
      approvalRef: 'NOTES-NAVIGATION-TEST-APPROVAL',
      allowedOperations: ['bitwig_get_notes'],
      maxDispatches: 1,
    });
    const response = await handler({
      params: {
        name: 'bitwig_get_notes',
        arguments: {
          cursor: 'track',
          channel: 0,
          context: 'fresh-note-grid-context',
          cells: [{ step: 0, pitch: 0 }],
          navigate: { method: 'scrollToKey', args: [42] },
        },
      },
    }, { requestId: 'known-unverified-scroll-request' });
    const result = response.structuredContent;

    assert.equal(result.success, false);
    assert.equal(result.verified, false);
    assert.equal(result.state, 'COMMAND_EXECUTED');
    assert.equal(result.executed, true);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.noAutomaticRetry, true);
    assert.equal(result.error.code, 'VERIFICATION_UNAVAILABLE');
    assert.deepEqual(bridgeCalls.filter(command => command.op === 'notes').map(command => command.navigate), [
      { method: 'scrollToKey', args: [42] },
    ]);
    assert.equal(ledger.status.globalUnknown, false);
    assert.equal(ledger.status.unresolvedIntentCount, 0);
    assert.equal(ledger.status.quarantinedScopeCount, 1);
    assert.equal(ledger.isScopeAllowed(nativeAdmission.latestProbe.scope, 'bitwig_get_notes'), false);
    assert.equal(nativeSafety.status.quarantined, true);

    const callCount = bridgeCalls.length;
    await assert.rejects(nativeAdmission.probeScope(), error => error.code === 'NATIVE_SCOPE_QUARANTINED');
    assert.equal(bridgeCalls.length, callCount, 'quarantine must block later probe RPCs without retrying navigation');
  } finally {
    service.serial.stopAccepting();
    await service.serial.drain();
    await ledger.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('bitwig_get_notes without navigation keeps its read-only sample outcome outside the quarantine path', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'native-admission-notes-read-'));
  const projectName = 'MCP TEST Notes Read';
  const ledger = await openNativeScopeQuarantineLedger(directory, {
    initialize: true,
    legacyProcessHold: {
      buildId: 'old-build',
      extensionInstanceId: OLD_INSTANCE,
      projectNameHash: hash('MCP TEST Old'),
      apiVersion: 25,
      bitwigVersion: '6.1',
      blockedScopeCount: 1,
      unidentifiedFailure: false,
      capacityExceeded: false,
      reasonCode: 'LEGACY_PROCESS_QUARANTINE',
    },
  });
  const bridgeCalls = [];
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 6,
    scopeGeneration: 9,
    state: {
      buildId: 'fresh-build',
      extensionInstanceId: TEST_INSTANCE,
      projectName,
      apiVersion: 25,
      bitwigVersion: '6.1',
    },
    async call(command) {
      bridgeCalls.push(structuredClone(command));
      if (command.op === 'read') return scopeGetterReceipt(command, projectName);
      if (command.op === 'notes') {
        return {
          success: true,
          verified: false,
          executed: false,
          executionUnknown: false,
          state: 'SAMPLED_CURSOR_STATE_READ',
          data: { samplesConsistent: true, notesReadbackVerified: false, clipIdentityVerified: false },
        };
      }
      assert.fail('unexpected Bridge operation: ' + command.op);
    },
  };
  const nativeSafety = nativeScopeSafety(bridge);
  const nativeAdmission = createNativeScopeAdmissionRuntime({ bridge, ledger, nativeSafety });
  const service = createService(bridge, { nativeAdmission, nativeSafetyOverride: nativeSafety });
  const definition = definitions.find(item => item.name === 'bitwig_get_notes');
  let handler;
  installErrorContract({ server: { setRequestHandler(_schema, callback) { handler = callback; } } }, [definition], service, { audit: async () => {}, lifecycle: {} });
  try {
    await nativeAdmission.admitCurrentTestScope({
      userConfirmed: true,
      approvalRef: 'NOTES-READ-TEST-APPROVAL',
      allowedOperations: ['bitwig_get_notes'],
      maxDispatches: 1,
    });
    const response = await handler({
      params: {
        name: 'bitwig_get_notes',
        arguments: { cursor: 'arranger', channel: 0, cells: [{ step: 0, pitch: 0 }] },
      },
    }, { requestId: 'non-navigation-note-read-request' });
    const result = response.structuredContent;

    assert.equal(definition.readOnly, false, 'the public tool remains non-read-only because navigation is optional');
    assert.equal(result.success, true);
    assert.equal(result.verified, false, 'sampled arranger data does not claim clip identity');
    assert.equal(result.executed, false);
    assert.equal(result.executionUnknown, false);
    assert.equal(nativeSafety.status.quarantined, false);
    assert.equal(ledger.status.quarantinedScopeCount, 0);
    assert.equal(ledger.status.globalUnknown, false);
    assert.equal(bridgeCalls.filter(command => command.op === 'notes').length, 1);
  } finally {
    service.serial.stopAccepting();
    await service.serial.drain();
    await ledger.close();
    await rm(directory, { recursive: true, force: true });
  }
});
