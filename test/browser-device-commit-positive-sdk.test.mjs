import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const track = { id: 'synthetic-browser-commit-track' };
const context = 'offline-prepared-browser-device-commit-context';
const expectedSelectedResultName = 'Synthetic Browser Result';
const expectedDeviceName = 'Synthetic Loaded Device';
const originalDevices = [
  { id: 'synthetic-source-device', index: 0, name: 'Source Device', type: 'instrument', enabled: true },
  { id: 'synthetic-reverb-device', index: 1, name: 'Reverb', type: 'audio-effect', enabled: true },
];
const loadedDevice = {
  id: 'synthetic-committed-device',
  index: 1,
  name: expectedDeviceName,
  type: 'instrument',
  enabled: true,
};

test('registered browser-device commit SDK route uses a prepared state, sends one synthetic commit, and a separate device-list getter reads back the chain', async () => {
  const commit = byName.get('bitwig_commit_browser_device');
  const getCommitState = byName.get('bitwig_get_browser_device_commit_state');
  const list = byName.get('bitwig_list_devices');
  assert.ok(commit, 'the Full192 registry contains bitwig_commit_browser_device');
  assert.ok(getCommitState, 'the Full192 registry contains bitwig_get_browser_device_commit_state');
  assert.ok(list, 'the Full192 registry contains bitwig_list_devices');

  const stateInput = z.object(getCommitState.schema).strict().parse({});
  const listInput = z.object(list.schema).strict().parse({ track });
  let devices = structuredClone(originalDevices);
  const commands = [];
  const listReads = [];
  let syntheticCommitCount = 0;

  const service = {
    bridge: {
      connected: false,
      compatible: false,
      state: null,
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.action === 'state') {
        assert.deepEqual(command, { op: 'browserDeviceCommit', action: 'state' });
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          originId: 'offline-prepared-origin',
          placement: 'after',
          context,
          sourcePosition: 0,
          selectedIndexInWindow: 3,
          browser: { selectedResultName: expectedSelectedResultName, selectedIndexInWindow: 3 },
          nativeBitwigVerified: false,
        };
      }
      assert.deepEqual(command, {
        op: 'browserDeviceCommit',
        action: 'commit',
        context,
        expectedSelectedResultName,
        expectedDeviceName,
        confirm: true,
        dryRun: false,
        acknowledgeCommitNoRollback: true,
        allowUnverifiedAudibleImpact: true,
      });

      // This in-memory transition stands in for the extension callback. It is
      // deliberately marked synthetic and makes no claim about Bitwig state.
      devices = [
        originalDevices[0],
        structuredClone(loadedDevice),
        { ...originalDevices[1], index: 2 },
      ];
      syntheticCommitCount += 1;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        verificationScope: 'offline_in_memory_device_chain_only',
        device: structuredClone(loadedDevice),
        nativeBitwigVerified: false,
      };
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
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const stateResponse = await session.client.callTool({
      name: getCommitState.name,
      arguments: stateInput,
    });
    assert.equal(stateResponse.isError, false, JSON.stringify(stateResponse.structuredContent));
    assert.equal(stateResponse.structuredContent.success, true);
    assert.equal(stateResponse.structuredContent.verified, true);
    assert.equal(stateResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(stateResponse.structuredContent.context, context);
    assert.equal(stateResponse.structuredContent.browser.selectedResultName, expectedSelectedResultName);

    const commitInput = z.object(commit.schema).strict().parse({
      context: stateResponse.structuredContent.context,
      expectedSelectedResultName,
      expectedDeviceName,
      confirm: true,
      dryRun: false,
      acknowledgeCommitNoRollback: true,
      allowUnverifiedAudibleImpact: true,
    });
    const commitResponse = await session.client.callTool({
      name: commit.name,
      arguments: commitInput,
    });
    assert.equal(commitResponse.isError, false, JSON.stringify(commitResponse.structuredContent));
    assert.equal(commitResponse.structuredContent.success, true);
    assert.equal(commitResponse.structuredContent.verified, true);
    assert.equal(commitResponse.structuredContent.executed, true);
    assert.equal(commitResponse.structuredContent.executionUnknown, false);
    assert.equal(commitResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(commitResponse.structuredContent.verificationScope, 'offline_in_memory_device_chain_only');
    assert.equal(commitResponse.structuredContent.device.name, expectedDeviceName);
    assert.equal(commitResponse.structuredContent.nativeBitwigVerified, false);

    const listResponse = await session.client.callTool({
      name: list.name,
      arguments: listInput,
    });
    assert.equal(listResponse.isError, false, JSON.stringify(listResponse.structuredContent));
    assert.equal(listResponse.structuredContent.success, true);
    assert.equal(listResponse.structuredContent.count, 3);
    assert.equal(listResponse.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(listResponse.structuredContent.devices, [
      originalDevices[0],
      loadedDevice,
      { ...originalDevices[1], index: 2 },
    ]);

    assert.equal(syntheticCommitCount, 1, 'exactly one synthetic commit transition occurred');
    assert.deepEqual(commands, [
      { op: 'browserDeviceCommit', action: 'state' },
      {
        op: 'browserDeviceCommit',
        action: 'commit',
        context,
        expectedSelectedResultName,
        expectedDeviceName,
        confirm: true,
        dryRun: false,
        acknowledgeCommitNoRollback: true,
        allowUnverifiedAudibleImpact: true,
      },
    ], 'one prepared-state read and exactly one commit request were dispatched');
    assert.equal(listReads.length, 1, 'the independent registered getter reads exactly once');
    assert.equal(listReads[0].id, track.id, 'the independent registered getter reads the same explicit track');
    assert.equal(service.bridge.connected, false, 'the synthetic SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
