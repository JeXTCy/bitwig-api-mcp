import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const trackId = 'synthetic-cursor-navigation-track';
const original = { name: 'Synthetic EQ', position: 0 };
const target = { name: 'Synthetic Compressor', position: 1 };

test('registered bitwig_navigate_device_cursor advances a synthetic cursor and a separate getter confirms the retarget', async () => {
  const navigate = byName.get('bitwig_navigate_device_cursor');
  const getState = byName.get('bitwig_get_cursor_device_state');
  assert.ok(navigate, 'the Full192 registry contains bitwig_navigate_device_cursor');
  assert.ok(getState, 'the Full192 registry contains bitwig_get_cursor_device_state');

  const getArgs = z.object(getState.schema).strict().parse({});
  let cursor = structuredClone(original);
  let contextRevision = 1;
  const calls = [];
  let mutationCount = 0;

  function snapshot() {
    const values = {
      'application.projectName': 'Offline Cursor Navigation',
      'project.getRootTrackGroup.channelId': 'synthetic-navigation-root',
      'project.getRootTrackGroup.exists': true,
      'transport.exists': true,
      'transport.isPlaying': false,
      'transport.isArrangerRecordEnabled': false,
      'transport.isArrangerAutomationWriteEnabled': false,
      'transport.isClipLauncherAutomationWriteEnabled': false,
      'cursorTrack.channelId': trackId,
      'cursorTrack.exists': true,
      'cursorTrack.isPinned': true,
      'cursorDevice.channel.channelId': trackId,
      'cursorDevice.channel.exists': true,
      'cursorDevice.exists': true,
      'cursorDevice.name': cursor.name,
      'cursorDevice.position': cursor.position,
      'cursorDevice.isPinned': true,
      'cursorDevice.isEnabled': true,
      'cursorDevice.isWindowOpen': false,
      'cursorDevice.isExpanded': true,
      'cursorDevice.hasNext': cursor.position === 0,
      'cursorDevice.hasPrevious': cursor.position > 0,
      'deviceProbe.channel.channelId': trackId,
      'deviceProbe.channel.exists': true,
      'deviceProbe.exists': true,
      'deviceProbe.name': original.name,
      'deviceProbe.position': original.position,
      'deviceProbe.isPinned': true,
      'cursorDevice.equals.deviceProbe': cursor.position === original.position,
      'popupBrowser.exists': false,
    };
    return {
      ...values,
      context: `offline-cursor-navigation-${contextRevision}`,
      observedRevisions: Object.fromEntries(Object.keys(values).map(path => [
        path,
        ['cursorDevice.name', 'cursorDevice.position', 'cursorDevice.hasNext', 'cursorDevice.hasPrevious', 'cursorDevice.equals.deviceProbe'].includes(path)
          ? contextRevision
          : 1,
      ])),
      writesRequireExistingPinnedProbeEquality: true,
      devicePersistentIdKnown: false,
      deviceIdentityScope: 'public_cursor_and_independent_pinned_probe_equals_observations',
    };
  }

  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      assert.equal(command.op, 'cursorDeviceControls');

      if (command.action === 'state') {
        const actual = snapshot();
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          action: 'state',
          before: structuredClone(actual),
          actual,
          getterPasses: 2,
          nativeBitwigVerified: false,
        };
      }

      assert.equal(command.action, 'navigate');
      const before = snapshot();
      assert.equal(command.context, before.context, 'navigation uses a fresh cursor context');
      assert.equal(command.direction, 'next');
      assert.equal(command.expectedPosition, target.position);
      assert.equal(command.expectedName, target.name);
      assert.equal(command.acknowledgeCursorRetarget, true);
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      assert.equal(before['cursorDevice.name'], original.name);
      assert.equal(before['cursorDevice.equals.deviceProbe'], true);
      assert.equal(before['cursorDevice.hasNext'], true);
      assert.equal(before['deviceProbe.isPinned'], true);
      for (const path of [
        'transport.isPlaying',
        'transport.isArrangerRecordEnabled',
        'transport.isArrangerAutomationWriteEnabled',
        'transport.isClipLauncherAutomationWriteEnabled',
      ]) assert.equal(before[path], false, `${path} must be inactive in the synthetic fixture`);

      cursor = structuredClone(target);
      contextRevision += 1;
      mutationCount += 1;
      const actual = snapshot();
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        action: 'navigate',
        before,
        actual,
        getterPasses: 2,
        nativeBitwigVerified: false,
        devicePersistentIdKnown: false,
        noAutomaticRetry: true,
        automaticRollback: false,
      };
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const initialRead = await session.client.callTool({ name: getState.name, arguments: getArgs });
    assert.equal(initialRead.isError, false, JSON.stringify(initialRead.structuredContent));
    assert.equal(initialRead.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(initialRead.structuredContent.actual['cursorDevice.name'], original.name);
    assert.equal(initialRead.structuredContent.actual['cursorDevice.position'], original.position);
    assert.equal(initialRead.structuredContent.actual['cursorDevice.equals.deviceProbe'], true);

    const navigateArgs = z.object(navigate.schema).strict().parse({
      context: initialRead.structuredContent.actual.context,
      direction: 'next',
      expectedPosition: target.position,
      expectedName: target.name,
      acknowledgeCursorRetarget: true,
      confirm: true,
      dryRun: false,
    });
    const navigation = await session.client.callTool({ name: navigate.name, arguments: navigateArgs });
    assert.equal(navigation.isError, false, JSON.stringify(navigation.structuredContent));
    assert.equal(navigation.structuredContent.success, true);
    assert.equal(navigation.structuredContent.verified, true);
    assert.equal(navigation.structuredContent.executed, true);
    assert.equal(navigation.structuredContent.executionUnknown, false);
    assert.equal(navigation.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(navigation.structuredContent.actual['cursorDevice.name'], target.name);
    assert.equal(navigation.structuredContent.actual['cursorDevice.position'], target.position);
    assert.equal(navigation.structuredContent.actual['cursorDevice.equals.deviceProbe'], false);
    assert.equal(navigation.structuredContent.actual['cursorDevice.hasNext'], false);
    assert.equal(navigation.structuredContent.actual['cursorDevice.hasPrevious'], true);
    assert.equal(navigation.structuredContent.nativeBitwigVerified, false);

    const afterRead = await session.client.callTool({ name: getState.name, arguments: getArgs });
    assert.equal(afterRead.isError, false, JSON.stringify(afterRead.structuredContent));
    assert.equal(afterRead.structuredContent.success, true);
    assert.equal(afterRead.structuredContent.executed, false);
    assert.equal(afterRead.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(afterRead.structuredContent.actual['cursorDevice.channel.channelId'], trackId);
    assert.equal(afterRead.structuredContent.actual['cursorDevice.name'], target.name);
    assert.equal(afterRead.structuredContent.actual['cursorDevice.position'], target.position);
    assert.equal(afterRead.structuredContent.actual['deviceProbe.name'], original.name);
    assert.equal(afterRead.structuredContent.actual['deviceProbe.position'], original.position);
    assert.equal(afterRead.structuredContent.actual['cursorDevice.equals.deviceProbe'], false);
    assert.equal(afterRead.structuredContent.actual['cursorDevice.hasNext'], false);
    assert.equal(afterRead.structuredContent.actual['cursorDevice.hasPrevious'], true);
    assert.equal(afterRead.structuredContent.actual.devicePersistentIdKnown, false);
    assert.equal(afterRead.structuredContent.nativeBitwigVerified, false);
    assert.equal(mutationCount, 1, 'exactly one synthetic cursor navigation is applied');
    assert.deepEqual(calls.map(({ op, action }) => [op, action]), [
      ['cursorDeviceControls', 'state'],
      ['cursorDeviceControls', 'navigate'],
      ['cursorDeviceControls', 'state'],
    ]);
    assert.equal(service.bridge.connected, false, 'the SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
