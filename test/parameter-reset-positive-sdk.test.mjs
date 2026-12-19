import test from 'node:test';
import assert from 'node:assert/strict';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const path = 'tracks.0.devices.0.parameters.gain';
const context = 'synthetic-parameter-reset-context';

test('bitwig_parameter_reset changes one synthetic value and a separate ranged getter reads it back', async () => {
  assert.ok(byName.has('bitwig_parameter_reset'));
  assert.ok(byName.has('bitwig_get_ranged_value'));

  let normalized = 0.7;
  const resetCalls = [];
  const rangedReadCalls = [];
  const service = {
    bridge: { connected: false, state: null },
    async call(command) {
      if (command.op === 'parameterReset') {
        resetCalls.push(structuredClone(command));
        assert.equal(command.action, 'reset');
        assert.equal(command.path, path);
        assert.equal(command.expectedName, 'Gain');
        assert.equal(command.expectedCurrent, 0.7);
        assert.equal(command.expectedRevision, 12);
        assert.equal(command.context, context);
        assert.equal(command.expectedAfter, 0.5);
        assert.equal(command.dryRun, false);
        normalized = command.expectedAfter;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          path,
          previous: 0.7,
          actual: normalized,
          context,
          revision: 13,
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'rangedValue') {
        rangedReadCalls.push(structuredClone(command));
        assert.equal(command.path, path);
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'SYNTHETIC_INDEPENDENT_READBACK',
          target: path,
          getterPasses: 2,
          laterControllerTickReadback: true,
          observerRevisionCreated: false,
          data: {
            normalized,
            raw: normalized,
            display: `${Math.round(normalized * 100)}%`,
            subscribed: true,
            observedRevision: 13,
            valueObserverReady: true,
            displayObservedRevision: 6,
            displayObserverReady: true,
            rawUnit: null,
            rawRangeKnown: false,
            normalizedSource: 'SyntheticRangedValue.get',
            rawSource: 'SyntheticRangedValue.getRaw',
          },
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}`);
    },
  };
  const session = await connectOfflineMcpClient(service);
  try {
    const resetResponse = await session.client.callTool({
      name: 'bitwig_parameter_reset',
      arguments: {
        request: {
          action: 'reset',
          path,
          expectedName: 'Gain',
          expectedCurrent: 0.7,
          expectedRevision: 12,
          context,
          expectedAfter: 0.5,
          confirm: true,
          dryRun: false,
        },
      },
    });
    assert.equal(resetResponse.isError, false);
    assert.equal(resetResponse.structuredContent.success, true);
    assert.equal(resetResponse.structuredContent.verified, true);
    assert.equal(resetResponse.structuredContent.executed, true);
    assert.equal(resetResponse.structuredContent.actual, 0.5);
    assert.equal(resetResponse.structuredContent.nativeBitwigVerified, false);

    const rangedResponse = await session.client.callTool({
      name: 'bitwig_get_ranged_value',
      arguments: { path },
    });
    assert.equal(rangedResponse.isError, false);
    assert.equal(rangedResponse.structuredContent.success, true);
    assert.equal(rangedResponse.structuredContent.data.normalized, 0.5);
    assert.equal(rangedResponse.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(resetCalls.map(command => command.op), ['parameterReset']);
    assert.deepEqual(rangedReadCalls, [{ op: 'rangedValue', path }]);
    assert.equal(service.bridge.connected, false, 'the synthetic service is not connected to Bitwig');
  } finally {
    await session.close();
  }
});
