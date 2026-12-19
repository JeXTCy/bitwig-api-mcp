import test from 'node:test';
import assert from 'node:assert/strict';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const path = 'cursorDevice.remoteControls.0';
const context = 'synthetic-parameter-context';

test('bitwig_set_bound_parameter mutation is read separately through the MCP SDK ranged getter', async () => {
  assert.ok(byName.has('bitwig_set_bound_parameter'));
  assert.ok(byName.has('bitwig_get_ranged_value'));

  let normalized = 0.35;
  let setterCalls = 0;
  let rangedReadCalls = 0;
  const calls = [];
  const service = {
    bridge: { connected: false, state: null },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'setDirect') {
        setterCalls++;
        assert.equal(command.path, path);
        assert.equal(command.parameterId, 'gain');
        assert.equal(command.context, context);
        assert.equal(command.value, 0.65);
        assert.equal(command.dryRun, false);
        normalized = command.value;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'SYNTHETIC_MUTATION_APPLIED',
          nativeBitwigVerified: false,
          data: { normalized },
        };
      }
      if (command.op === 'rangedValue') {
        rangedReadCalls++;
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
          nativeBitwigVerified: false,
          data: {
            normalized,
            raw: normalized,
            display: `${Math.round(normalized * 100)}%`,
            subscribed: true,
            observedRevision: 7,
            valueObserverReady: true,
            displayObservedRevision: 3,
            displayObserverReady: true,
            rawUnit: null,
            rawRangeKnown: false,
            normalizedSource: 'SyntheticRangedValue.get',
            rawSource: 'SyntheticRangedValue.getRaw',
          },
        };
      }
      throw new Error(`unexpected synthetic service command ${command.op}`);
    },
  };

  const session = await connectOfflineMcpClient(service);
  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_bound_parameter',
      arguments: { path, parameterId: 'gain', context, value: 0.65 },
    });
    assert.equal(setResponse.isError, false);
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.verified, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const getResponse = await session.client.callTool({
      name: 'bitwig_get_ranged_value',
      arguments: { path },
    });
    assert.equal(getResponse.isError, false);
    assert.equal(getResponse.structuredContent.success, true);
    assert.equal(getResponse.structuredContent.data.normalized, 0.65);
    assert.equal(getResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(setterCalls, 1);
    assert.equal(rangedReadCalls, 1);
    assert.deepEqual(calls.map(({ op }) => op), ['setDirect', 'rangedValue']);
    assert.equal(service.bridge.connected, false);
  } finally {
    await session.close();
  }
});
