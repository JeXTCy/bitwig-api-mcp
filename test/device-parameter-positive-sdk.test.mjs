import test from 'node:test';
import assert from 'node:assert/strict';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const track = { id: 'track-parameter-sdk' };
const device = { id: 'device-parameter-sdk' };
const parameter = { id: 'gain' };
const deviceHandle = 'tracks.0.devices.0';
const context = 'synthetic-direct-parameter-context';

test('bitwig_set_parameter mutates one synthetic direct parameter and bitwig_get_parameter reads it separately', async () => {
  const setDefinition = byName.get('bitwig_set_parameter');
  const getDefinition = byName.get('bitwig_get_parameter');
  assert.ok(setDefinition, 'the Full192 registry contains bitwig_set_parameter');
  assert.ok(getDefinition, 'the Full192 registry contains bitwig_get_parameter');

  let normalized = 0.4;
  const parameterQueries = [];
  const setterCalls = [];
  const service = {
    bridge: { connected: false, state: null },
    async parameters(requestedTrack, requestedDevice) {
      parameterQueries.push({ track: structuredClone(requestedTrack), device: structuredClone(requestedDevice) });
      assert.equal(requestedTrack.id, track.id);
      assert.equal(requestedTrack.nameMatch, 'exact');
      assert.equal(requestedDevice.id, device.id);
      assert.equal(requestedDevice.nameMatch, 'exact');
      return {
        device: { id: device.id, slot: deviceHandle, handle: deviceHandle, context },
        parameters: [{ id: parameter.id, name: 'Gain', value: normalized, context }],
      };
    },
    async call(command) {
      if (command.op !== 'setDirect') throw new Error(`unexpected synthetic service operation: ${command.op}`);
      setterCalls.push(structuredClone(command));
      assert.equal(command.slot, deviceHandle);
      assert.equal(command.parameterId, parameter.id);
      assert.equal(command.context, context);
      assert.equal(command.value, 0.7);
      assert.equal(command.dryRun, false);
      normalized = command.value;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        target: `${deviceHandle}.${parameter.id}`,
        actual: normalized,
        nativeBitwigVerified: false,
      };
    },
  };
  const session = await connectOfflineMcpClient(service);
  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_parameter',
      arguments: {
        track,
        device,
        parameter,
        value: 0.7,
        confirm: true,
        dryRun: false,
      },
    });
    assert.equal(setResponse.isError, false, JSON.stringify(setResponse.structuredContent));
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.verified, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.executionUnknown, false);
    assert.equal(setResponse.structuredContent.actual, 0.7);
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const getResponse = await session.client.callTool({
      name: 'bitwig_get_parameter',
      arguments: { track, device, parameter },
    });
    assert.equal(getResponse.isError, false);
    assert.equal(getResponse.structuredContent.success, true);
    assert.equal(getResponse.structuredContent.verified, true);
    assert.equal(getResponse.structuredContent.parameter.value, 0.7);
    assert.equal(parameterQueries.length, 2, 'setter resolution and separate SDK getter each query the synthetic parameter list');
    assert.equal(setterCalls.length, 1, 'exactly one synthetic direct setter is used');
    assert.equal(service.bridge.connected, false, 'the SDK service remains explicitly disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
