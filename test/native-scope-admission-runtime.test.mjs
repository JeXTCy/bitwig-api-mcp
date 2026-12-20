import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNativeScopeAdmissionRuntime } from '../src/legacy/native-scope-admission-runtime.mjs';
import { openNativeScopeQuarantineLedger } from '../src/legacy/native-scope-quarantine-ledger.mjs';

const hash = value => createHash('sha256').update(value, 'utf8').digest('hex');
const OLD_INSTANCE = '11111111-1111-4111-8111-111111111111';
const TEST_INSTANCE = '22222222-2222-4222-8222-222222222222';
const ROOT_ID = '33333333-3333-4333-8333-333333333333';

async function fixture({ projectName = 'MCP TEST Fresh Scope' } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'native-admission-runtime-'));
  const ledger = await openNativeScopeQuarantineLedger(directory, {
    initialize: true,
    legacyProcessHold: {
      buildId: 'old-build',
      extensionInstanceId: OLD_INSTANCE,
      projectNameHash: hash('MCP TEST Legacy Scope'),
      apiVersion: 25,
      bitwigVersion: '6.1',
      blockedScopeCount: 1,
      unidentifiedFailure: false,
      capacityExceeded: false,
      reasonCode: 'LEGACY_PROCESS_QUARANTINE',
    },
  });
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 4,
    scopeGeneration: 7,
    state: {
      buildId: 'fresh-build',
      extensionInstanceId: TEST_INSTANCE,
      projectName,
      apiVersion: 25,
      bitwigVersion: '6.1',
    },
    async call(command) {
      commands.push(structuredClone(command));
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
        observedRevision: 5,
      };
    },
  };
  const runtime = createNativeScopeAdmissionRuntime({ bridge, ledger });
  return {
    bridge,
    commands,
    ledger,
    runtime,
    async close() { await ledger.close(); await rm(directory, { recursive: true, force: true }); },
  };
}

async function admit(f) {
  return f.runtime.admitCurrentTestScope({
    userConfirmed: true,
    approvalRef: 'TEST-RUNTIME-UNIT-APPROVAL',
    allowedOperations: ['bitwig_get_parameter'],
    maxDispatches: 3,
  });
}

test('scope probe uses only repeated root and project-name getters and hashes the stored scope', async () => {
  const f = await fixture();
  try {
    const probe = await f.runtime.probeScope();
    assert.equal(probe.success, true);
    assert.equal(probe.verified, true);
    assert.equal(probe.projectName, 'MCP TEST Fresh Scope');
    assert.equal(probe.blockedByLegacyProject, false);
    assert.equal(probe.scope.projectNameHash, hash('MCP TEST Fresh Scope'));
    assert.equal(probe.scope.rootIdHash, hash(ROOT_ID.toLowerCase()));
    assert.deepEqual(f.commands.map(command => command.path), [
      'project.getRootTrackGroup.channelId',
      'application.projectName',
      'project.getRootTrackGroup.channelId',
    ]);
    assert.ok(f.commands.every(command => command.op === 'read' && command.scopeProbe === true && command.mode === 'normalized'));
  } finally { await f.close(); }
});

test('scope probe rejects getter receipts without exact API-only execution evidence', async () => {
  const f = await fixture();
  try {
    const call = f.bridge.call;
    f.bridge.call = async command => {
      const receipt = await call(command);
      return {
        ...receipt,
        nativeCallEvidence: {
          ...receipt.nativeCallEvidence,
          effects: [{ target: command.path, apiCall: 'StringValue.get', returned: false }],
        },
      };
    };
    await assert.rejects(f.runtime.probeScope(), error => error.code === 'NATIVE_SCOPE_UNVERIFIED');
    assert.equal(f.commands.length, 1);
    assert.equal(f.ledger.status.globalUnknown, false);
    assert.equal(f.ledger.status.unresolvedIntentCount, 0);
  } finally { await f.close(); }
});

test('scope probe rejects an invented getter label even when all execution flags claim success', async () => {
  const f = await fixture();
  try {
    const call = f.bridge.call;
    f.bridge.call = async command => {
      const receipt = await call(command);
      return { ...receipt, nativeCallEvidence: { ...receipt.nativeCallEvidence,
        effects: [{ target: command.path, apiCall: 'StringValue.get()', returned: true }],
      } };
    };
    await assert.rejects(f.runtime.probeScope(), error => error.code === 'NATIVE_SCOPE_UNVERIFIED');
    assert.equal(f.commands.length, 1);
    assert.equal(f.ledger.status.sequence, 2);
  } finally { await f.close(); }
});

test('one exact admitted operation records every receipt and a verified terminal', async () => {
  const f = await fixture();
  try {
    await admit(f);
    const result = await f.runtime.runTool('bitwig_get_parameter', async () => {
      f.runtime.assertDispatch({ op: 'read', path: 'devices.0.parameters.0.value' });
      const receipt = await f.bridge.call({ op: 'read', path: 'devices.0.parameters.0.value' });
      await f.runtime.recordReceipt(receipt);
      return { success: true, verified: true, executed: false };
    });
    assert.deepEqual(result, { success: true, verified: true, executed: false });
    assert.equal(f.ledger.status.unresolvedIntentCount, 0);
    assert.equal(f.ledger.status.globalUnknown, false);
    assert.equal(f.ledger.status.activeTestAdmissionCount, 1);
  } finally { await f.close(); }
});

test('unadmitted tool and batch cannot reach a Bridge handler', async () => {
  const f = await fixture();
  try {
    await assert.rejects(f.runtime.runTool('bitwig_insert_device', async () => assert.fail('handler must not run')), /not persistent admitted|zugelassen|exact/i);
    await assert.rejects(f.runtime.runTool('bitwig_batch', async () => assert.fail('batch handler must not run')), /zugelassen|gesperrt|Batch/i);
    assert.equal(f.ledger.status.unresolvedIntentCount, 0);
    assert.equal(f.commands.filter(command => command.op !== 'read' || !['project.getRootTrackGroup.channelId', 'application.projectName'].includes(command.path)).length, 0);
  } finally { await f.close(); }
});

test('legacy observed TEST project stays blocked and cannot be re-admitted', async () => {
  const f = await fixture({ projectName: 'MCP TEST Legacy Scope' });
  try {
    const probe = await f.runtime.probeScope();
    assert.equal(probe.blockedByLegacyProject, true);
    await assert.rejects(admit(f), /remains blocked|gesperrt|blocked/i);
    assert.equal(f.ledger.status.activeTestAdmissionCount, 0);
  } finally { await f.close(); }
});

test('scope-generation change blocks dispatch before the next Bridge call', async () => {
  const f = await fixture();
  try {
    await admit(f);
    await assert.rejects(f.runtime.runTool('bitwig_get_parameter', async () => {
      f.bridge.scopeGeneration += 1;
      f.runtime.assertDispatch({ op: 'read', path: 'devices.0.parameters.0.value' });
    }), /änderte sich|stimmt nicht|Scope/i);
    assert.equal(f.ledger.status.unresolvedIntentCount, 0);
    assert.equal(f.ledger.status.globalUnknown, false);
    assert.equal(f.ledger.status.quarantinedScopeCount, 0);
  } finally { await f.close(); }
});

test('unknown receipt permanently locks the ledger before another dispatch', async () => {
  const f = await fixture();
  try {
    const admittedScope = (await f.runtime.probeScope()).scope;
    await admit(f);
    await f.runtime.runTool('bitwig_get_parameter', async () => {
      const unknown = { success: false, verified: false, executed: null, executionUnknown: true, guardExecutionUnknown: false };
      await f.runtime.recordReceipt(unknown);
      return unknown;
    });
    assert.equal(f.ledger.status.globalUnknown, true);
    assert.equal(f.ledger.status.unresolvedIntentCount, 0);
    assert.equal(f.ledger.isScopeAllowed(admittedScope, 'bitwig_get_parameter'), false);
  } finally { await f.close(); }
});

test('successful handler result over an UNKNOWN receipt still closes the intent as UNKNOWN', async () => {
  // Native 2026-12-20 (Seq. 1324): bitwig_list_device_parameters returned success while one
  // receipt stayed UNKNOWN; the ledger refused the successful terminal and the intent stayed open.
  const f = await fixture();
  try {
    await admit(f);
    const result = await f.runtime.runTool('bitwig_get_parameter', async () => {
      await f.runtime.recordReceipt({ success: true, verified: true, executed: false, executionUnknown: false, guardExecutionUnknown: false });
      await f.runtime.recordReceipt({ success: true, verified: true, executed: null, executionUnknown: true, guardExecutionUnknown: false });
      return { success: true, verified: true, executed: false };
    });
    assert.equal(result.success, true, 'the handler result itself is returned unchanged');
    assert.equal(f.ledger.status.globalUnknown, true);
    assert.equal(f.ledger.status.unresolvedIntentCount, 0, 'the intent must not stay open');
  } finally { await f.close(); }
});

test('successful handler result over an executed but unverified target closes as unsuccessful', async () => {
  const f = await fixture();
  try {
    await admit(f);
    await f.runtime.runTool('bitwig_get_parameter', async () => {
      await f.runtime.recordReceipt({ success: true, verified: false, executed: true, executionUnknown: false, guardExecutionUnknown: false });
      return { success: true, verified: false, executed: true };
    });
    assert.equal(f.ledger.status.unresolvedIntentCount, 0);
  } finally { await f.close(); }
});

test('dry-run terminal with no native receipt remains non-mutating and does not quarantine', async () => {
  const f = await fixture();
  try {
    await admit(f);
    const result = await f.runtime.runTool('bitwig_get_parameter', async () => ({ success: true, verified: false, executed: false }));
    assert.equal(result.success, true);
    assert.equal(f.ledger.status.globalUnknown, false);
    assert.equal(f.ledger.status.quarantinedScopeCount, 0);
    assert.equal(f.ledger.status.unresolvedIntentCount, 0);
  } finally { await f.close(); }
});
