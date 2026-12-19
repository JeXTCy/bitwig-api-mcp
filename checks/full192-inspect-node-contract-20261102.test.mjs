import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { readFile } from 'node:fs/promises';
import net from 'node:net';
import { randomUUID } from 'node:crypto';
import { Bridge } from '../src/legacy/bridge.mjs';
import { createService, definitions } from '../src/server.mjs';
import { installErrorContract } from '../src/legacy/error-contract-adapter.mjs';
import { nativeScopeSafety } from '../src/legacy/native-scope-safety.mjs';
import { createNativeScopeAdmissionRuntime } from '../src/legacy/native-scope-admission-runtime.mjs';

const receiptsPath = process.env.FULL192_INSPECT_PRODUCTION_RECEIPTS_JSON;
assert.ok(receiptsPath, 'Set FULL192_INSPECT_PRODUCTION_RECEIPTS_JSON to production-inspect-receipts.json from the Java production regression.');
const javaReceipts = JSON.parse(await readFile(receiptsPath, 'utf8'));
assert.equal(javaReceipts.proposalAppliedToProduction, true, 'The JSON must come from the production-source Java regression.');
assert.equal(javaReceipts.producer, 'Extension.execute+Network.emitResponse against patched production sources offline');

const completeReceipt = javaReceipts.complete;
const genericSuccessReceipt = javaReceipts.genericInspectSuccess;
const genericUnknownReceipt = javaReceipts.genericSwallowedGetterUnknown;
assert.equal(completeReceipt?.success, true);
assert.equal(completeReceipt?.verified, true);
assert.equal(completeReceipt?.executed, true);
assert.equal(completeReceipt?.executionUnknown, false);
assert.equal(completeReceipt?.nativeCallEvidence?.available, true);
assert.equal(completeReceipt?.nativeCallEvidence?.effects?.length, 5);

assert.equal(genericSuccessReceipt?.success, true);
assert.equal(genericSuccessReceipt?.verified, true);
assert.equal(genericSuccessReceipt?.executed, true);
assert.equal(genericSuccessReceipt?.executionUnknown, false);
assert.equal(genericSuccessReceipt?.nativeCallEvidence?.completeCallSequence, true);
assert.equal(genericUnknownReceipt?.success, false);
assert.equal(genericUnknownReceipt?.verified, false);
assert.equal(genericUnknownReceipt?.executed, null);
assert.equal(genericUnknownReceipt?.executionUnknown, true);
assert.equal(genericUnknownReceipt?.noAutomaticRetry, true);

const unknownPath = 'project.getRootTrackGroup.channelId';
const unknownReceipt = javaReceipts.throwingGetters?.[unknownPath];
assert.equal(unknownReceipt?.success, false);
assert.equal(unknownReceipt?.verified, false);
assert.equal(unknownReceipt?.executed, null);
assert.equal(unknownReceipt?.executionUnknown, true);
assert.equal(unknownReceipt?.noAutomaticRetry, true);

const context = JSON.parse(completeReceipt.data.context);
const rootId = context[0][1];
const projectName = context[1];
const extensionInstanceId = '22222222-2222-4222-8222-222222222222';
const buildId = 'a'.repeat(64);
const apiVersion = 25;
const bitwigVersion = '6.1';
const ROOT_PATH = 'project.getRootTrackGroup.channelId';
const PROJECT_PATH = 'application.projectName';
const API_INSPECT = 'bitwig_api_inspect';
const CREATE_TRACK = 'bitwig_create_track';

function scopeGetterReceipt(command) {
  const value = command.path === PROJECT_PATH ? projectName : rootId;
  return {
    target: command.path,
    value,
    observedRevision: command.path === PROJECT_PATH ? 4 : 9,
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
  };
}

function createInMemoryAdmissionLedger(allowedOperation) {
  const state = { globalUnknown: false, unresolvedIntentCount: 0, defaultLocked: false, legacyBlockedScopeCount: 0, quarantinedScopeCount: 0 };
  const dispatchReceipts = [];
  const terminalReceipts = [];
  let activeIntent = null;
  const ledger = {
    get status() { return Object.freeze({ ...state, persistentAcrossRestart: false }); },
    isLegacyObservedProjectNameHashBlocked() { return false; },
    async beginDispatchIntent(scope, operation) {
      assert.equal(operation, allowedOperation, 'The fake ledger only permits the tested MCP tool.');
      assert.equal(state.globalUnknown, false, 'No second fake intent may be admitted after UNKNOWN.');
      assert.equal(activeIntent, null, 'Only one in-memory intent may be active.');
      activeIntent = { intentId: randomUUID().toLowerCase(), scope: structuredClone(scope), operation };
      state.unresolvedIntentCount = 1;
      return { intentId: activeIntent.intentId, scopeHash: 'offline-in-memory-only', admissionId: randomUUID().toLowerCase() };
    },
    isDispatchIntentAllowed(intentId, scope, operation) {
      return activeIntent?.intentId === intentId && activeIntent.operation === operation &&
        JSON.stringify(activeIntent.scope) === JSON.stringify(scope) && !state.globalUnknown;
    },
    async recordDispatchReceipt(intentId, receipt) {
      assert.equal(activeIntent?.intentId, intentId);
      dispatchReceipts.push(structuredClone(receipt));
      if (receipt.executed === null || receipt.executionUnknown || receipt.guardExecutionUnknown) state.globalUnknown = true;
    },
    async recordToolTerminal(intentId, terminal) {
      assert.equal(activeIntent?.intentId, intentId);
      terminalReceipts.push(structuredClone(terminal));
      if (terminal.executed === null || terminal.executionUnknown || terminal.guardExecutionUnknown) state.globalUnknown = true;
      activeIntent = null;
      state.unresolvedIntentCount = 0;
    },
    dispatchReceipts,
    terminalReceipts,
  };
  return ledger;
}

async function createOfflineHarness({ inspectReceipt, allowedOperation, inspectPath = 'application' }) {
  const state = { buildId, extensionInstanceId, projectName, apiVersion, bitwigVersion };
  const commands = [];
  const server = net.createServer(socket => {
    socket.setNoDelay(true);
    socket.write(JSON.stringify({ event: 'state', data: state, extensionInstanceId, buildId }) + '\n');
    let buffer = '';
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        const command = JSON.parse(line);
        commands.push(command);
        let result;
        if (command.op === 'read' && command.scopeProbe === true && [ROOT_PATH, PROJECT_PATH].includes(command.path)) {
          result = scopeGetterReceipt(command);
        } else if (command.op === 'inspect' && command.path === inspectPath) {
          // Serialize the Java-produced receipt as-is inside the production Bridge response envelope.
          result = inspectReceipt;
        } else {
          result = {
            success: false,
            verified: false,
            executed: false,
            executionUnknown: false,
            state: 'OFFLINE_UNEXPECTED_COMMAND',
            error: { code: 'OFFLINE_UNEXPECTED_COMMAND', message: 'No additional Bridge command is permitted in this contract test.' },
          };
        }
        socket.write(JSON.stringify({ id: command.id, result }) + '\n');
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const bridge = new Bridge(server.address().port);
  const stateEvent = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for the offline Bridge state event.')), 3000);
    bridge.once('event', message => {
      if (message.event === 'state') {
        clearTimeout(timer);
        resolve(message);
      }
    });
  });
  bridge.connect();
  await stateEvent;
  assert.equal(bridge.connected, true);
  assert.equal(bridge.compatible, true);

  const ledger = createInMemoryAdmissionLedger(allowedOperation);
  const nativeSafety = nativeScopeSafety(bridge);
  const nativeAdmission = createNativeScopeAdmissionRuntime({ bridge, ledger, nativeSafety });
  const service = createService(bridge, { nativeAdmission, nativeSafetyOverride: nativeSafety });
  let handler;
  const definition = definitions.find(item => item.name === allowedOperation);
  assert.ok(definition, `Expected real MCP definition ${allowedOperation}.`);
  installErrorContract(
    { server: { setRequestHandler(_schema, callback) { handler = callback; } } },
    [definition],
    service,
    { audit: async () => {}, lifecycle: { requestId: id => id, entered: () => {}, completed: () => {} } },
  );

  return {
    bridge,
    server,
    commands,
    ledger,
    nativeSafety,
    service,
    handler: (...args) => handler(...args),
    async close() {
      service.serial.stopAccepting();
      await service.serial.drain();
      bridge.close();
      await new Promise(resolve => server.close(resolve));
    },
  };
}

test('Java complete receipt traverses the actual Bridge, admission/safety, service, and MCP response unchanged', async () => {
  const harness = await createOfflineHarness({ inspectReceipt: completeReceipt, allowedOperation: API_INSPECT });
  try {
    const response = await harness.handler({ params: { name: API_INSPECT, arguments: { path: 'application' } } }, { requestId: 'offline-inspect-complete' });
    assert.equal(response.isError, false);
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.verified, true);
    assert.equal(response.structuredContent.executed, true);
    assert.equal(response.structuredContent.executionUnknown, false);
    const { requestId, ...forwardedReceipt } = response.structuredContent;
    assert.equal(requestId, 'offline-inspect-complete');
    assert.deepEqual(forwardedReceipt, completeReceipt, 'MCP structuredContent must preserve the Java JSON receipt exactly.');
    assert.deepEqual(JSON.parse(response.content[0].text), response.structuredContent, 'MCP text and structured content must agree.');
    assert.deepEqual(harness.ledger.dispatchReceipts, [{ executed: true, verified: true, executionUnknown: false, guardExecutionUnknown: false }]);
    assert.deepEqual(harness.ledger.terminalReceipts, [{ success: true, executed: true, verified: true, executionUnknown: false, guardExecutionUnknown: false }]);
    assert.equal(harness.ledger.status.globalUnknown, false);
    assert.equal(harness.nativeSafety.status.quarantined, false);
    assert.deepEqual(harness.commands.map(({ op, path, scopeProbe }) => ({ op, path, scopeProbe })), [
      { op: 'read', path: ROOT_PATH, scopeProbe: true },
      { op: 'read', path: PROJECT_PATH, scopeProbe: true },
      { op: 'read', path: ROOT_PATH, scopeProbe: true },
      { op: 'inspect', path: 'application', scopeProbe: undefined },
    ]);
  } finally {
    await harness.close();
  }
});

test('Java generic inspect receipt traverses the actual Bridge, admission/safety, service, and MCP response unchanged', async () => {
  const inspectPath = 'application.projectName';
  const harness = await createOfflineHarness({ inspectReceipt: genericSuccessReceipt, allowedOperation: API_INSPECT, inspectPath });
  try {
    const response = await harness.handler({ params: { name: API_INSPECT, arguments: { path: inspectPath } } }, { requestId: 'offline-generic-inspect-complete' });
    assert.equal(response.isError, false);
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.verified, true);
    assert.equal(response.structuredContent.executed, true);
    assert.equal(response.structuredContent.executionUnknown, false);
    const { requestId, ...forwardedReceipt } = response.structuredContent;
    assert.equal(requestId, 'offline-generic-inspect-complete');
    assert.deepEqual(forwardedReceipt, genericSuccessReceipt, 'MCP structuredContent must preserve the Java generic-inspect JSON receipt exactly.');
    assert.deepEqual(JSON.parse(response.content[0].text), response.structuredContent, 'MCP text and structured content must agree.');
    assert.deepEqual(harness.ledger.dispatchReceipts, [{ executed: true, verified: true, executionUnknown: false, guardExecutionUnknown: false }]);
    assert.deepEqual(harness.ledger.terminalReceipts, [{ success: true, executed: true, verified: true, executionUnknown: false, guardExecutionUnknown: false }]);
    assert.equal(harness.ledger.status.globalUnknown, false);
    assert.equal(harness.nativeSafety.status.quarantined, false);
    assert.equal(harness.commands.at(-1).op, 'inspect');
    assert.equal(harness.commands.at(-1).path, inspectPath);
  } finally {
    await harness.close();
  }
});

test('Java application Inspect receipt lets the real create-track handler reach a mutation-free dry-run invoke', async () => {
  const definition = definitions.find(item => item.name === CREATE_TRACK);
  assert.ok(definition, 'bitwig_create_track is registered');
  const input = z.object(definition.schema).parse({
    type: 'instrument',
    position: -1,
    name: 'TEST Offline Instrument',
    confirm: true,
    dryRun: true,
  });
  assert.equal(completeReceipt.success, true);
  assert.equal(completeReceipt.verified, true);
  assert.equal(completeReceipt.executed, true);
  assert.equal(completeReceipt.executionUnknown, false);
  assert.equal(typeof completeReceipt.data?.context, 'string');

  const commands = [];
  const dryRunReceipt = {
    success: true,
    verified: false,
    executed: false,
    executionUnknown: false,
    state: 'DRY_RUN',
  };
  let listTracksCalls = 0;
  const service = {
    async listTracks() {
      listTracksCalls += 1;
      return { count: 0, bankItemCount: 0, tracks: [], master: { id: 'offline-master' } };
    },
    async read(path) {
      assert.equal(path, PROJECT_PATH);
      return { success: true, verified: true, executed: true, value: projectName };
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'inspect' && command.path === 'application') return completeReceipt;
      if (command.op === 'invoke') return dryRunReceipt;
      assert.fail(`Unexpected create-track dry-run service call: ${JSON.stringify(command)}`);
    },
  };

  const result = await definition.handler(service, input);

  assert.strictEqual(result, dryRunReceipt, 'the handler should return the known non-executed dry-run receipt');
  assert.deepEqual(commands, [
    { op: 'inspect', path: 'application' },
    {
      op: 'invoke',
      path: 'application',
      method: 'createInstrumentTrack',
      args: [-1],
      context: completeReceipt.data.context,
      confirm: true,
      dryRun: true,
      preconditions: [
        { path: PROJECT_PATH, value: projectName },
        { path: 'tracks.itemCount', value: 0 },
      ],
    },
  ]);
  assert.equal(listTracksCalls, 1, 'dry-run must return before post-mutation inventory/readback');
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
});

test('Java generic inspect swallowed-getter UNKNOWN reaches MCP and holds both admission and process safety', async () => {
  const inspectPath = 'application.projectName';
  const harness = await createOfflineHarness({ inspectReceipt: genericUnknownReceipt, allowedOperation: API_INSPECT, inspectPath });
  try {
    const response = await harness.handler({ params: { name: API_INSPECT, arguments: { path: inspectPath } } }, { requestId: 'offline-generic-inspect-unknown' });
    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.success, false);
    assert.equal(response.structuredContent.verified, false);
    assert.equal(response.structuredContent.executed, null);
    assert.equal(response.structuredContent.executionUnknown, true);
    assert.equal(response.structuredContent.noAutomaticRetry, true);
    assert.equal(response.structuredContent.error.code, 'EXECUTION_UNKNOWN');
    assert.equal(harness.ledger.status.globalUnknown, true);
    assert.equal(harness.nativeSafety.status.quarantined, true);
    const before = harness.commands.length;
    const blocked = await harness.handler({ params: { name: API_INSPECT, arguments: { path: inspectPath } } }, { requestId: 'offline-generic-inspect-follow-up' });
    assert.equal(blocked.isError, true, 'A second real MCP tool request must be rejected by the held UNKNOWN scope.');
    assert.equal(blocked.structuredContent?.success, false);
    assert.equal(harness.commands.length, before, 'No follow-up Bridge command may run after generic Inspect UNKNOWN.');
  } finally {
    await harness.close();
  }
});

test('Java getter UNKNOWN traverses the real create-track handler and prevents its follow-up invoke', async () => {
  const harness = await createOfflineHarness({ inspectReceipt: unknownReceipt, allowedOperation: CREATE_TRACK });
  try {
    // Only inventory and project-name context are local fixtures. The real createTrack handler
    // reaches the actual Java-produced inspect receipt before it can issue the invoke command.
    harness.service.listTracks = async () => ({ count: 0, bankItemCount: 0, tracks: [], master: { id: 'offline-master' } });
    harness.service.read = async path => {
      assert.equal(path, PROJECT_PATH);
      return { success: true, verified: true, executed: false, value: projectName };
    };

    const response = await harness.handler({
      params: {
        name: CREATE_TRACK,
        arguments: { type: 'instrument', name: 'TEST Offline Instrument', position: -1, confirm: true },
      },
    }, { requestId: 'offline-inspect-unknown' });

    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.success, false);
    assert.equal(response.structuredContent.verified, false);
    assert.equal(response.structuredContent.executed, null);
    assert.equal(response.structuredContent.executionUnknown, true);
    assert.equal(response.structuredContent.noAutomaticRetry, true);
    assert.equal(response.structuredContent.error.code, 'EXECUTION_UNKNOWN');
    assert.equal(harness.commands.some(command => command.op === 'invoke'), false, 'No create invoke may follow an UNKNOWN inspect receipt.');
    assert.deepEqual(harness.commands.map(({ op, path, scopeProbe }) => ({ op, path, scopeProbe })), [
      { op: 'read', path: ROOT_PATH, scopeProbe: true },
      { op: 'read', path: PROJECT_PATH, scopeProbe: true },
      { op: 'read', path: ROOT_PATH, scopeProbe: true },
      { op: 'inspect', path: 'application', scopeProbe: undefined },
    ]);
    assert.deepEqual(harness.ledger.dispatchReceipts, [{ executed: null, verified: false, executionUnknown: true, guardExecutionUnknown: true }]);
    assert.equal(harness.ledger.terminalReceipts[0].executed, null);
    assert.equal(harness.ledger.terminalReceipts[0].executionUnknown, true);
    assert.equal(harness.ledger.status.globalUnknown, true, 'UNKNOWN is retained in the in-memory test ledger.');
    assert.equal(harness.nativeSafety.status.quarantined, true);
  } finally {
    await harness.close();
  }
});
