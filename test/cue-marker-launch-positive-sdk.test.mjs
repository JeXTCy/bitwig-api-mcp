import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const projectIdentity = { project: 'Offline Cue Marker Launch', projectRootId: 'offline-cue-root' };
const extensionScope = {
  buildId: 'e'.repeat(64),
  extensionInstanceId: '00000000-0000-4000-8000-000000000220',
};
const expectedScope = { ...projectIdentity, ...extensionScope };
const marker = { index: 2, name: 'Synthetic Bridge', positionBeats: 32 };
const targetPosition = marker.positionBeats + 0.25;

function transportPage(position, playing, revision) {
  const values = [
    ['transport.getPosition', position],
    ['transport.isPlaying', playing],
    ['transport.playPosition', position],
  ];
  const entries = values.map(([target, value]) => {
    const sample = {
      target,
      context: `offline-cue-getter:${target}:revision-${revision}`,
      value,
      observedRevision: revision,
    };
    return { target, verified: true, state: 'PUBLIC_GETTER_READ', sample };
  });
  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_READBACK',
    projectIdentity,
    data: Object.fromEntries(entries.map(entry => [entry.target, entry.sample])),
    entries,
    coverage: {
      prefix: 'transport.',
      offset: 0,
      limit: 256,
      totalRegisteredValues: entries.length,
      returnedEntries: entries.length,
      nextOffset: null,
      valuesRead: entries.length,
      unavailableTargets: 0,
      failedValues: 0,
    },
    nativeBitwigVerified: false,
  };
}

test('registered cue marker launch starts one synthetic transport and separate getter confirms target proximity', async () => {
  const launchTool = byName.get('bitwig_launch_cue_marker');
  const transportTool = byName.get('bitwig_transport');
  assert.ok(launchTool, 'Full192 registry contains bitwig_launch_cue_marker');
  assert.ok(transportTool, 'Full192 registry contains bitwig_transport');

  let playing = false;
  let position = 0;
  let revision = 1;
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    syntheticOnly: true,
    state: extensionScope,
  };
  const service = {
    bridge,
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'cueLaunch' && command.action === 'state') {
        const actual = {
          'application.projectName': projectIdentity.project,
          'project.getRootTrackGroup.channelId': projectIdentity.projectRootId,
          'transport.exists': true,
          'transport.isPlaying': playing,
          'transport.isArrangerRecordEnabled': false,
          'transport.isArrangerOverdubEnabled': false,
          'transport.isClipLauncherOverdubEnabled': false,
          'transport.isArrangerAutomationWriteEnabled': false,
          'transport.isClipLauncherAutomationWriteEnabled': false,
          'transport.getPosition': position,
          'transport.playPosition': position,
          positionRevision: revision,
          playPositionRevision: revision,
        };
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OBSERVED_STATE_READ',
          context: `offline-cue-context-${revision}`,
          expectedScope,
          actual,
          markers: [structuredClone(marker)],
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'cueLaunch' && command.action === 'launch') {
        assert.deepEqual(command.expectedScope, expectedScope);
        assert.equal(command.context, 'offline-cue-context-1');
        assert.equal(command.index, marker.index);
        assert.equal(command.expectedName, marker.name);
        assert.equal(command.expectedMarkerPositionBeats, marker.positionBeats);
        assert.equal(command.expectedPlaying, false);
        assert.equal(command.quantized, false);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        playing = true;
        position = targetPosition;
        revision += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          actual: {
            'transport.isPlaying': playing,
            'transport.getPosition': position,
            'transport.playPosition': position,
            positionRevision: revision,
            playPositionRevision: revision,
          },
          getterPasses: 2,
          noAutomaticRetry: true,
          nativeBitwigVerified: false,
          audioVerified: false,
          persistenceVerified: false,
        };
      }
      if (command.op === 'sessionSnapshot' && command.path === 'transport.') {
        assert.deepEqual(command, { op: 'sessionSnapshot', path: 'transport.', offset: 0, limit: 256 });
        return transportPage(position, playing, revision);
      }
      if (command.op === 'projectIdentity') {
        return { success: true, verified: true, executed: false, executionUnknown: false, data: projectIdentity };
      }
      throw new Error(`unexpected synthetic cue/transport operation: ${command.op}/${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const state = await session.client.callTool({
      name: launchTool.name,
      arguments: z.object(launchTool.schema).strict().parse({ request: { action: 'state' } }),
    });
    assert.equal(state.isError, false, JSON.stringify(state.structuredContent));
    assert.equal(state.structuredContent.actual['transport.isPlaying'], false);
    assert.deepEqual(state.structuredContent.markers, [marker]);

    const launched = await session.client.callTool({
      name: launchTool.name,
      arguments: z.object(launchTool.schema).strict().parse({
        request: {
          action: 'launch',
          expectedScope,
          context: state.structuredContent.context,
          index: marker.index,
          expectedName: marker.name,
          expectedMarkerPositionBeats: marker.positionBeats,
          expectedPlaying: state.structuredContent.actual['transport.isPlaying'],
          quantized: false,
          targetWindowBeats: 1,
          confirm: true,
          acknowledgePlaybackStartOrJump: true,
          acknowledgeUnverifiedMarkerIdentity: true,
          acknowledgeNoAutomaticRollback: true,
          dryRun: false,
        },
      }),
    });
    assert.equal(launched.isError, false, JSON.stringify(launched.structuredContent));
    assert.equal(launched.structuredContent.success, true);
    assert.equal(launched.structuredContent.verified, true);
    assert.equal(launched.structuredContent.executed, true);
    assert.equal(launched.structuredContent.executionUnknown, false);
    assert.equal(launched.structuredContent.actual['transport.isPlaying'], true);
    assert.equal(launched.structuredContent.actual['transport.getPosition'], targetPosition);
    assert.equal(launched.structuredContent.nativeBitwigVerified, false);

    const readback = await session.client.callTool({
      name: transportTool.name,
      arguments: z.object(transportTool.schema).strict().parse({ action: 'get' }),
    });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
    assert.equal(readback.structuredContent.success, true);
    assert.equal(readback.structuredContent.verified, true);
    assert.equal(readback.structuredContent.executed, false);
    assert.equal(readback.structuredContent.data['transport.isPlaying'].value, true);
    assert.equal(readback.structuredContent.data['transport.getPosition'].value, targetPosition);
    assert.equal(readback.structuredContent.data['transport.playPosition'].value, targetPosition);
    assert.equal(readback.structuredContent.data['transport.getPosition'].observedRevision, revision);
    assert.equal(readback.structuredContent.data['transport.playPosition'].observedRevision, revision);
    assert.deepEqual(commands.map(command => [command.op, command.action]), [
      ['cueLaunch', 'state'],
      ['cueLaunch', 'launch'],
      ['sessionSnapshot', undefined],
      ['projectIdentity', undefined],
    ]);
    assert.equal(bridge.syntheticOnly, true);
  } finally {
    await session.close();
  }
});
