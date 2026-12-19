import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';
import { syntheticLauncherReceipt } from './fixtures/launcher-inventory-protocol.mjs';

const projectScope = {
  project: 'Offline Launcher Copy Project',
  projectRootId: 'offline-launcher-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000001',
  buildId: 'a'.repeat(64),
};

function emptySlot(sceneIndex) {
  return {
    sceneIndex,
    name: '',
    color: null,
    hasContent: false,
    isSelected: false,
    isPlaying: false,
    isRecording: false,
    isPlaybackQueued: false,
    isRecordingQueued: false,
    isStopQueued: false,
  };
}

function launcherMutationFixture(action = 'copy') {
  const tracks = {
    source: { id: 'source', handle: 'cursorTrack', name: 'Source', isMaster: false },
    destination: { id: 'destination', handle: 'cursorTrack', name: 'Destination', isMaster: false },
  };
  const copiedClip = {
    ...emptySlot(0),
    name: 'Synthetic Pattern',
    color: [0.1, 0.2, 0.3, 1],
    hasContent: true,
  };
  const slots = {
    source: [structuredClone(copiedClip), emptySlot(1)],
    destination: [emptySlot(0), emptySlot(1)],
  };
  const commands = [];
  const positions = new Map();
  const boundTracks = new Map();
  const pinnedScopes = new Set();
  const bankPath = 'cursorTrack.clipLauncherSlotBank';
  const nativeScope = projectScope;
  const service = {
    commands,
    bridge: {
      connected: true,
      compatible: true,
      state: {
        extensionInstanceId: nativeScope.extensionInstanceId,
        buildId: nativeScope.buildId,
      },
    },
    async track(target) {
      const track = tracks[target.id];
      assert.ok(track, `unexpected synthetic track ${target.id}`);
      return track;
    },
    async focusTrack(target) {
      return tracks[target.id];
    },
    async read(path) {
      if (path === 'project.getRootTrackGroup.channelId') {
        return { value: nativeScope.projectRootId, observedRevision: 1 };
      }
      if (path === 'project.getRootTrackGroup.exists') return { value: true, observedRevision: 1 };
      if (path === 'application.projectName') return { value: nativeScope.project, observedRevision: 1 };
      if (path === `${bankPath}.itemCount`) return { value: 2, observedRevision: 1 };
      if (path.endsWith('.scrollPosition')) {
        return { value: positions.get(path) ?? 0, observedRevision: 1 };
      }
      throw new Error(`unexpected synthetic read ${path}`);
    },
    async page(path, value) {
      positions.set(path, value);
      commands.push({ op: 'page', path, value });
    },
    async set(path, value) {
      commands.push({ op: 'set', path, value });
      if (path.endsWith('.track.isPinned') && value === true) pinnedScopes.add(path.split('.')[0]);
      return { success: true, verified: true, executed: false };
    },
    async call(command) {
      commands.push(command);
      if (command.op === 'launcherWindow' || command.op === 'launcherItems') {
        const trackId = command.trackId;
        const rows = slots[trackId];
        assert.ok(rows, `unexpected launcher inventory track ${trackId}`);
        const offset = command.offset ?? positions.get(`${bankPath}.scrollPosition`) ?? 0;
        return syntheticLauncherReceipt(nativeScope, {
          kind: 'clips',
          trackPath: command.trackPath,
          trackId,
          count: rows.length,
          offset,
          items: command.op === 'launcherItems'
            ? structuredClone(rows.slice(offset, offset + command.limit))
            : [],
          itemsIncluded: command.op === 'launcherItems',
          valueFreshness: 'stableGetters',
        });
      }
      if (command.op === 'launcherBindTrack') {
        boundTracks.set(command.scope, command.trackId);
        return { success: true, verified: true, executed: false };
      }
      if (command.op === 'launcherSlotState') {
        const trackId = boundTracks.get(command.scope);
        const sceneIndex = positions.get(`${command.scope}.bank.scrollPosition`);
        const slot = slots[trackId]?.[sceneIndex];
        assert.ok(slot, `unexpected synthetic slot ${trackId}:${sceneIndex}`);
        return {
          success: true,
          verified: true,
          executed: false,
          data: {
            project: nativeScope.project,
            trackId,
            sceneIndex,
            offset: sceneIndex,
            slotCount: slots[trackId].length,
            trackPinned: pinnedScopes.has(command.scope),
            exists: true,
            ...structuredClone(slot),
          },
        };
      }
      if (command.op === 'mutateLauncherClip') {
        assert.equal(command.action, action);
        assert.equal(command.dryRun, false);
        const source = slots[command.beforeSource.trackId][command.beforeSource.sceneIndex];
        const targetRows = slots[command.beforeTarget.trackId];
        targetRows[command.beforeTarget.sceneIndex] = {
          ...structuredClone(source),
          sceneIndex: command.beforeTarget.sceneIndex,
        };
        if (action === 'move') {
          slots[command.beforeSource.trackId][command.beforeSource.sceneIndex] = emptySlot(command.beforeSource.sceneIndex);
        }
        return { success: true, verified: true, executed: true, contentVerified: false };
      }
      throw new Error(`unexpected synthetic operation ${command.op}`);
    },
  };
  return { service, slots };
}

test('registered bitwig_copy_clip path verifies a synthetic copy and separate MCP clip readbacks', async () => {
  const { service } = launcherMutationFixture('copy');
  const session = await connectOfflineMcpClient(service);
  try {
    const copied = await session.client.callTool({
      name: 'bitwig_copy_clip',
      arguments: {
        track: { id: 'source' },
        sceneIndex: 0,
        expectedName: 'Synthetic Pattern',
        destination: { track: { id: 'destination' }, sceneIndex: 1 },
        confirm: true,
        dryRun: false,
      },
    });
    assert.equal(copied.isError, false);
    const copyResult = copied.structuredContent;
    assert.equal(copyResult.success, true);
    assert.equal(copyResult.verified, true);
    assert.equal(copyResult.executed, true);
    assert.equal(copyResult.state, 'TARGET_STATE_VERIFIED');
    assert.equal(copyResult.verifiedScope, 'slot_metadata_and_independent_inventory_difference');
    assert.equal(copyResult.contentVerified, false);
    assert.equal(copyResult.otherSlotsPreserved, true);
    assert.equal(copyResult.actualTarget.name, 'Synthetic Pattern');
    assert.deepEqual(copyResult.actualTarget.color, [0.1, 0.2, 0.3, 1]);

    const sourceRead = await session.client.callTool({
      name: 'bitwig_list_clips',
      arguments: { track: { id: 'source' }, offset: 0, limit: 128 },
    });
    const destinationRead = await session.client.callTool({
      name: 'bitwig_list_clips',
      arguments: { track: { id: 'destination' }, offset: 0, limit: 128 },
    });
    assert.equal(sourceRead.isError, false);
    assert.equal(destinationRead.isError, false);
    const sourceResult = sourceRead.structuredContent;
    const destinationResult = destinationRead.structuredContent;
    assert.equal(sourceResult.success, true);
    assert.equal(sourceResult.verified, true);
    assert.equal(sourceResult.complete, true);
    assert.equal(sourceResult.items[0].name, 'Synthetic Pattern');
    assert.equal(sourceResult.items[0].hasContent, true);
    assert.equal(destinationResult.success, true);
    assert.equal(destinationResult.verified, true);
    assert.equal(destinationResult.complete, true);
    assert.equal(destinationResult.items[1].name, 'Synthetic Pattern');
    assert.deepEqual(destinationResult.items[1].color, [0.1, 0.2, 0.3, 1]);
    assert.equal(destinationResult.items[1].hasContent, true);

    const mutationIndex = service.commands.findIndex(command => command.op === 'mutateLauncherClip');
    assert.notEqual(mutationIndex, -1);
    assert.equal(service.commands.filter(command => command.op === 'mutateLauncherClip').length, 1);
    assert.ok(service.commands.slice(mutationIndex + 1).some(command =>
      command.op === 'launcherItems' && command.trackId === 'source'));
    assert.ok(service.commands.slice(mutationIndex + 1).some(command =>
      command.op === 'launcherItems' && command.trackId === 'destination'));
  } finally {
    await session.close();
  }
});

test('registered bitwig_move_clip path empties only the source, fills the empty target and preserves survivor slots', async () => {
  const { service } = launcherMutationFixture('move');
  const session = await connectOfflineMcpClient(service);
  try {
    const moved = await session.client.callTool({
      name: 'bitwig_move_clip',
      arguments: {
        track: { id: 'source' },
        sceneIndex: 0,
        expectedName: 'Synthetic Pattern',
        destination: { track: { id: 'destination' }, sceneIndex: 1 },
        confirm: true,
        dryRun: false,
      },
    });
    assert.equal(moved.isError, false);
    const moveResult = moved.structuredContent;
    assert.equal(moveResult.success, true);
    assert.equal(moveResult.verified, true);
    assert.equal(moveResult.executed, true);
    assert.equal(moveResult.state, 'TARGET_STATE_VERIFIED');
    assert.equal(moveResult.verifiedScope, 'slot_metadata_and_independent_inventory_difference');
    assert.equal(moveResult.contentVerified, false);
    assert.equal(moveResult.otherSlotsPreserved, true);
    assert.equal(moveResult.actualSource.hasContent, false);
    assert.equal(moveResult.actualTarget.name, 'Synthetic Pattern');
    assert.deepEqual(moveResult.actualTarget.color, [0.1, 0.2, 0.3, 1]);

    const sourceRead = await session.client.callTool({
      name: 'bitwig_list_clips',
      arguments: { track: { id: 'source' }, offset: 0, limit: 128 },
    });
    const destinationRead = await session.client.callTool({
      name: 'bitwig_list_clips',
      arguments: { track: { id: 'destination' }, offset: 0, limit: 128 },
    });
    assert.equal(sourceRead.isError, false);
    assert.equal(destinationRead.isError, false);
    const sourceResult = sourceRead.structuredContent;
    const destinationResult = destinationRead.structuredContent;
    assert.equal(sourceResult.success, true);
    assert.equal(sourceResult.verified, true);
    assert.equal(sourceResult.complete, true);
    assert.equal(sourceResult.items[0].hasContent, false);
    assert.equal(sourceResult.items[0].name, '');
    assert.equal(sourceResult.items[1].hasContent, false, 'unaffected source survivor remains empty');
    assert.equal(destinationResult.success, true);
    assert.equal(destinationResult.verified, true);
    assert.equal(destinationResult.complete, true);
    assert.equal(destinationResult.items[1].name, 'Synthetic Pattern');
    assert.equal(destinationResult.items[1].hasContent, true);
    assert.deepEqual(destinationResult.items[1].color, [0.1, 0.2, 0.3, 1]);
    assert.equal(destinationResult.items[0].hasContent, false, 'unaffected destination survivor remains empty');

    const mutationIndex = service.commands.findIndex(command => command.op === 'mutateLauncherClip');
    assert.notEqual(mutationIndex, -1);
    assert.equal(service.commands.filter(command => command.op === 'mutateLauncherClip').length, 1);
    const mutation = service.commands[mutationIndex];
    assert.equal(mutation.action, 'move');
    assert.equal(mutation.beforeSource.trackId, 'source');
    assert.equal(mutation.beforeSource.sceneIndex, 0);
    assert.equal(mutation.beforeTarget.trackId, 'destination');
    assert.equal(mutation.beforeTarget.sceneIndex, 1);
    assert.ok(service.commands.slice(mutationIndex + 1).some(command =>
      command.op === 'launcherItems' && command.trackId === 'source'));
    assert.ok(service.commands.slice(mutationIndex + 1).some(command =>
      command.op === 'launcherItems' && command.trackId === 'destination'));
  } finally {
    await session.close();
  }
});
