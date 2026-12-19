import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { selectionScope, selectionWindowReceipt } from './fixtures/selection-window-protocol.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

function createSelectionFixture() {
  const regularTracks = Array.from({ length: 18 }, (_, index) => ({
    id: `id${index}`,
    index,
    bankIndex: index,
    name: `Track ${index}`,
    type: 'Audio',
  }));
  const master = { id: 'master', index: 18, bankIndex: 18, name: 'Master', type: 'Master', isMaster: true };
  const allTracks = [...regularTracks, master];
  const projectScope = selectionScope();
  const commands = [];
  let offset = 0;
  let primaryTrackId = 'id0';
  let editorTrackId = 'id0';
  let mixerTrackId = 'id0';
  let sampleTick = 0;
  const bridge = {
    // These are synthetic handler-scope fields, not a live Bitwig connection.
    connected: true,
    compatible: true,
    connectionGeneration: 1,
    scopeGeneration: 0,
    state: {
      buildId: projectScope.extension.build,
      extensionInstanceId: projectScope.extension.instance,
    },
  };

  const service = {
    bridge,
    commands,
    async listTracks() {
      return {
        success: true,
        verified: true,
        tracks: regularTracks,
        master,
        count: regularTracks.length,
        bankItemCount: allTracks.length,
        bankItems: allTracks.map((track, bankIndex) => ({ id: track.id, bankIndex })),
        bankWindow: { size: 16, capacity: 16 },
        projectScope,
        nativeBitwigVerified: false,
      };
    },
    async page(path, nextOffset) {
      assert.equal(path, 'tracks.scrollPosition');
      assert.ok(Number.isInteger(nextOffset) && nextOffset >= 0);
      offset = nextOffset;
      return { success: true, verified: true, executed: false, value: offset, nativeBitwigVerified: false };
    },
    async track(target) {
      const resolved = allTracks.find(track => track.id === target.id);
      assert.ok(resolved, `synthetic target exists: ${target.id}`);
      offset = Math.floor(resolved.index / 16) * 16;
      return { ...resolved, handle: resolved.isMaster ? 'master' : `tracks.${resolved.index - offset}` };
    },
    async read(path) {
      const values = {
        'application.projectName': projectScope.project,
        'tracks.itemCount': allTracks.length,
        'tracks.scrollPosition': offset,
        'selectedTrack.exists': primaryTrackId !== null,
        'selectedTrack.channelId': primaryTrackId,
      };
      assert.ok(Object.hasOwn(values, path), `unexpected synthetic selection read: ${path}`);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        value: values[path],
        context: `offline-read:${path}`,
        observedRevision: 1,
        nativeBitwigVerified: false,
      };
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'selectTrack') {
        assert.equal(command.path, 'tracks.1');
        assert.equal(command.trackId, 'id17');
        assert.equal(command.selectionMode, 'editor');
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.ok(command.preconditions.some(item => item.path === 'tracks.1.channelId' && item.value === 'id17'));
        assert.ok(command.preconditions.some(item => item.path === 'tracks.1.name' && item.value === 'Track 17'));
        editorTrackId = command.trackId;
        primaryTrackId = command.trackId;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
          nativeBitwigVerified: false,
        };
      }
      assert.equal(command.op, 'trackSelectionWindow');
      assert.equal(command.expectedOffset, offset);
      const receipt = selectionWindowReceipt({
        count: allTracks.length,
        offset,
        project: projectScope.project,
        projectRootId: projectScope.projectRootId,
        buildId: projectScope.extension.build,
        extensionInstanceId: projectScope.extension.instance,
        selectedEditor: editorTrackId,
        selectedMixer: mixerTrackId,
        primaryTrackId,
        sampleBase: sampleTick,
      });
      sampleTick += 3;
      return receipt;
    },
  };
  return { service, commands, bridge };
}

test('registered bitwig_select_track is independently confirmed by a separate registered selection getter', async () => {
  const selectTool = definitions.find(item => item.name === 'bitwig_select_track');
  const getSelectionTool = definitions.find(item => item.name === 'bitwig_get_track_selection');
  assert.ok(selectTool, 'the Full192 registry contains bitwig_select_track');
  assert.ok(getSelectionTool, 'the Full192 registry contains bitwig_get_track_selection');
  const selectArguments = z.object(selectTool.schema).strict().parse({
    track: { id: 'id17' },
    expectedName: 'Track 17',
    mode: 'editor',
    confirm: true,
    dryRun: false,
  });
  const fixture = createSelectionFixture();
  const session = await connectOfflineMcpClient(fixture.service);

  try {
    const selected = await session.client.callTool({ name: selectTool.name, arguments: selectArguments });
    assert.equal(selected.isError, false, JSON.stringify(selected.structuredContent));
    assert.equal(selected.structuredContent.success, true);
    assert.equal(selected.structuredContent.verified, true);
    assert.equal(selected.structuredContent.executed, true);
    assert.equal(selected.structuredContent.executionUnknown, false);
    assert.equal(selected.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(selected.structuredContent.selection.primaryTrackId, 'id17');
    assert.ok(selected.structuredContent.selection.editorTrackIds.includes('id17'));
    assert.ok(selected.structuredContent.selection.mixerTrackIds.includes('id0'),
      'editor selection preserves and reports the independently selected mixer track');

    const readback = await session.client.callTool({ name: getSelectionTool.name, arguments: {} });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
    assert.equal(readback.structuredContent.success, true);
    assert.equal(readback.structuredContent.verified, true);
    assert.equal(readback.structuredContent.complete, true);
    assert.equal(readback.structuredContent.primaryTrackId, 'id17');
    assert.ok(readback.structuredContent.editorTrackIds.includes('id17'));
    assert.deepEqual(readback.structuredContent.mixerTrackIds, ['id0']);
    assert.equal(readback.structuredContent.tracks.find(track => track.id === 'id17').editorSelected, true);
    assert.equal(readback.structuredContent.tracks.find(track => track.id === 'id17').mixerSelected, false);
    assert.equal(readback.structuredContent.tracks.find(track => track.id === 'master').id, 'master',
      'the independent selection inventory retains Master');
    assert.equal(fixture.commands.filter(command => command.op === 'selectTrack').length, 1,
      'exactly one synthetic selection command was dispatched');
    assert.equal(fixture.bridge.connected, true,
      'synthetic bridge metadata does not represent a live Bitwig connection');
  } finally {
    await session.close();
  }
});
