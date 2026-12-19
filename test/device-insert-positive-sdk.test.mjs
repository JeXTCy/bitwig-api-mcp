import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const scope = {
  project: 'Offline Device Insert Test',
  projectRootId: 'synthetic-insert-project-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000080',
  buildId: '9'.repeat(64),
};
const track = { id: 'synthetic-insert-track' };
const source = { kind: 'vst3', id: 'b'.repeat(32) };
const expectedDeviceName = 'Synthetic VST3 Instrument';
const context = 'synthetic-device-insertion-context';

const beforeDevices = [
  { id: 'fixture-existing-01', name: 'Synthetic Pre EQ', type: 'audio-effect' },
  { id: 'fixture-existing-02', name: 'Synthetic Reverb', type: 'audio-effect' },
];
const insertedDevice = {
  id: 'fixture-inserted-01',
  name: expectedDeviceName,
  type: 'instrument',
};

test('registered insert SDK route appends one synthetic device and separate list getter reads the exact chain', async () => {
  const insert = byName.get('bitwig_insert_device');
  const list = byName.get('bitwig_list_devices');
  assert.ok(insert, 'the Full192 registry contains bitwig_insert_device');
  assert.ok(list, 'the Full192 registry contains bitwig_list_devices');

  const insertInput = z.object(insert.schema).strict().parse({
    track,
    source,
    expectedDeviceName,
    confirm: true,
    dryRun: false,
  });
  const listInput = z.object(list.schema).strict().parse({ track });
  let devices = structuredClone(beforeDevices);
  const commands = [];
  const listReads = [];
  const focusCalls = [];
  let syntheticMutationCount = 0;

  const service = {
    bridge: {
      connected: false,
      compatible: false,
      state: {
        extensionInstanceId: scope.extensionInstanceId,
        buildId: scope.buildId,
      },
    },
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': scope.projectRootId,
        'application.projectName': scope.project,
        'project.getRootTrackGroup.exists': true,
      };
      assert.ok(Object.hasOwn(values, path), `unexpected synthetic scope read: ${path}`);
      return { value: values[path], observedRevision: 1 };
    },
    async focusTrack(requestedTrack) {
      focusCalls.push(structuredClone(requestedTrack));
      assert.equal(requestedTrack.id, track.id);
      return { id: track.id, name: 'Synthetic Insert Track', isMaster: false };
    },
    async listDevices(requestedTrack) {
      listReads.push(structuredClone(requestedTrack));
      assert.equal(requestedTrack.id, track.id);
      return {
        success: true,
        count: devices.length,
        devices: structuredClone(devices),
        state: 'OFFLINE_SYNTHETIC_ONLY',
        nativeBitwigVerified: false,
      };
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'inspect') {
        assert.equal(command.path, 'cursorTrack.endOfDeviceChainInsertionPoint');
        return { success: true, data: { context } };
      }
      if (command.op === 'invoke') {
        assert.equal(command.path, 'cursorTrack.endOfDeviceChainInsertionPoint');
        assert.equal(command.method, 'insertVST3Device');
        assert.deepEqual(command.args, [source.id]);
        assert.equal(command.context, context);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.ok(command.preconditions.some(item => item.path === 'application.projectName' && item.value === scope.project));
        assert.ok(command.preconditions.some(item => item.path === 'project.getRootTrackGroup.channelId' && item.value === scope.projectRootId));
        assert.ok(command.preconditions.some(item => item.path === 'cursorTrack.channelId' && item.value === track.id));
        assert.ok(command.preconditions.some(item => item.path === 'devices.itemCount' && item.value === beforeDevices.length));

        devices = [...devices, structuredClone(insertedDevice)];
        syntheticMutationCount += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const insertResponse = await session.client.callTool({
      name: 'bitwig_insert_device',
      arguments: insertInput,
    });
    assert.equal(insertResponse.isError, false, JSON.stringify(insertResponse.structuredContent));
    assert.equal(insertResponse.structuredContent.success, true);
    assert.equal(insertResponse.structuredContent.verified, true);
    assert.equal(insertResponse.structuredContent.executed, true);
    assert.equal(insertResponse.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(insertResponse.structuredContent.trackId, track.id);
    assert.equal(insertResponse.structuredContent.device.id, insertedDevice.id);
    assert.equal(insertResponse.structuredContent.device.name, expectedDeviceName);
    assert.equal(insertResponse.structuredContent.device.type, 'instrument');
    assert.equal(insertResponse.structuredContent.beforeCount, 2);
    assert.equal(insertResponse.structuredContent.actualCount, 3);
    assert.equal(insertResponse.structuredContent.verificationScope, 'two_later_chain_inventories_exact_append_labels');
    assert.equal(insertResponse.structuredContent.pluginStateVerified, false);
    assert.equal(insertResponse.structuredContent.audioVerified, false);

    const listResponse = await session.client.callTool({
      name: 'bitwig_list_devices',
      arguments: listInput,
    });
    assert.equal(listResponse.isError, false);
    assert.equal(listResponse.structuredContent.success, true);
    assert.equal(listResponse.structuredContent.count, 3);
    assert.equal(listResponse.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(listResponse.structuredContent.devices, [
      ...beforeDevices,
      insertedDevice,
    ]);

    assert.equal(syntheticMutationCount, 1, 'exactly one synthetic insertion occurred');
    assert.equal(commands.filter(command => command.op === 'invoke').length, 1, 'exactly one insertion command was dispatched');
    assert.equal(commands.filter(command => command.op === 'invoke')[0].method, 'insertVST3Device');
    assert.equal(listReads.length, 4, 'two internal pre/post verification inventories plus the separate getter read the chain');
    assert.equal(focusCalls.length, 2, 'the insert route focuses and rechecks the same synthetic track');
    assert.equal(service.bridge.connected, false, 'the SDK fixture remains disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
