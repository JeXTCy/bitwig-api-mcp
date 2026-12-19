import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const contextBefore = 'synthetic-cursor-device-context-before';
const trackId = 'synthetic-cursor-track-id';
const deviceName = 'Synthetic EQ+';
const devicePosition = 2;
const fixtureValues = {
  'application.projectName': 'Offline Cursor Device Test',
  'project.getRootTrackGroup.channelId': 'synthetic-cursor-project-root',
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
  'cursorDevice.name': deviceName,
  'cursorDevice.position': devicePosition,
  'cursorDevice.isPinned': true,
  'cursorDevice.isEnabled': true,
  'cursorDevice.isWindowOpen': false,
  'cursorDevice.isExpanded': true,
  'cursorDevice.hasNext': true,
  'cursorDevice.hasPrevious': true,
  'deviceProbe.channel.channelId': trackId,
  'deviceProbe.channel.exists': true,
  'deviceProbe.exists': true,
  'deviceProbe.name': deviceName,
  'deviceProbe.position': devicePosition,
  'deviceProbe.isPinned': true,
  'cursorDevice.equals.deviceProbe': true,
  'popupBrowser.exists': false,
};
const unchangedPaths = Object.keys(fixtureValues).filter(path => path !== 'cursorDevice.isEnabled');

function snapshot(values, context, enabledRevision) {
  const observedRevisions = Object.fromEntries(Object.keys(values).map(path => [
    path,
    path === 'cursorDevice.isEnabled' ? enabledRevision : 1,
  ]));
  return {
    ...structuredClone(values),
    context,
    observedRevisions,
    writesRequireExistingPinnedProbeEquality: true,
    devicePersistentIdKnown: false,
    deviceIdentityScope: 'public_cursor_and_independent_pinned_probe_equals_observations',
  };
}

test('registered cursor-device enabled setter preserves synthetic device identity and a separate SDK state read confirms it', async () => {
  const setter = byName.get('bitwig_set_cursor_device_enabled');
  const getter = byName.get('bitwig_get_cursor_device_state');
  assert.ok(setter, 'the Full192 registry contains bitwig_set_cursor_device_enabled');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_cursor_device_state');

  const setInput = z.object(setter.schema).strict().parse({
    context: contextBefore,
    expectedCurrent: true,
    value: false,
    confirm: true,
    allowUnverifiedAudibleImpact: true,
    dryRun: false,
  });
  const getInput = z.object(getter.schema).strict().parse({});
  let values = structuredClone(fixtureValues);
  let currentContext = contextBefore;
  let enabledRevision = 1;
  const calls = [];
  let syntheticMutationCount = 0;

  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op !== 'cursorDeviceControls') {
        throw new Error(`unexpected synthetic service operation: ${command.op}`);
      }

      if (command.action === 'enabled') {
        assert.equal(command.context, currentContext);
        assert.equal(command.expectedCurrent, values['cursorDevice.isEnabled']);
        assert.equal(command.value, false);
        assert.equal(command.confirm, true);
        assert.equal(command.allowUnverifiedAudibleImpact, true);
        assert.equal(command.dryRun, false);
        assert.equal(values['cursorDevice.equals.deviceProbe'], true);
        assert.equal(values['cursorDevice.isPinned'], true);
        assert.equal(values['deviceProbe.isPinned'], true);
        for (const path of [
          'transport.isPlaying',
          'transport.isArrangerRecordEnabled',
          'transport.isArrangerAutomationWriteEnabled',
          'transport.isClipLauncherAutomationWriteEnabled',
        ]) assert.equal(values[path], false, `${path} must be inactive before the synthetic write`);

        const before = snapshot(values, currentContext, enabledRevision);
        values['cursorDevice.isEnabled'] = command.value;
        enabledRevision += 1;
        currentContext = 'synthetic-cursor-device-context-after-enabled-change';
        syntheticMutationCount += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          guardExecutionUnknown: false,
          action: 'enabled',
          state: 'OFFLINE_SYNTHETIC_ONLY',
          target: 'cursorDevice.isEnabled',
          previous: command.expectedCurrent,
          requested: command.value,
          before,
          actual: snapshot(values, currentContext, enabledRevision),
          noOp: false,
          getterPasses: 2,
          audioVerified: false,
          undoVerified: false,
          devicePersistentIdKnown: false,
          noAutomaticRetry: true,
          automaticRollback: false,
          nativeBitwigVerified: false,
        };
      }

      if (command.action === 'state') {
        const current = snapshot(values, currentContext, enabledRevision);
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          guardExecutionUnknown: false,
          action: 'state',
          state: 'OFFLINE_SYNTHETIC_ONLY',
          before: current,
          actual: current,
          noOp: false,
          getterPasses: 2,
          devicePersistentIdKnown: false,
          nativeBitwigVerified: false,
        };
      }

      throw new Error(`unexpected synthetic cursor-device action: ${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_cursor_device_enabled',
      arguments: setInput,
    });
    assert.equal(setResponse.isError, false, JSON.stringify(setResponse.structuredContent));
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.verified, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(setResponse.structuredContent.target, 'cursorDevice.isEnabled');
    assert.equal(setResponse.structuredContent.previous, true);
    assert.equal(setResponse.structuredContent.requested, false);
    assert.equal(setResponse.structuredContent.actual['cursorDevice.isEnabled'], false);
    assert.equal(setResponse.structuredContent.actual.observedRevisions['cursorDevice.isEnabled'], 2);
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);
    for (const path of unchangedPaths) {
      assert.deepEqual(setResponse.structuredContent.actual[path], fixtureValues[path], `${path} remains unchanged`);
    }

    const stateResponse = await session.client.callTool({
      name: 'bitwig_get_cursor_device_state',
      arguments: getInput,
    });
    assert.equal(stateResponse.isError, false);
    assert.equal(stateResponse.structuredContent.success, true);
    assert.equal(stateResponse.structuredContent.verified, true);
    assert.equal(stateResponse.structuredContent.executed, false);
    assert.equal(stateResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(stateResponse.structuredContent.actual['cursorDevice.isEnabled'], false);
    assert.equal(stateResponse.structuredContent.actual['cursorDevice.name'], deviceName);
    assert.equal(stateResponse.structuredContent.actual['cursorDevice.position'], devicePosition);
    assert.equal(stateResponse.structuredContent.actual['cursorDevice.channel.channelId'], trackId);
    assert.equal(stateResponse.structuredContent.actual['deviceProbe.channel.channelId'], trackId);
    assert.equal(stateResponse.structuredContent.actual['cursorDevice.equals.deviceProbe'], true);
    assert.equal(stateResponse.structuredContent.actual.devicePersistentIdKnown, false);
    assert.equal(stateResponse.structuredContent.nativeBitwigVerified, false);
    for (const path of unchangedPaths) {
      assert.deepEqual(stateResponse.structuredContent.actual[path], fixtureValues[path], `${path} remains unchanged in the separate state read`);
    }

    assert.equal(syntheticMutationCount, 1, 'exactly one synthetic enabled setter was applied');
    assert.deepEqual(calls, [
      { op: 'cursorDeviceControls', action: 'enabled', ...setInput },
      { op: 'cursorDeviceControls', action: 'state', ...getInput },
    ]);
    assert.equal(service.bridge.connected, false, 'the offline SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
