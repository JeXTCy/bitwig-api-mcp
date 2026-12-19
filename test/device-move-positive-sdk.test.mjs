import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const sourceTrack = { id: 'synthetic-move-source-track' };
const targetTrack = { id: 'synthetic-move-target-track' };
const route = [{ index: 0, name: 'Synthetic EQ+', type: 'audio-effect' }];
const moveInput = {
  track: sourceTrack,
  route,
  destination: { track: targetTrack, parentRoute: [], index: 1 },
  confirm: true,
  dryRun: false,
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
    context: `synthetic-device-${name}-${index}`,
  };
}

function reindex(items) {
  items.forEach((item, index) => {
    item.index = index;
    item.context = `synthetic-device-${item.name}-${index}`;
  });
}

function serviceFixture() {
  const chains = new Map([
    [sourceTrack.id, [device('Synthetic EQ+', 0), device('Synthetic Tool', 1)]],
    [targetTrack.id, [device('Synthetic Reverb', 0)]],
  ]);
  const bindings = {};
  const positions = {};
  const pins = {};
  const commands = [];
  let reference;
  let mutationCount = 0;

  const chainForScope = scope => chains.get(bindings[scope]);
  const itemAt = handle => {
    const match = /^(moveOrigin|moveTarget)\.devices\.(\d+)$/.exec(handle);
    if (!match) return undefined;
    return chainForScope(match[1])?.[Number(match[2])];
  };

  const service = {
    bridge: { connected: false, compatible: false, state: null },
    commands,
    get mutationCount() { return mutationCount; },
    async track(target) {
      assert.ok([sourceTrack.id, targetTrack.id].includes(target.id));
      return { id: target.id, name: target.id === sourceTrack.id ? 'Source' : 'Target' };
    },
    async focusTrack(target) {
      assert.ok([sourceTrack.id, targetTrack.id].includes(target.id));
      return { id: target.id };
    },
    async page(path, position) {
      const scope = path.split('.')[0];
      assert.ok(['moveOrigin', 'moveTarget'].includes(scope));
      assert.equal(path, `${scope}.devices.scrollPosition`);
      positions[scope] = position;
    },
    async read(path) {
      if (path === 'application.projectName') return { value: 'Offline Device Move' };
      if (path.endsWith('.isPinned')) return { value: pins[path] ?? false };
      if (path === 'moveOrigin.track.exists' || path === 'moveTarget.track.exists') return { value: true };
      if (path === 'moveOrigin.track.channelId') return { value: bindings.moveOrigin };
      if (path === 'moveTarget.track.channelId') return { value: bindings.moveTarget };
      if (path === 'moveOrigin.devices.itemCount') return { value: chainForScope('moveOrigin').length };
      if (path === 'moveTarget.devices.itemCount') return { value: chainForScope('moveTarget').length };
      if (path === 'moveOrigin.devices.scrollPosition') return { value: positions.moveOrigin ?? 0 };
      if (path === 'moveTarget.devices.scrollPosition') return { value: positions.moveTarget ?? 0 };
      if (path.startsWith('moveReference.equals.')) {
        return { value: reference === itemAt(path.slice('moveReference.equals.'.length)) };
      }
      throw new Error(`unexpected synthetic read: ${path}`);
    },
    async set(path, value) {
      assert.ok(path.endsWith('.isPinned'), `unexpected synthetic set: ${path}`);
      pins[path] = value;
      return { success: true, verified: true, executed: true, executionUnknown: false, state: 'OFFLINE_SYNTHETIC_ONLY' };
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'moveBindTrack') {
        bindings[command.scope] = command.trackId;
        return { success: true };
      }
      if (command.op === 'inspect') {
        return { success: true, data: { context: `synthetic-context-${command.path}` } };
      }
      if (command.op === 'query') {
        assert.equal(command.method, 'getCapacityOfBank');
        return { success: true, data: 16 };
      }
      if (command.op === 'deviceBankItems') {
        const scope = command.path.split('.')[0];
        const items = chainForScope(scope);
        const offset = positions[scope] ?? 0;
        return {
          success: true,
          data: {
            capacity: 16,
            offset,
            totalItems: items.length,
            items: items.slice(offset, offset + 16).map((item, index) => ({
              ...item,
              index: offset + index,
              handle: `${command.path}.${offset + index}`,
            })),
          },
        };
      }
      if (command.op === 'moveCaptureDevice') {
        assert.equal(command.cursorPath, 'moveReference');
        reference = itemAt(command.path);
        assert.ok(reference, `synthetic move reference exists at ${command.path}`);
        return { success: true };
      }
      if (command.op === 'invoke') {
        assert.equal(command.path, 'moveTarget.track.endOfDeviceChainInsertionPoint');
        assert.equal(command.method, 'moveDevices');
        assert.deepEqual(command.args, [[{ handle: 'moveOrigin.devices.0' }]]);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.ok(command.preconditions.some(item => item.path === 'moveOrigin.track.channelId' && item.value === sourceTrack.id));
        assert.ok(command.preconditions.some(item => item.path === 'moveTarget.track.channelId' && item.value === targetTrack.id));
        const source = chainForScope('moveOrigin');
        const target = chainForScope('moveTarget');
        const moved = itemAt(command.args[0][0].handle);
        assert.strictEqual(moved, reference, 'the pinned synthetic source identity is the moved object');
        source.splice(source.indexOf(moved), 1);
        target.push(moved);
        reindex(source);
        reindex(target);
        mutationCount += 1;
        return { success: true, verified: true, executed: true, executionUnknown: false, state: 'OFFLINE_SYNTHETIC_ONLY' };
      }
      throw new Error(`unexpected synthetic command: ${command.op}`);
    },
    async listDevices(track) {
      const items = chains.get(track.id);
      assert.ok(items, `synthetic list target exists: ${track.id}`);
      return {
        success: true,
        count: items.length,
        devices: structuredClone(items),
        state: 'OFFLINE_SYNTHETIC_ONLY',
        nativeBitwigVerified: false,
      };
    },
  };
  return service;
}

test('registered move-device SDK route moves one synthetic device and separate inventories confirm source and target chains', async () => {
  const move = byName.get('bitwig_move_device');
  const list = byName.get('bitwig_list_devices');
  assert.ok(move);
  assert.ok(list);

  const parsedMove = z.object(move.schema).strict().parse(moveInput);
  const parsedSourceList = z.object(list.schema).strict().parse({ track: sourceTrack });
  const parsedTargetList = z.object(list.schema).strict().parse({ track: targetTrack });
  const service = serviceFixture();
  const session = await connectOfflineMcpClient(service);

  try {
    const moveResponse = await session.client.callTool({ name: 'bitwig_move_device', arguments: parsedMove });
    assert.equal(moveResponse.isError, false, JSON.stringify(moveResponse.structuredContent));
    assert.equal(moveResponse.structuredContent.success, true);
    assert.equal(moveResponse.structuredContent.verified, true);
    assert.equal(moveResponse.structuredContent.executed, true);
    assert.equal(moveResponse.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(moveResponse.structuredContent.sameChain, false);
    assert.equal(moveResponse.structuredContent.sourceCount, 1);
    assert.equal(moveResponse.structuredContent.targetCount, 2);

    const sourceResponse = await session.client.callTool({ name: 'bitwig_list_devices', arguments: parsedSourceList });
    const targetResponse = await session.client.callTool({ name: 'bitwig_list_devices', arguments: parsedTargetList });
    assert.equal(sourceResponse.isError, false);
    assert.equal(targetResponse.isError, false);
    assert.deepEqual(sourceResponse.structuredContent.devices.map(item => item.name), ['Synthetic Tool']);
    assert.deepEqual(targetResponse.structuredContent.devices.map(item => item.name), ['Synthetic Reverb', 'Synthetic EQ+']);
    assert.equal(sourceResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(targetResponse.structuredContent.nativeBitwigVerified, false);

    assert.equal(service.mutationCount, 1, 'exactly one synthetic move command was applied');
    assert.equal(service.commands.filter(command => command.op === 'invoke' && command.method === 'moveDevices').length, 1);
    assert.deepEqual(service.commands.filter(command => command.op === 'invoke').map(command => command.path), [
      'moveTarget.track.endOfDeviceChainInsertionPoint',
    ]);
    assert.equal(service.bridge.connected, false, 'the synthetic bridge is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
