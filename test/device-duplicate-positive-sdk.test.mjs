import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const track = { id: 'synthetic-device-duplicate-track' };
const source = {
  index: 0,
  name: 'Synthetic EQ+',
  type: 'audio-effect',
};

function device(name, index) {
  return {
    index,
    name,
    type: 'audio-effect',
    enabled: true,
    isPlugin: false,
    exists: true,
    kind: 'device',
    handle: `devices.${index}`,
    context: `synthetic-device-context-${index}`,
  };
}

test('registered duplicate SDK route changes one synthetic chain and separate device list reads it back', async () => {
  const duplicate = byName.get('bitwig_duplicate_device');
  const list = byName.get('bitwig_list_devices');
  assert.ok(duplicate, 'the Full192 registry contains bitwig_duplicate_device');
  assert.ok(list, 'the Full192 registry contains bitwig_list_devices');

  const duplicateInput = z.object(duplicate.schema).strict().parse({
    track,
    route: [source],
    confirm: true,
    dryRun: false,
  });
  const listInput = z.object(list.schema).strict().parse({ track });
  const items = [device(source.name, 0)];
  const pins = {
    'cursorDevice.isPinned': false,
    'deviceProbe.isPinned': false,
  };
  const calls = [];
  let mutationCount = 0;

  const service = {
    async focusTrack(requestedTrack) {
      assert.equal(requestedTrack.id, track.id);
      return { id: track.id, name: 'Synthetic Device Track' };
    },
    async read(path) {
      if (Object.hasOwn(pins, path)) return { value: pins[path] };
      if (path === 'application.projectName') return { value: 'Offline Device Duplicate Test' };
      if (path === 'cursorTrack.channelId') return { value: track.id };
      if (path === 'devices.itemCount') return { value: items.length };
      if (path === 'devices.scrollPosition') return { value: 0 };
      throw new Error(`unexpected synthetic read: ${path}`);
    },
    async page(path, position) {
      assert.equal(path, 'devices.scrollPosition');
      assert.equal(position, 0);
    },
    async set(path, value) {
      assert.ok(Object.hasOwn(pins, path), `unexpected synthetic pin write: ${path}`);
      pins[path] = value;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
      };
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'query') {
        assert.equal(command.path, 'devices');
        assert.equal(command.method, 'getCapacityOfBank');
        return { success: true, data: 16 };
      }
      if (command.op === 'deviceBankItems') {
        assert.equal(command.path, 'devices');
        assert.equal(command.expectedCount, items.length);
        return {
          success: true,
          data: {
            items: structuredClone(items),
            capacity: 16,
            offset: 0,
            totalItems: items.length,
          },
        };
      }
      if (command.op === 'captureDevice') {
        assert.equal(command.path, 'devices.0');
        assert.equal(command.context, items[0].context);
        return { success: true, probeContext: 'synthetic-probe-context' };
      }
      if (command.op === 'inspect') {
        assert.equal(command.path, 'deviceProbe.afterDeviceInsertionPoint');
        return { success: true, data: { context: 'synthetic-insertion-context' } };
      }
      if (command.op === 'invoke') {
        assert.equal(command.path, 'deviceProbe.afterDeviceInsertionPoint');
        assert.equal(command.method, 'copyDevices');
        assert.deepEqual(command.args, [[{ handle: 'deviceProbe' }]]);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.ok(command.preconditions.some(item => item.path === 'devices.itemCount' && item.value === 1));
        assert.ok(command.preconditions.some(item => item.path === 'deviceProbe.equals.devices.0' && item.value === true));

        items.splice(1, 0, device(source.name, 1));
        mutationCount += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
        };
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}`);
    },
    async listDevices(requestedTrack) {
      assert.deepEqual(requestedTrack, listInput.track);
      return {
        success: true,
        count: items.length,
        devices: structuredClone(items),
        state: 'OFFLINE_SYNTHETIC_ONLY',
        nativeBitwigVerified: false,
      };
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const duplicateResponse = await session.client.callTool({
      name: 'bitwig_duplicate_device',
      arguments: duplicateInput,
    });
    assert.equal(duplicateResponse.isError, false, JSON.stringify(duplicateResponse.structuredContent));
    assert.equal(duplicateResponse.structuredContent.success, true);
    assert.equal(duplicateResponse.structuredContent.verified, true);
    assert.equal(duplicateResponse.structuredContent.executed, true);
    assert.equal(duplicateResponse.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(duplicateResponse.structuredContent.beforeCount, 1);
    assert.equal(duplicateResponse.structuredContent.actualCount, 2);
    assert.deepEqual(duplicateResponse.structuredContent.resultRoute, [{ ...source, index: 1 }]);
    assert.equal(duplicateResponse.structuredContent.verification, 'independent_exact_chain_order_count_and_properties');

    const listResponse = await session.client.callTool({
      name: 'bitwig_list_devices',
      arguments: listInput,
    });
    assert.equal(listResponse.isError, false);
    assert.equal(listResponse.structuredContent.success, true);
    assert.equal(listResponse.structuredContent.count, 2);
    assert.deepEqual(listResponse.structuredContent.devices.map(item => [item.index, item.name, item.type]), [
      [0, 'Synthetic EQ+', 'audio-effect'],
      [1, 'Synthetic EQ+', 'audio-effect'],
    ]);
    assert.equal(listResponse.structuredContent.nativeBitwigVerified, false);

    assert.equal(mutationCount, 1, 'exactly one synthetic duplicate was applied');
    assert.equal(calls.filter(command => command.op === 'invoke').length, 1, 'exactly one duplicate command was dispatched');
    assert.deepEqual(pins, {
      'cursorDevice.isPinned': false,
      'deviceProbe.isPinned': false,
    });
    assert.equal(service.bridge.connected, false, 'the SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
