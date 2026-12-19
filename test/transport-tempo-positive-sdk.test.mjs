import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const projectIdentity = {
  project: 'Offline Normalized Tempo Test',
  projectRootId: 'synthetic-tempo-project-root',
};
const extensionScope = {
  extensionInstanceId: '00000000-0000-4000-8000-000000000406',
  buildId: 'b'.repeat(64),
};
const targetTempo = 0.625;

const stableValues = {
  'transport.getPosition': 16,
  'transport.isArrangerAutomationWriteEnabled': false,
  'transport.isArrangerRecordEnabled': false,
  'transport.isClipLauncherAutomationWriteEnabled': false,
  'transport.isPlaying': false,
  'transport.playPosition': 16,
  'transport.playStartPosition': 16,
};

function transportPage(tempo, tempoRevision) {
  const values = {
    ...stableValues,
    'transport.tempo': tempo,
  };
  const entries = Object.entries(values).map(([target, value]) => {
    const observedRevision = target === 'transport.tempo' ? tempoRevision : 3;
    const sample = {
      target,
      context: `synthetic-registered-getter:${target}:revision-${observedRevision}`,
      value,
      observedRevision,
    };
    return {
      target,
      verified: true,
      state: 'PUBLIC_GETTER_READ',
      sample,
    };
  });

  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    projectIdentity,
    data: Object.fromEntries(entries.map(entry => [entry.target, entry.sample])),
    entries,
    coverage: {
      prefix: 'transport.',
      offset: 0,
      limit: 256,
      totalRegisteredValues: entries.length,
      returnedEntries: entries.length,
      nextOffset: null,
      valuesRead: entries.length,
      unavailableTargets: 0,
      failedValues: 0,
    },
    nativeBitwigVerified: false,
  };
}

test('registered bitwig_transport sets one synthetic normalized tempo and the separate get action reads its revision back', async () => {
  const transportTool = definitions.find(definition => definition.name === 'bitwig_transport');
  assert.ok(transportTool, 'the Full192 registry contains bitwig_transport');

  let tempo = 0.5;
  let tempoRevision = 8;
  const setterCalls = [];
  const operations = [];
  const bridge = {
    connected: true,
    compatible: true,
    syntheticOnly: true,
    state: extensionScope,
  };
  const service = {
    bridge,
    async call(command) {
      operations.push({ kind: 'call', command: structuredClone(command) });
      if (command.op === 'projectIdentity') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: projectIdentity,
        };
      }
      if (command.op !== 'sessionSnapshot' || command.path !== 'transport.') {
        throw new Error(`unexpected synthetic transport operation: ${command.op}/${command.path ?? ''}`);
      }
      assert.deepEqual(command, { op: 'sessionSnapshot', path: 'transport.', offset: 0, limit: 256 });
      return transportPage(tempo, tempoRevision);
    },
    async set(path, value, options) {
      const call = { path, value, options: structuredClone(options) };
      setterCalls.push(call);
      operations.push({ kind: 'set', ...call });

      assert.equal(path, 'transport.tempo');
      assert.equal(value, targetTempo);
      assert.equal(options.action, 'tempo');
      assert.equal(options.dryRun, false);
      assert.equal(options.mode, undefined, 'the numeric tempo branch uses the service adapter normalized default');
      assert.equal(options.transactionId, undefined);
      assert.equal(tempo, 0.5, 'the synthetic setter begins from the separately observed normalized value');
      assert.equal(tempoRevision, 8);

      const previous = tempo;
      tempo = value;
      tempoRevision++;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        target: path,
        mode: 'normalized',
        previous,
        requested: value,
        actual: tempo,
        observedRevision: tempoRevision,
        nativeBitwigVerified: false,
      };
    },
  };
  const session = await connectOfflineMcpClient(service);
  const getArgs = z.object(transportTool.schema).strict().parse({ action: 'get' });
  const setArgs = z.object(transportTool.schema).strict().parse({
    action: 'tempo',
    value: targetTempo,
    dryRun: false,
  });

  try {
    const before = await session.client.callTool({ name: transportTool.name, arguments: getArgs });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.verified, true);
    assert.equal(before.structuredContent.executed, false);
    assert.equal(before.structuredContent.state, 'REGISTERED_STATE_WINDOWS_READ');
    const beforeTempo = before.structuredContent.data['transport.tempo'];
    assert.equal(beforeTempo.value, 0.5);
    assert.equal(beforeTempo.observedRevision, tempoRevision);
    assert.equal(before.structuredContent.data['transport.isPlaying'].value, false);
    assert.equal(before.structuredContent.data['transport.isArrangerRecordEnabled'].value, false);
    assert.equal(before.structuredContent.data['transport.isArrangerAutomationWriteEnabled'].value, false);
    assert.equal(before.structuredContent.data['transport.isClipLauncherAutomationWriteEnabled'].value, false);
    assert.equal(before.structuredContent.nativeBitwigVerified, undefined);

    const updated = await session.client.callTool({ name: transportTool.name, arguments: setArgs });
    assert.equal(updated.isError, false, JSON.stringify(updated.structuredContent));
    assert.equal(updated.structuredContent.success, true);
    assert.equal(updated.structuredContent.verified, true);
    assert.equal(updated.structuredContent.executed, true);
    assert.equal(updated.structuredContent.executionUnknown, false);
    assert.equal(updated.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(updated.structuredContent.target, 'transport.tempo');
    assert.equal(updated.structuredContent.mode, 'normalized');
    assert.equal(updated.structuredContent.previous, 0.5);
    assert.equal(updated.structuredContent.requested, targetTempo);
    assert.equal(updated.structuredContent.actual, targetTempo);
    assert.equal(updated.structuredContent.observedRevision, tempoRevision);
    assert.equal(updated.structuredContent.nativeBitwigVerified, false);

    const after = await session.client.callTool({ name: transportTool.name, arguments: getArgs });
    assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
    assert.equal(after.structuredContent.success, true);
    assert.equal(after.structuredContent.verified, true);
    assert.equal(after.structuredContent.executed, false);
    assert.equal(after.structuredContent.nativeBitwigVerified, undefined);
    const afterData = after.structuredContent.data;
    const afterTempo = afterData['transport.tempo'];
    assert.equal(afterTempo.value, targetTempo, 'the separate registered getter reads back the requested normalized value');
    assert.equal(afterTempo.observedRevision, tempoRevision);
    assert.ok(afterTempo.observedRevision > beforeTempo.observedRevision,
      'the separately observed target tempo has a newer revision');

    for (const [path, expectedValue] of Object.entries(stableValues)) {
      assert.equal(afterData[path].value, expectedValue, `${path} retains its pre-write public getter value`);
      assert.equal(afterData[path].observedRevision, before.structuredContent.data[path].observedRevision,
        `${path} retains its pre-write public getter revision`);
    }

    assert.equal(setterCalls.length, 1, 'exactly one normalized tempo setter call was dispatched');
    assert.equal(setterCalls[0].path, 'transport.tempo');
    assert.equal(setterCalls[0].value, targetTempo);
    assert.deepEqual(operations.map(operation => operation.kind), ['call', 'call', 'set', 'call', 'call']);
    assert.deepEqual(operations.map(operation => operation.command?.op ?? operation.path), [
      'sessionSnapshot', 'projectIdentity', 'transport.tempo', 'sessionSnapshot', 'projectIdentity',
    ]);
    assert.equal(bridge.syntheticOnly, true, 'fixture metadata identifies this as a synthetic-only route');
  } finally {
    await session.close();
  }
});
