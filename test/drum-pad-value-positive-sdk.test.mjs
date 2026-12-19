import test from 'node:test';
import assert from 'node:assert/strict';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const context = 'synthetic-drum-pad-value-context';
const padId = 'synthetic-pad-channel-2';

test('bitwig_set_drum_pad_value changes one synthetic pad and the registered bank getter reads it back', async () => {
  assert.ok(byName.has('bitwig_set_drum_pad_value'));
  assert.ok(byName.has('bitwig_get_drum_pad_bank'));

  let normalizedVolume = 0.75;
  let setterCalls = 0;
  let stateCalls = 0;
  const commands = [];
  const receipt = (executed, state, actual) => ({
    success: true,
    verified: true,
    executed,
    executionUnknown: false,
    state,
    actual,
    nativeBitwigVerified: false,
  });
  const service = {
    bridge: { connected: false, state: null },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op !== 'drumPadControl') throw new Error(`unexpected synthetic command ${command.op}`);

      if (command.action === 'set') {
        setterCalls++;
        assert.equal(command.context, context);
        assert.equal(command.index, 2);
        assert.equal(command.expectedPadId, padId);
        assert.equal(command.property, 'volume');
        assert.equal(command.expectedCurrent, 0.75);
        assert.equal(command.value, 0.5);
        assert.equal(command.dryRun, false);
        normalizedVolume = command.value;
        return receipt(true, 'SYNTHETIC_PAD_VALUE_SET', { index: 2, id: padId, volume: normalizedVolume });
      }

      if (command.action === 'state') {
        stateCalls++;
        return receipt(false, 'SYNTHETIC_BANK_READBACK', {
          context,
          count: 16,
          offset: 0,
          pads: [{ index: 2, id: padId, volume: normalizedVolume }],
        });
      }

      throw new Error(`unexpected drum-pad action ${command.action}`);
    },
  };

  const session = await connectOfflineMcpClient(service);
  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_drum_pad_value',
      arguments: {
        request: {
          context,
          index: 2,
          expectedPadId: padId,
          property: 'volume',
          value: 0.5,
          expectedCurrent: 0.75,
          confirm: true,
          allowUnverifiedAudibleImpact: true,
          dryRun: false,
        },
      },
    });
    assert.equal(setResponse.isError, false);
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.verified, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const stateResponse = await session.client.callTool({ name: 'bitwig_get_drum_pad_bank', arguments: {} });
    assert.equal(stateResponse.isError, false);
    assert.equal(stateResponse.structuredContent.success, true);
    assert.equal(stateResponse.structuredContent.actual.pads[0].id, padId);
    assert.equal(stateResponse.structuredContent.actual.pads[0].volume, 0.5);
    assert.equal(stateResponse.structuredContent.nativeBitwigVerified, false);

    assert.equal(setterCalls, 1);
    assert.equal(stateCalls, 1);
    assert.deepEqual(commands.map(({ action }) => action), ['set', 'state']);
    assert.equal(service.bridge.connected, false);
  } finally {
    await session.close();
  }
});
