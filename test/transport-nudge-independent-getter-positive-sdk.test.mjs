import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const projectIdentity = {
  project: 'Offline Transport Nudge Readback',
  projectRootId: 'offline-transport-root',
};
const extensionScope = {
  extensionInstanceId: '00000000-0000-4000-8000-000000000205',
  buildId: 'f'.repeat(64),
};
const initialPosition = 32;
const deltaBeats = 0.5;
const targetPosition = initialPosition + deltaBeats;

function transportNavigationSnapshot(position, revision) {
  return {
    'application.projectName': projectIdentity.project,
    'project.getRootTrackGroup.channelId': projectIdentity.projectRootId,
    'project.getRootTrackGroup.exists': true,
    'transport.exists': true,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false,
    'transport.getPosition': position,
    'transport.playPosition': position,
    'transport.tempo': 120,
    context: `offline-transport-navigation-context-${revision}`,
    scopeAnchor: 'offline-stable-transport-scope',
    positionRevision: revision,
    playPositionRevision: revision,
    readAt: revision,
  };
}

function independentTransportPage(position, revision) {
  const values = [
    ['transport.getPosition', position],
    ['transport.playPosition', position],
  ];
  const entries = values.map(([target, value]) => {
    const sample = {
      target,
      context: `offline-registered-getter:${target}:revision-${revision}`,
      value,
      observedRevision: revision,
    };
    return {
      target,
      verified: true,
      state: 'PUBLIC_GETTER_READ',
      sample,
    };
  });
  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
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

test('registered bitwig_nudge_transport moves one synthetic position and bitwig_transport get independently reads both public position getters', async () => {
  const nudgeTool = definitions.find(definition => definition.name === 'bitwig_nudge_transport');
  const transportTool = definitions.find(definition => definition.name === 'bitwig_transport');
  assert.ok(nudgeTool, 'the Full192 registry contains bitwig_nudge_transport');
  assert.ok(transportTool, 'the Full192 registry contains bitwig_transport');

  const stateArgs = z.object(nudgeTool.schema).strict().parse({ request: { action: 'state' } });
  const transportGetArgs = z.object(transportTool.schema).strict().parse({ action: 'get' });
  let position = initialPosition;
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

      if (command.op === 'transportNavigation') {
        if (command.action === 'state') {
          const actual = transportNavigationSnapshot(position, revision);
          return {
            success: true,
            verified: true,
            executed: false,
            executionUnknown: false,
            state: 'OFFLINE_SYNTHETIC_ONLY',
            action: 'state',
            target: 'transport.playPosition',
            actual,
            before: actual,
            getterPasses: 0,
            nativeBitwigVerified: false,
          };
        }

        assert.equal(command.action, 'nudge');
        assert.equal(command.deltaBeats, deltaBeats);
        assert.equal(command.expectedCurrent, initialPosition);
        assert.equal(command.context, transportNavigationSnapshot(initialPosition, 1).context);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.equal(position, initialPosition, 'the fixture is at the expected beat before its one nudge');

        const previous = position;
        position += command.deltaBeats;
        revision += 1;
        const actual = transportNavigationSnapshot(position, revision);
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          action: 'nudge',
          target: 'transport.playPosition',
          previous,
          requested: position,
          actual,
          getterPasses: 2,
          noAutomaticRetry: true,
          nativeBitwigVerified: false,
        };
      }

      if (command.op === 'sessionSnapshot') {
        assert.deepEqual(command, { op: 'sessionSnapshot', path: 'transport.', offset: 0, limit: 256 });
        return independentTransportPage(position, revision);
      }

      if (command.op === 'projectIdentity') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: projectIdentity,
        };
      }

      throw new Error(`unexpected synthetic transport operation: ${command.op}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const freshState = await session.client.callTool({
      name: nudgeTool.name,
      arguments: stateArgs,
    });
    assert.equal(freshState.isError, false, JSON.stringify(freshState.structuredContent));
    assert.equal(freshState.structuredContent.success, true);
    assert.equal(freshState.structuredContent.actual['transport.playPosition'], initialPosition);
    assert.equal(freshState.structuredContent.actual['transport.getPosition'], initialPosition);

    const nudgeArgs = z.object(nudgeTool.schema).strict().parse({
      request: {
        action: 'nudge',
        deltaBeats,
        expectedCurrent: freshState.structuredContent.actual['transport.playPosition'],
        context: freshState.structuredContent.actual.context,
        confirm: true,
        dryRun: false,
      },
    });
    const nudged = await session.client.callTool({
      name: nudgeTool.name,
      arguments: nudgeArgs,
    });
    assert.equal(nudged.isError, false, JSON.stringify(nudged.structuredContent));
    assert.equal(nudged.structuredContent.success, true);
    assert.equal(nudged.structuredContent.verified, true);
    assert.equal(nudged.structuredContent.executed, true);
    assert.equal(nudged.structuredContent.executionUnknown, false);
    assert.equal(nudged.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(nudged.structuredContent.previous, initialPosition);
    assert.equal(nudged.structuredContent.requested, targetPosition);
    assert.equal(nudged.structuredContent.actual['transport.playPosition'], targetPosition);
    assert.ok(nudged.structuredContent.actual.positionRevision > freshState.structuredContent.actual.positionRevision);
    assert.ok(nudged.structuredContent.actual.playPositionRevision > freshState.structuredContent.actual.playPositionRevision);
    assert.equal(nudged.structuredContent.nativeBitwigVerified, false);

    const independentReadback = await session.client.callTool({
      name: transportTool.name,
      arguments: transportGetArgs,
    });
    assert.equal(independentReadback.isError, false, JSON.stringify(independentReadback.structuredContent));
    assert.equal(independentReadback.structuredContent.success, true);
    assert.equal(independentReadback.structuredContent.verified, true);
    assert.equal(independentReadback.structuredContent.executed, false);
    assert.equal(independentReadback.structuredContent.state, 'REGISTERED_STATE_WINDOWS_READ');
    assert.equal(independentReadback.structuredContent.data['transport.getPosition'].value, targetPosition);
    assert.equal(independentReadback.structuredContent.data['transport.playPosition'].value, targetPosition);
    assert.equal(independentReadback.structuredContent.data['transport.getPosition'].observedRevision, revision);
    assert.equal(independentReadback.structuredContent.data['transport.playPosition'].observedRevision, revision);

    assert.deepEqual(
      commands.filter(command => command.op === 'transportNavigation').map(command => command.action),
      ['state', 'nudge'],
      'state and the one relative nudge use the dedicated navigation operation',
    );
    assert.deepEqual(
      commands.filter(command => command.op === 'sessionSnapshot'),
      [{ op: 'sessionSnapshot', path: 'transport.', offset: 0, limit: 256 }],
      'the independent registered transport getter uses its own public-state snapshot route',
    );
    assert.equal(bridge.connected, true, 'the bridge identity is synthetic fixture metadata, not a live connection');
    assert.equal(bridge.syntheticOnly, true);
  } finally {
    await session.close();
  }
});
