import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const projectIdentity = { project: 'Offline Restart Playback', projectRootId: 'offline-restart-root' };
const extensionScope = {
  buildId: 'b'.repeat(64),
  extensionInstanceId: '00000000-0000-4000-8000-000000000219',
};
const expectedScope = { ...projectIdentity, ...extensionScope };
const playStartPosition = 8;
const beforePosition = 16;
const restartedPosition = playStartPosition + 0.5;

function snapshot(position, revision) {
  const values = [
    ['transport.getPosition', position],
    ['transport.isPlaying', true],
    ['transport.playPosition', position],
    ['transport.playStartPosition', playStartPosition],
  ];
  const entries = values.map(([target, value]) => {
    const sample = {
      target,
      context: `offline-restart-getter:${target}:revision-${revision}`,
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

test('registered restart transport route restarts one synthetic transport and separate getter confirms playback near the play-start position', async () => {
  const restartTool = byName.get('bitwig_restart_transport');
  const transportTool = byName.get('bitwig_transport');
  assert.ok(restartTool, 'Full192 registry contains bitwig_restart_transport');
  assert.ok(transportTool, 'Full192 registry contains bitwig_transport');

  let position = beforePosition;
  let playing = true;
  let playStart = playStartPosition;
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
      if (command.op === 'transportRestart' && command.action === 'state') {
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
          'transport.playStartPosition': playStart,
          positionRevision: revision,
          playPositionRevision: revision,
        };
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OBSERVED_STATE_READ',
          context: `offline-restart-context-${revision}`,
          expectedScope,
          actual,
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'transportRestart' && command.action === 'restart') {
        assert.deepEqual(command.expectedScope, expectedScope);
        assert.equal(command.context, 'offline-restart-context-1');
        assert.equal(command.expectedPlaying, true);
        assert.equal(command.expectedPlayStartBeats, playStartPosition);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.equal(playing, true, 'synthetic transport begins in the playing state');
        assert.equal(position, beforePosition, 'synthetic transport begins outside the restart target window');
        position = restartedPosition;
        playStart = playStartPosition;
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
            'transport.playStartPosition': playStart,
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
        return snapshot(position, revision);
      }
      if (command.op === 'projectIdentity') {
        return { success: true, verified: true, executed: false, executionUnknown: false, data: projectIdentity };
      }
      throw new Error(`unexpected synthetic transport operation: ${command.op}/${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const state = await session.client.callTool({
      name: restartTool.name,
      arguments: z.object(restartTool.schema).strict().parse({ request: { action: 'state' } }),
    });
    assert.equal(state.isError, false, JSON.stringify(state.structuredContent));
    assert.equal(state.structuredContent.actual['transport.isPlaying'], true);
    assert.equal(state.structuredContent.actual['transport.getPosition'], beforePosition);
    assert.equal(state.structuredContent.actual['transport.playStartPosition'], playStartPosition);

    const restarted = await session.client.callTool({
      name: restartTool.name,
      arguments: z.object(restartTool.schema).strict().parse({
        request: {
          action: 'restart',
          expectedScope,
          context: state.structuredContent.context,
          expectedPlaying: state.structuredContent.actual['transport.isPlaying'],
          expectedPlayStartBeats: state.structuredContent.actual['transport.playStartPosition'],
          targetWindowBeats: 1,
          confirm: true,
          acknowledgePlaybackStartOrInterruption: true,
          acknowledgeObservedTargetOnly: true,
          acknowledgeNoAutomaticRollback: true,
          dryRun: false,
        },
      }),
    });
    assert.equal(restarted.isError, false, JSON.stringify(restarted.structuredContent));
    assert.equal(restarted.structuredContent.success, true);
    assert.equal(restarted.structuredContent.verified, true);
    assert.equal(restarted.structuredContent.executed, true);
    assert.equal(restarted.structuredContent.executionUnknown, false);
    assert.equal(restarted.structuredContent.noAutomaticRetry, true);
    assert.equal(restarted.structuredContent.actual['transport.isPlaying'], true);
    assert.equal(restarted.structuredContent.actual['transport.getPosition'], restartedPosition);
    assert.equal(restarted.structuredContent.actual['transport.playStartPosition'], playStartPosition);
    assert.equal(restarted.structuredContent.nativeBitwigVerified, false);

    const readback = await session.client.callTool({
      name: transportTool.name,
      arguments: z.object(transportTool.schema).strict().parse({ action: 'get' }),
    });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
    assert.equal(readback.structuredContent.success, true);
    assert.equal(readback.structuredContent.verified, true);
    assert.equal(readback.structuredContent.executed, false);
    assert.equal(readback.structuredContent.state, 'REGISTERED_STATE_WINDOWS_READ');
    assert.equal(readback.structuredContent.data['transport.isPlaying'].value, true);
    assert.equal(readback.structuredContent.data['transport.getPosition'].value, restartedPosition);
    assert.equal(readback.structuredContent.data['transport.playPosition'].value, restartedPosition);
    assert.equal(readback.structuredContent.data['transport.playStartPosition'].value, playStartPosition);
    assert.equal(readback.structuredContent.data['transport.getPosition'].observedRevision, revision);
    assert.equal(readback.structuredContent.data['transport.playPosition'].observedRevision, revision);
    assert.deepEqual(commands.map(command => [command.op, command.action]), [
      ['transportRestart', 'state'],
      ['transportRestart', 'restart'],
      ['sessionSnapshot', undefined],
      ['projectIdentity', undefined],
    ]);
    assert.equal(bridge.syntheticOnly, true);
  } finally {
    await session.close();
  }
});
