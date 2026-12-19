import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Cursor Device View Test';
const projectRootId = '00000000-0000-4000-8000-000000000090';
const buildId = 'c'.repeat(64);
const extensionInstanceId = '00000000-0000-4000-8000-000000000091';
const trackId = 'track-device-view-01';
const deviceName = 'Synthetic Instrument';
const sessionId = 'synthetic-cursor-device-session';
const targetPath = 'cursorDevice.isWindowOpen';
const propertyPath = { window: targetPath, expanded: 'cursorDevice.isExpanded' };

function stateValues({ windowOpen, expanded }) {
  return {
    'application.projectName': project,
    'project.getRootTrackGroup.channelId': projectRootId,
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
    'cursorDevice.position': 0,
    'cursorDevice.isPinned': true,
    'cursorDevice.isEnabled': true,
    'cursorDevice.isWindowOpen': windowOpen,
    'cursorDevice.isExpanded': expanded,
    'cursorDevice.hasNext': true,
    'cursorDevice.hasPrevious': false,
    'deviceProbe.channel.channelId': trackId,
    'deviceProbe.channel.exists': true,
    'deviceProbe.exists': true,
    'deviceProbe.name': deviceName,
    'deviceProbe.position': 0,
    'deviceProbe.isPinned': true,
    'cursorDevice.equals.deviceProbe': true,
    'popupBrowser.exists': false,
  };
}

test('bitwig_set_cursor_device_view updates one synthetic Boolean and the separate SDK state reader observes it', async () => {
  const setter = definitions.find(item => item.name === 'bitwig_set_cursor_device_view');
  const getter = definitions.find(item => item.name === 'bitwig_get_cursor_device_state');
  assert.ok(setter, 'the Full192 registry contains bitwig_set_cursor_device_view');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_cursor_device_state');

  const revisions = Object.fromEntries(Object.keys(stateValues({ windowOpen: false, expanded: false })).map(path => [path, 1]));
  let windowOpen = false;
  let expanded = false;
  const calls = [];
  let syntheticMutationCount = 0;

  function snapshot() {
    const values = stateValues({ windowOpen, expanded });
    const observedRevisions = { ...revisions };
    const context = JSON.stringify([
      sessionId,
      ['cursorTrack', trackId],
      ['cursorDevice', deviceName, 0],
      ['deviceProbe', deviceName, 0],
      values,
      observedRevisions,
    ]);
    return {
      ...values,
      context,
      observedRevisions,
      writesRequireExistingPinnedProbeEquality: true,
      devicePersistentIdKnown: false,
      deviceIdentityScope: 'public_cursor_and_independent_pinned_probe_equals_observations',
    };
  }

  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'cursorDeviceControls' && command.action === 'view') {
        const before = snapshot();
        const path = propertyPath[command.property];
        assert.ok(path, 'the selected view property has a registered target');
        assert.equal(command.context, before.context);
        assert.equal(command.expectedCurrent, before[path]);
        assert.equal(command.expectedCurrent, false);
        assert.equal(command.value, true);
        assert.equal(command.confirm, true);
        assert.equal(command.acknowledgeViewChange, true);
        assert.equal(command.dryRun, false);

        if (command.property === 'window') windowOpen = command.value;
        else expanded = command.value;
        revisions[path] += 1;
        syntheticMutationCount += 1;
        const actual = snapshot();
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          guardExecutionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          action: 'view',
          target: path,
          previous: command.expectedCurrent,
          requested: command.value,
          before,
          actual,
          actualSnapshotPhase: 'later_readback',
          noOp: false,
          getterPasses: 2,
          audioVerified: false,
          undoVerified: false,
          devicePersistentIdKnown: false,
          pluginWindowVisuallyVerified: false,
          insertionVerified: false,
          browserTargetReusableByBrowserLoad: false,
          allNewDeviceMetadataCallbackConfirmed: false,
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'cursorDeviceControls' && command.action === 'state') {
        const actual = snapshot();
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          guardExecutionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          action: 'state',
          target: null,
          previous: null,
          requested: null,
          before: structuredClone(actual),
          actual,
          actualSnapshotPhase: 'later_readback',
          noOp: false,
          getterPasses: 2,
          audioVerified: false,
          undoVerified: false,
          devicePersistentIdKnown: false,
          pluginWindowVisuallyVerified: false,
          insertionVerified: false,
          browserTargetReusableByBrowserLoad: false,
          allNewDeviceMetadataCallbackConfirmed: false,
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic cursor-device operation: ${command.op}/${command.action}`);
    },
  };
  const getArgs = z.object(getter.schema).strict().parse({});
  const session = await connectOfflineMcpClient(service);

  try {
    const initialRead = await session.client.callTool({
      name: 'bitwig_get_cursor_device_state',
      arguments: getArgs,
    });
    assert.equal(initialRead.isError, false);
    assert.equal(initialRead.structuredContent.actual[targetPath], false);
    assert.equal(initialRead.structuredContent.actual['cursorDevice.isExpanded'], false);
    assert.equal(initialRead.structuredContent.actual['cursorDevice.equals.deviceProbe'], true);

    const setArgs = z.object(setter.schema).strict().parse({
      context: initialRead.structuredContent.actual.context,
      expectedCurrent: false,
      value: true,
      property: 'window',
      confirm: true,
      acknowledgeViewChange: true,
      dryRun: false,
    });
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_cursor_device_view',
      arguments: setArgs,
    });
    assert.equal(setResponse.isError, false);
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.verified, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(setResponse.structuredContent.target, targetPath);
    assert.equal(setResponse.structuredContent.previous, false);
    assert.equal(setResponse.structuredContent.requested, true);
    assert.equal(setResponse.structuredContent.actual[targetPath], true);
    assert.equal(setResponse.structuredContent.actual.observedRevisions[targetPath], 2);
    assert.equal(setResponse.structuredContent.actual['cursorDevice.isExpanded'], false);
    assert.equal(setResponse.structuredContent.pluginWindowVisuallyVerified, false);
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const readResponse = await session.client.callTool({
      name: 'bitwig_get_cursor_device_state',
      arguments: getArgs,
    });
    assert.equal(readResponse.isError, false);
    assert.equal(readResponse.structuredContent.success, true);
    assert.equal(readResponse.structuredContent.action, 'state');
    assert.equal(readResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(readResponse.structuredContent.actual[targetPath], true);
    assert.equal(readResponse.structuredContent.actual['cursorDevice.isExpanded'], false);
    assert.equal(readResponse.structuredContent.actual['cursorDevice.isEnabled'], true);
    assert.equal(readResponse.structuredContent.actual['cursorDevice.equals.deviceProbe'], true);
    assert.equal(readResponse.structuredContent.actual.observedRevisions[targetPath], 2);
    assert.equal(readResponse.structuredContent.pluginWindowVisuallyVerified, false);
    assert.equal(readResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(syntheticMutationCount, 1);
    assert.deepEqual(calls.map(command => [command.op, command.action]), [
      ['cursorDeviceControls', 'state'],
      ['cursorDeviceControls', 'view'],
      ['cursorDeviceControls', 'state'],
    ]);
  } finally {
    await session.close();
  }
});
