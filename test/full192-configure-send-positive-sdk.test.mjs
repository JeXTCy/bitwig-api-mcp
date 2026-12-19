import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const scope = {
  project: 'Offline Send Write Test',
  projectRootId: '00000000-0000-4000-8000-000000000010',
  extensionInstanceId: '00000000-0000-4000-8000-000000000011',
  buildId: 'a'.repeat(64),
};
const track = { id: 'track-01' };
const sendPath = 'tracks.0.sends.0';
const target = {
  path: 'tracks.0',
  expectedChannelId: track.id,
  sendIndex: 0,
  expectedSendName: 'FX 1',
};
const contexts = {
  sendMode: 'synthetic-send-mode-context',
  enabled: 'synthetic-send-enabled-context',
};

function stateResult(values) {
  const observed = new Map([
    ['project.getRootTrackGroup.channelId', scope.projectRootId],
    ['application.projectName', scope.project],
    ['project.getRootTrackGroup.exists', true],
    ['tracks.0.exists', true],
    ['tracks.0.channelId', track.id],
    ['tracks.0.name', 'Synthetic Bass'],
    ['tracks.0.sendBank.exists', true],
    ['tracks.0.sendBank.scrollPosition', 0],
    ['tracks.0.sendBank.itemCount', 1],
    [`${sendPath}.exists`, true],
    [`${sendPath}.name`, 'FX 1'],
    [`${sendPath}.hasAutomation`, false],
    [`${sendPath}.sendMode`, values.sendMode],
    [`${sendPath}.isEnabled`, values.enabled],
    ['transport.isPlaying', false],
    ['transport.isArrangerRecordEnabled', false],
    ['transport.isArrangerAutomationWriteEnabled', false],
    ['transport.isClipLauncherAutomationWriteEnabled', false],
  ]);
  const preconditions = [...observed].map(([path, value]) => ({ path, value, observedRevision: 1 }));
  const activityPaths = [
    `${sendPath}.hasAutomation`,
    'transport.isPlaying',
    'transport.isArrangerRecordEnabled',
    'transport.isArrangerAutomationWriteEnabled',
    'transport.isClipLauncherAutomationWriteEnabled',
  ];

  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    sendControlsVersion: 1,
    getterPasses: 2,
    destinationIdentityVerified: false,
    data: {
      project: scope.project,
      projectRootId: scope.projectRootId,
      path: target.path,
      channelId: target.expectedChannelId,
      sendIndex: target.sendIndex,
      sendName: target.expectedSendName,
      sendPath,
      identity: Object.fromEntries(preconditions
        .filter(item => item.path !== `${sendPath}.sendMode` && item.path !== `${sendPath}.isEnabled`)
        .map(item => [item.path, [item.value, item.observedRevision]])),
      contexts,
      values: { ...values },
      level: 0.4,
      isPreFader: false,
      preconditions,
      activity: Object.fromEntries(activityPaths.map(path => [path, observed.get(path)])),
    },
  };
}

test('bitwig_configure_send updates one synthetic value and a separate SDK read returns it', async () => {
  const definition = definitions.find(item => item.name === 'bitwig_configure_send');
  assert.ok(definition, 'the Full192 registry contains bitwig_configure_send');

  const updateArgs = z.object(definition.schema).strict().parse({
    expectedScope: scope,
    request: {
      action: 'update',
      ...target,
      expectedCurrent: { sendMode: 'AUTO', enabled: true },
      changes: { sendMode: 'PRE' },
      confirm: true,
      dryRun: false,
    },
  });
  const readArgs = z.object(definition.schema).strict().parse({
    expectedScope: scope,
    request: { action: 'read', ...target },
  });

  const values = { sendMode: 'AUTO', enabled: true };
  const stateReads = [];
  const setterCalls = [];
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: {
        buildId: scope.buildId,
        extensionInstanceId: scope.extensionInstanceId,
        sendControlsVersion: 1,
      },
    },
    async call(command) {
      if (command.op === 'sendControlsState') {
        stateReads.push(structuredClone(command));
        return stateResult(values);
      }
      if (command.op === 'set') {
        setterCalls.push(structuredClone(command));
        assert.equal(command.path, `${sendPath}.sendMode`);
        assert.equal(command.expectedCurrent, 'AUTO');
        assert.equal(command.value, 'PRE');
        assert.equal(command.context, contexts.sendMode);
        values.sendMode = command.value;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          getterPasses: 2,
          target: command.path,
          context: command.context,
          actual: values.sendMode,
        };
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const updateResponse = await session.client.callTool({
      name: 'bitwig_configure_send',
      arguments: updateArgs,
    });
    assert.equal(updateResponse.isError, false, JSON.stringify(updateResponse.structuredContent));
    const updated = updateResponse.structuredContent;
    assert.equal(updated.success, true);
    assert.equal(updated.verified, true);
    assert.equal(updated.executed, true);
    assert.equal(updated.executionUnknown, false);
    assert.equal(updated.state, 'TARGET_STATE_VERIFIED');
    assert.deepEqual(updated.previous, { sendMode: 'AUTO', enabled: true });
    assert.deepEqual(updated.values, { sendMode: 'PRE', enabled: true });
    assert.equal(updated.levelObservedUnchanged, true);
    assert.equal(updated.persistenceVerified, false);

    const readResponse = await session.client.callTool({
      name: 'bitwig_configure_send',
      arguments: readArgs,
    });
    assert.equal(readResponse.isError, false);
    const readback = readResponse.structuredContent;
    assert.equal(readback.success, true);
    assert.equal(readback.verified, true);
    assert.equal(readback.executed, false);
    assert.equal(readback.state, 'TARGET_STATE_VERIFIED');
    assert.deepEqual(readback.values, { sendMode: 'PRE', enabled: true });
    assert.equal(stateReads.length, 4, 'update performs three state reads and the separate SDK read performs one');
    assert.equal(setterCalls.length, 1, 'exactly one synthetic send-mode setter was used');
    assert.equal(setterCalls[0].path, `${sendPath}.sendMode`);
    assert.equal(setterCalls[0].expectedExtensionInstanceId, scope.extensionInstanceId);
  } finally {
    await session.close();
  }
});
