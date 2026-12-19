import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const projectIdentity = { project: 'Offline Continue Playback', projectRootId: 'offline-continue-root' };
const extensionScope = {
  buildId: 'c'.repeat(64),
  extensionInstanceId: '00000000-0000-4000-8000-000000000218',
};
const expectedScope = { ...projectIdentity, ...extensionScope };
const initialPosition = 12;
const targetPosition = 12.25;

function snapshot(position, playing, revision) {
  const values = [
    ['transport.getPosition', position],
    ['transport.isPlaying', playing],
    ['transport.playPosition', position],
  ];
  const entries = values.map(([target, value]) => {
    const sample = {
      target,
      context: `offline-continue-getter:${target}:revision-${revision}`,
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

test('registered continue transport route resumes one synthetic transport and a separate getter confirms playback and position', async () => {
  const continueTool = byName.get('bitwig_continue_transport');
  const transportTool = byName.get('bitwig_transport');
  assert.ok(continueTool, 'Full192 registry contains bitwig_continue_transport');
  assert.ok(transportTool, 'Full192 registry contains bitwig_transport');

  let position = initialPosition;
  let playing = false;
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
      if (command.op === 'transportContinue' && command.action === 'state') {
        const actual = {
          'application.projectName': projectIdentity.project,
          'project.getRootTrackGroup.channelId': projectIdentity.projectRootId,
          'transport.exists': true,
          'transport.isPlaying': playing,
          'transport.isArrangerRecordEnabled': false,
          'transport.isArrangerAutomationWriteEnabled': false,
          'transport.isClipLauncherAutomationWriteEnabled': false,
          'transport.getPosition': position,
          'transport.playPosition': position,
          'transport.playStartPosition': 0,
          'transport.tempo': 120,
          positionRevision: revision,
          playPositionRevision: revision,
        };
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OBSERVED_STATE_READ',
          context: `offline-continue-context-${revision}`,
          expectedScope,
          actual,
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'transportContinue' && command.action === 'continue') {
        assert.equal(command.expectedScope.project, projectIdentity.project);
        assert.equal(command.expectedPausedBeats, initialPosition);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.equal(playing, false, 'synthetic transport starts stopped');
        playing = true;
        position = targetPosition;
        revision += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'TARGET_STATE_VERIFIED',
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
        return snapshot(position, playing, revision);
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
      name: continueTool.name,
      arguments: z.object(continueTool.schema).strict().parse({ request: { action: 'state' } }),
    });
    assert.equal(state.isError, false, JSON.stringify(state.structuredContent));
    assert.equal(state.structuredContent.actual['transport.isPlaying'], false);
    assert.equal(state.structuredContent.actual['transport.getPosition'], initialPosition);
    assert.equal(state.structuredContent.actual['transport.playPosition'], initialPosition);

    const continued = await session.client.callTool({
      name: continueTool.name,
      arguments: z.object(continueTool.schema).strict().parse({
        request: {
          action: 'continue',
          expectedScope,
          context: state.structuredContent.context,
          expectedPausedBeats: state.structuredContent.actual['transport.getPosition'],
          targetWindowBeats: 1,
          confirm: true,
          acknowledgePlaybackStart: true,
          acknowledgeObservedTargetOnly: true,
          acknowledgeNoAutomaticRollback: true,
          dryRun: false,
        },
      }),
    });
    assert.equal(continued.isError, false, JSON.stringify(continued.structuredContent));
    assert.equal(continued.structuredContent.success, true);
    assert.equal(continued.structuredContent.verified, true);
    assert.equal(continued.structuredContent.executed, true);
    assert.equal(continued.structuredContent.executionUnknown, false);
    assert.equal(continued.structuredContent.noAutomaticRetry, true);
    assert.equal(continued.structuredContent.actual['transport.isPlaying'], true);
    assert.equal(continued.structuredContent.actual['transport.getPosition'], targetPosition);
    assert.equal(continued.structuredContent.actual['transport.playPosition'], targetPosition);
    assert.equal(continued.structuredContent.nativeBitwigVerified, false);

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
    assert.equal(readback.structuredContent.data['transport.getPosition'].value, targetPosition);
    assert.equal(readback.structuredContent.data['transport.playPosition'].value, targetPosition);
    assert.equal(readback.structuredContent.data['transport.getPosition'].observedRevision, revision);
    assert.equal(readback.structuredContent.data['transport.playPosition'].observedRevision, revision);
    assert.equal(readback.structuredContent.nativeBitwigVerified, undefined);
    assert.deepEqual(commands.map(command => [command.op, command.action]), [
      ['transportContinue', 'state'],
      ['transportContinue', 'continue'],
      ['sessionSnapshot', undefined],
      ['projectIdentity', undefined],
    ]);
    assert.equal(bridge.syntheticOnly, true);
  } finally {
    await session.close();
  }
});
