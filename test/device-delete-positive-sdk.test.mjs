import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const track = { id: 'synthetic-device-delete-track' };
const initialDevices = [
  { index: 0, name: 'Synthetic Pre EQ', type: 'audio-effect' },
  { index: 1, name: 'Synthetic Remove Me', type: 'audio-effect' },
  { index: 2, name: 'Synthetic Reverb', type: 'audio-effect' },
];

function device({ index, name, type }) {
  return {
    index,
    name,
    type,
    enabled: true,
    isPlugin: false,
    exists: true,
    kind: 'device',
    handle: `devices.${index}`,
    context: `synthetic-device-context-${index}`,
  };
}

function reindex(items) {
  items.forEach((item, index) => {
    item.index = index;
    item.handle = `devices.${index}`;
    item.context = `synthetic-device-context-${index}`;
  });
}

test('registered delete SDK route removes one synthetic device while retaining survivors in the separate list readback', async () => {
  const remove = byName.get('bitwig_delete_device');
  const list = byName.get('bitwig_list_devices');
  assert.ok(remove, 'the Full192 registry contains bitwig_delete_device');
  assert.ok(list, 'the Full192 registry contains bitwig_list_devices');

  const target = initialDevices[1];
  const route = [{ index: target.index, name: target.name, type: target.type }];
  const removeInput = z.object(remove.schema).strict().parse({
    track,
    route,
    confirm: true,
    dryRun: false,
  });
  const listInput = z.object(list.schema).strict().parse({ track });
  const items = initialDevices.map(device);
  const survivors = [items[0], items[2]];
  const deletedObject = items[1];
  const pins = {
    'cursorDevice.isPinned': false,
    'deviceProbe.isPinned': false,
  };
  const calls = [];
  const cursorSelections = [];
  let mutationCount = 0;
  let capturedDevice;

  const service = {
    async focusTrack(requestedTrack) {
      assert.equal(requestedTrack.id, track.id);
      return { id: track.id, name: 'Synthetic Device Track' };
    },
    async read(path) {
      if (Object.hasOwn(pins, path)) return { value: pins[path] };
      if (path === 'application.projectName') return { value: 'Offline Device Delete Test' };
      if (path === 'cursorTrack.channelId') return { value: track.id };
      if (path === 'devices.itemCount') return { value: items.length };
      if (path === 'devices.scrollPosition') return { value: 0 };
      if (path === 'cursorDevice.equals.deviceProbe') return { value: true };
      if (path === 'cursorDevice.name') return { value: capturedDevice?.name };
      if (path === 'cursorDevice.deviceType') return { value: capturedDevice?.type };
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
    async invoke(path, method, args, guardPath, expectedValue) {
      cursorSelections.push({ path, method, args: structuredClone(args), guardPath, expectedValue });
      assert.equal(path, 'cursorDevice');
      assert.equal(method, 'selectDevice');
      assert.deepEqual(args, [{ handle: 'deviceProbe' }]);
      assert.equal(guardPath, 'cursorDevice.equals.deviceProbe');
      assert.equal(expectedValue, true);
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
        const index = Number(command.path.split('.').at(-1));
        capturedDevice = items[index];
        assert.ok(capturedDevice, `synthetic capture target exists at ${command.path}`);
        assert.equal(command.context, capturedDevice.context);
        return { success: true, probeContext: 'synthetic-probe-context' };
      }
      if (command.op === 'inspect' && command.path === 'cursorDevice') {
        return { success: true, data: { context: 'synthetic-cursor-context' } };
      }
      if (command.op === 'invoke') {
        assert.equal(command.path, 'devices.1');
        assert.equal(command.method, 'deleteObject');
        assert.deepEqual(command.args, []);
        assert.equal(command.context, 'synthetic-device-context-1');
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.ok(command.preconditions.some(item => item.path === 'devices.itemCount' && item.value === 3));
        assert.ok(command.preconditions.some(item => item.path === 'devices.1.name' && item.value === target.name));
        assert.ok(command.preconditions.some(item => item.path === 'devices.1.position' && item.value === 1));
        assert.strictEqual(items[1], deletedObject, 'the selected synthetic object is the requested middle device');

        items.splice(1, 1);
        reindex(items);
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
    const deleteResponse = await session.client.callTool({
      name: 'bitwig_delete_device',
      arguments: removeInput,
    });
    assert.equal(deleteResponse.isError, false, JSON.stringify(deleteResponse.structuredContent));
    assert.equal(deleteResponse.structuredContent.success, true);
    assert.equal(deleteResponse.structuredContent.verified, true);
    assert.equal(deleteResponse.structuredContent.executed, true);
    assert.equal(deleteResponse.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(deleteResponse.structuredContent.trackId, track.id);
    assert.equal(deleteResponse.structuredContent.beforeCount, 3);
    assert.equal(deleteResponse.structuredContent.actualCount, 2);
    assert.deepEqual(deleteResponse.structuredContent.sourceRoute, route);
    assert.equal(deleteResponse.structuredContent.verification, 'independent_exact_chain_order_count_and_properties');
    assert.deepEqual(deleteResponse.structuredContent.chain.map(item => [item.index, item.name, item.type, item.enabled, item.isPlugin]), [
      [0, 'Synthetic Pre EQ', 'audio-effect', true, false],
      [1, 'Synthetic Reverb', 'audio-effect', true, false],
    ]);

    const listResponse = await session.client.callTool({
      name: 'bitwig_list_devices',
      arguments: listInput,
    });
    assert.equal(listResponse.isError, false);
    assert.equal(listResponse.structuredContent.success, true);
    assert.equal(listResponse.structuredContent.count, 2);
    assert.deepEqual(listResponse.structuredContent.devices.map(item => [item.index, item.name, item.type, item.enabled, item.isPlugin]), [
      [0, 'Synthetic Pre EQ', 'audio-effect', true, false],
      [1, 'Synthetic Reverb', 'audio-effect', true, false],
    ]);
    assert.equal(listResponse.structuredContent.nativeBitwigVerified, false);

    assert.equal(items.length, 2);
    assert.strictEqual(items[0], survivors[0], 'the first synthetic survivor retains its object identity');
    assert.strictEqual(items[1], survivors[1], 'the second synthetic survivor retains its object identity');
    assert.equal(mutationCount, 1, 'exactly one synthetic delete was applied');
    assert.equal(calls.filter(command => command.op === 'invoke' && command.method === 'deleteObject').length, 1);
    assert.equal(cursorSelections.length, 1, 'the remaining synthetic device was selected as the independent parked cursor');
    assert.deepEqual(pins, {
      'cursorDevice.isPinned': false,
      'deviceProbe.isPinned': false,
    });
    assert.equal(service.bridge.connected, false, 'the SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
