import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const scope = {
  project: 'Offline Arranger Loop Test',
  projectRootId: '00000000-0000-4000-8000-000000000040',
  extensionInstanceId: '00000000-0000-4000-8000-000000000041',
  buildId: 'd'.repeat(64),
};
const context = 'synthetic-arranger-loop-context';
const initial = { startBeats: 0, durationBeats: 16, enabled: false };
const requested = { startBeats: 8, endBeats: 40, enabled: true };

function loopReadReceipt(state) {
  const actual = {
    ...state,
    endBeats: state.startBeats + state.durationBeats,
    unit: 'quarter_notes_regardless_of_time_signature',
  };
  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    guardExecutionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    before: structuredClone(actual),
    actual: structuredClone(actual),
    nativeBitwigVerified: false,
    persistenceVerified: false,
  };
}

test('bitwig_set_arranger_loop updates one synthetic region and the separate SDK getter reads it back', async () => {
  const setter = definitions.find(item => item.name === 'bitwig_set_arranger_loop');
  const getter = definitions.find(item => item.name === 'bitwig_get_arranger_loop');
  assert.ok(setter, 'the Full192 registry contains bitwig_set_arranger_loop');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_arranger_loop');

  const setArgs = z.object(setter.schema).strict().parse({
    expectedScope: scope,
    context,
    expectedCurrent: initial,
    ...requested,
    confirm: true,
    acknowledgeArrangerLoopChange: true,
    dryRun: false,
  });
  const getArgs = z.object(getter.schema).strict().parse({});
  let current = structuredClone(initial);
  const calls = [];
  let syntheticMutationCount = 0;
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'arrangerLoopState' && command.action === 'set') {
        assert.deepEqual(command.expectedScope, scope);
        assert.equal(command.context, context);
        assert.deepEqual(command.expectedCurrent, current);
        assert.equal(command.startBeats, requested.startBeats);
        assert.equal(command.endBeats, requested.endBeats);
        assert.ok(command.endBeats > command.startBeats);
        assert.equal(command.enabled, requested.enabled);
        assert.equal(command.confirm, true);
        assert.equal(command.acknowledgeArrangerLoopChange, true);
        assert.equal(command.dryRun, false);

        const before = structuredClone(current);
        current = {
          startBeats: command.startBeats,
          durationBeats: command.endBeats - command.startBeats,
          enabled: command.enabled,
        };
        syntheticMutationCount += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          requested: structuredClone(requested),
          before,
          actual: structuredClone(current),
          nativeBitwigVerified: false,
          persistenceVerified: false,
        };
      }
      if (command.op === 'arrangerLoopState' && command.action === 'state') {
        return loopReadReceipt(current);
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}/${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_arranger_loop',
      arguments: setArgs,
    });
    assert.equal(setResponse.isError, false);
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.executionUnknown, false);
    assert.equal(setResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.deepEqual(setResponse.structuredContent.actual, {
      startBeats: 8,
      durationBeats: 32,
      enabled: true,
    });
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const readResponse = await session.client.callTool({
      name: 'bitwig_get_arranger_loop',
      arguments: getArgs,
    });
    assert.equal(readResponse.isError, false);
    assert.equal(readResponse.structuredContent.success, true);
    assert.deepEqual(readResponse.structuredContent.actual, {
      startBeats: 8,
      durationBeats: 32,
      endBeats: 40,
      enabled: true,
      unit: 'quarter_notes_regardless_of_time_signature',
    });
    assert.deepEqual(readResponse.structuredContent.actual, readResponse.structuredContent.before);
    assert.equal(readResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(readResponse.structuredContent.persistenceVerified, false);
    assert.equal(syntheticMutationCount, 1);
    assert.deepEqual(calls.map(command => [command.op, command.action]), [
      ['arrangerLoopState', 'set'],
      ['arrangerLoopState', 'state'],
    ]);
  } finally {
    await session.close();
  }
});
