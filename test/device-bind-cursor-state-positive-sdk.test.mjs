import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Device Bind Readback';
const projectRootId = 'offline-root-track';
const track = { id: 'track-01' };
const device = { id: 'device-02' };
const extensionInstanceId = '00000000-0000-4000-8000-000000000192';
const buildId = 'a'.repeat(64);
const source = { handle: 'tracks.0.devices.0', name: 'Synthetic EQ', position: 0 };
const target = { handle: 'tracks.0.devices.1', name: 'Synthetic Compressor', position: 1 };

function cursorSnapshot(bound, revision) {
  const values = {
    'application.projectName': project,
    'project.getRootTrackGroup.channelId': projectRootId,
    'project.getRootTrackGroup.exists': true,
    'transport.exists': true,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false,
    'cursorTrack.channelId': track.id,
    'cursorTrack.exists': true,
    'cursorTrack.isPinned': true,
    'cursorDevice.channel.channelId': track.id,
    'cursorDevice.channel.exists': true,
    'cursorDevice.exists': true,
    'cursorDevice.name': bound.name,
    'cursorDevice.position': bound.position,
    'cursorDevice.isPinned': true,
    'cursorDevice.isEnabled': true,
    'cursorDevice.isWindowOpen': false,
    'cursorDevice.isExpanded': true,
    'cursorDevice.hasNext': bound.position === source.position,
    'cursorDevice.hasPrevious': bound.position > 0,
    'deviceProbe.channel.channelId': track.id,
    'deviceProbe.channel.exists': true,
    'deviceProbe.exists': true,
    'deviceProbe.name': bound.name,
    'deviceProbe.position': bound.position,
    'deviceProbe.isPinned': true,
    'cursorDevice.equals.deviceProbe': true,
    'popupBrowser.exists': false,
  };
  return {
    ...values,
    context: `offline-cursor-device-${bound.position}`,
    observedRevisions: Object.fromEntries(Object.keys(values).map(path => [path, path === 'cursorDevice.position' ? revision : 1])),
    writesRequireExistingPinnedProbeEquality: true,
    devicePersistentIdKnown: false,
    deviceIdentityScope: 'public_cursor_and_independent_pinned_probe_equals_observations',
  };
}

test('registered bitwig_bind_device changes a synthetic cursor and a separate cursor-state SDK getter confirms the binding', async () => {
  const bind = definitions.find(definition => definition.name === 'bitwig_bind_device');
  const getState = definitions.find(definition => definition.name === 'bitwig_get_cursor_device_state');
  assert.ok(bind, 'the Full192 registry contains bitwig_bind_device');
  assert.ok(getState, 'the Full192 registry contains bitwig_get_cursor_device_state');

  const bindInput = z.object(bind.schema).strict().parse({ track, device });
  const stateInput = z.object(getState.schema).strict().parse({});
  let bound = structuredClone(source);
  let revision = 1;
  const resolvedDevices = [];
  const invocations = [];
  const stateReads = [];
  const service = {
    bridge: {
      connected: false,
      compatible: false,
      state: null,
    },
    async device(actualTrack, actualDevice) {
      resolvedDevices.push({ track: structuredClone(actualTrack), device: structuredClone(actualDevice) });
      assert.deepEqual(actualTrack, bindInput.track);
      assert.deepEqual(actualDevice, bindInput.device);
      return structuredClone(target);
    },
    async invoke(...args) {
      invocations.push(structuredClone(args));
      assert.deepEqual(args, [
        'cursorDevice',
        'selectDevice',
        [{ handle: target.handle }],
        `cursorDevice.equals.${target.handle}`,
        true,
      ], 'bind uses the explicit track/device identity and an equals witness');
      const previous = structuredClone(bound);
      bound = structuredClone(target);
      revision += 1;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        previous,
        actual: cursorSnapshot(bound, revision),
        nativeBitwigVerified: false,
      };
    },
    async call(command) {
      stateReads.push(structuredClone(command));
      assert.deepEqual(command, { op: 'cursorDeviceControls', action: 'state' });
      const snapshot = cursorSnapshot(bound, revision);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        action: 'state',
        before: structuredClone(snapshot),
        actual: snapshot,
        getterPasses: 2,
        devicePersistentIdKnown: false,
        nativeBitwigVerified: false,
      };
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const before = await session.client.callTool({ name: getState.name, arguments: stateInput });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.nativeBitwigVerified, false);
    assert.equal(before.structuredContent.actual['cursorDevice.name'], source.name);
    assert.equal(before.structuredContent.actual['cursorDevice.position'], source.position);

    const bindResult = await session.client.callTool({ name: bind.name, arguments: bindInput });
    assert.equal(bindResult.isError, false, JSON.stringify(bindResult.structuredContent));
    assert.equal(bindResult.structuredContent.success, true);
    assert.equal(bindResult.structuredContent.verified, true);
    assert.equal(bindResult.structuredContent.executed, true);
    assert.equal(bindResult.structuredContent.executionUnknown, false);
    assert.equal(bindResult.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(bindResult.structuredContent.actual['cursorDevice.name'], target.name);
    assert.equal(bindResult.structuredContent.actual['cursorDevice.position'], target.position);
    assert.equal(bindResult.structuredContent.actual['cursorDevice.equals.deviceProbe'], true);
    assert.equal(bindResult.structuredContent.nativeBitwigVerified, false);

    const after = await session.client.callTool({ name: getState.name, arguments: stateInput });
    assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
    assert.equal(after.structuredContent.success, true);
    assert.equal(after.structuredContent.verified, true);
    assert.equal(after.structuredContent.executed, false);
    assert.equal(after.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(after.structuredContent.actual['cursorDevice.channel.channelId'], track.id);
    assert.equal(after.structuredContent.actual['cursorDevice.name'], target.name);
    assert.equal(after.structuredContent.actual['cursorDevice.position'], target.position);
    assert.equal(after.structuredContent.actual['deviceProbe.name'], target.name);
    assert.equal(after.structuredContent.actual['deviceProbe.position'], target.position);
    assert.equal(after.structuredContent.actual['cursorDevice.equals.deviceProbe'], true);
    assert.equal(after.structuredContent.actual.devicePersistentIdKnown, false);
    assert.equal(after.structuredContent.nativeBitwigVerified, false);

    assert.deepEqual(resolvedDevices, [{ track: bindInput.track, device: bindInput.device }]);
    assert.equal(invocations.length, 1, 'the binding sends exactly one synthetic cursor selection');
    assert.deepEqual(stateReads, [
      { op: 'cursorDeviceControls', action: 'state' },
      { op: 'cursorDeviceControls', action: 'state' },
    ], 'the independent getter runs before and after binding and performs no mutation');
    assert.equal(service.bridge.connected, false, 'the SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
