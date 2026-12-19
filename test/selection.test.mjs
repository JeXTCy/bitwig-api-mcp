import test from 'node:test';
import assert from 'node:assert/strict';
import { getTrackSelection, selectTrack } from '../src/legacy/selection.mjs';
import { DomainError } from '../src/legacy/core.mjs';
import { selectionScope, selectionWindowReceipt } from './fixtures/selection-window-protocol.mjs';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

function service({ wrongOwner = false, changedPrimary = false, incomplete = false, disconnect = false, failAfter = false, unknownSelection = false } = {}) {
  const regularTracks = Array.from({ length: 18 }, (_, index) => ({
    id: `id${index}`,
    index,
    bankIndex: index,
    name: `Track ${index}`,
    type: 'Audio'
  }));
  const master = { id: 'master', index: 18, bankIndex: 18, name: 'Master', type: 'Master', isMaster: true };
  const allTracks = [...regularTracks, master];
  const projectScope = selectionScope();
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 1,
    scopeGeneration: 0,
    state: {
      buildId: projectScope.extension.build,
      extensionInstanceId: projectScope.extension.instance
    }
  };
  const commands = [];
  let offset = 16;
  let primary = 'id0';
  let editor = 'id0';
  let mixer = 'id0';
  let dispatched = false;
  let listCalls = 0;
  let sampleTick = 0;

  return {
    bridge,
    commands,
    get offset() { return offset; },
    async listTracks() {
      listCalls += 1;
      if (dispatched && failAfter) throw new DomainError('EXTENSION_NOT_CONNECTED', 'Disconnected');
      return {
        success: true,
        verified: true,
        tracks: regularTracks,
        master,
        count: regularTracks.length,
        bankItemCount: allTracks.length,
        bankItems: allTracks.map((track, bankIndex) => ({ id: track.id, bankIndex })),
        bankWindow: { size: 16, capacity: 16 },
        projectScope
      };
    },
    async page(path, nextOffset) {
      assert.equal(path, 'tracks.scrollPosition');
      offset = nextOffset;
    },
    async track(target) {
      const resolved = allTracks.find(track => track.id === target.id);
      if (!resolved) throw new DomainError('TRACK_NOT_FOUND', 'Track not found');
      offset = Math.floor(resolved.index / 16) * 16;
      return { ...resolved, handle: resolved.isMaster ? 'master' : `tracks.${resolved.index - offset}` };
    },
    async read(path) {
      const values = {
        'application.projectName': projectScope.project,
        'tracks.itemCount': allTracks.length,
        'tracks.scrollPosition': offset,
        'selectedTrack.exists': true,
        'selectedTrack.channelId': primary
      };
      if (!(path in values)) throw new Error(`Unexpected read: ${path}`);
      return { value: values[path] };
    },
    async call(command) {
      commands.push(command);
      if (command.op === 'selectTrack') {
        if (disconnect) throw new DomainError('EXTENSION_NOT_CONNECTED', 'Disconnected');
        if (command.dryRun) return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
        dispatched = true;
        if (command.selectionMode === 'editor') {
          editor = command.trackId;
          primary = command.trackId;
        } else {
          mixer = command.trackId;
        }
        return { success: true, verified: true, executed: true };
      }
      if (command.op !== 'trackSelectionWindow') throw new Error(`Unexpected call: ${command.op}`);
      if (unknownSelection) {
        return {
          success: false,
          verified: false,
          executed: false,
          executionUnknown: false,
          guardExecutionUnknown: true,
          state: 'GUARD_READ_UNKNOWN',
          noAutomaticRetry: true,
          error: { code: 'GUARD_READ_UNKNOWN', message: 'Synthetic guard uncertainty' }
        };
      }
      const receipt = selectionWindowReceipt({
        offset,
        project: projectScope.project,
        projectRootId: projectScope.projectRootId,
        buildId: projectScope.extension.build,
        extensionInstanceId: projectScope.extension.instance,
        selectedEditor: editor,
        selectedMixer: mixer,
        primaryTrackId: changedPrimary ? 'foreign' : primary,
        wrongOwner,
        incomplete,
        sampleBase: sampleTick
      });
      sampleTick += 3;
      return receipt;
    }
  };
}

test('selection inventory pages every track including Master and restores the original viewport', async () => {
  const s = service();
  const result = await getTrackSelection(s);
  assert.equal(result.verified, true);
  assert.equal(result.tracks.length, 19);
  assert.equal(result.primaryTrackId, 'id0');
  assert.deepEqual(result.editorTrackIds, ['id0']);
  assert.deepEqual(result.mixerTrackIds, ['id0']);
  assert.equal(s.offset, 16);
  assert.ok(s.commands.some(command => command.expectedOffset === 16
    && command.preconditions.some(item => item.path === 'tracks.2.channelId' && item.value === 'master')));
});

test('MCP bitwig_get_track_selection handler returns the verified complete observer inventory', async () => {
  const s = service();
  const tool = definitions.find(item => item.name === 'bitwig_get_track_selection');
  assert.ok(tool);
  const result = await tool.handler(s, {});
  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.complete, true);
  assert.equal(result.tracks.length, 19);
  assert.equal(result.primaryTrackId, 'id0');
  assert.deepEqual(result.editorTrackIds, ['id0']);
  assert.deepEqual(result.mixerTrackIds, ['id0']);
  assert.deepEqual(s.commands.filter(command => command.op === 'trackSelectionWindow').map(command => command.expectedOffset), [0, 16]);
  assert.equal(s.offset, 16);
});

test('bitwig_get_track_selection passes through the registered MCP SDK client', async () => {
  const s = service();
  const session = await connectOfflineMcpClient(s);
  try {
    const response = await session.client.callTool({ name: 'bitwig_get_track_selection', arguments: {} });
    assert.notEqual(response.isError, true);
    const result = response.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.complete, true);
    assert.equal(result.tracks.length, 19);
    assert.equal(result.primaryTrackId, 'id0');
    assert.deepEqual(result.editorTrackIds, ['id0']);
    assert.deepEqual(result.mixerTrackIds, ['id0']);
    assert.deepEqual(s.commands.filter(command => command.op === 'trackSelectionWindow').map(command => command.expectedOffset), [0, 16]);
    assert.equal(s.offset, 16);
  } finally {
    await session.close();
  }
});

test('selection inventory rejects changed primary, mismatched owner IDs, and missing callback revisions', async () => {
  for (const args of [{ wrongOwner: true }, { changedPrimary: true }, { incomplete: true }]) {
    const s = service(args);
    await assert.rejects(getTrackSelection(s));
    assert.equal(s.offset, 16);
  }
});

test('selection executes once and independently verifies editor and Master mixer selection', async () => {
  for (const [id, mode] of [['id17', 'editor'], ['master', 'mixer']]) {
    const s = service();
    const expectedName = id === 'master' ? 'Master' : 'Track 17';
    const result = await selectTrack(s, { track: { id }, expectedName, mode, confirm: true });
    assert.equal(result.verified, true, `${mode} selection failed: ${JSON.stringify(result)}`);
    assert.ok((mode === 'editor' ? result.selection.editorTrackIds : result.selection.mixerTrackIds).includes(id));
    assert.equal(s.commands.filter(command => command.op === 'selectTrack').length, 1);
  }
});

test('selection dry run and stale expected name do not select; dispatch transport failure remains unknown', async () => {
  const dry = service();
  const plan = await selectTrack(dry, { track: { id: 'id17' }, expectedName: 'Track 17', mode: 'editor', confirm: true, dryRun: true });
  assert.equal(plan.executed, false);

  const stale = service();
  const rejected = await selectTrack(stale, { track: { id: 'id17' }, expectedName: 'Other', mode: 'editor', confirm: true });
  assert.equal(rejected.error.code, 'STALE_TARGET');
  assert.equal(stale.commands.length, 0);

  const disconnected = service({ disconnect: true });
  const result = await selectTrack(disconnected, { track: { id: 'id17' }, expectedName: 'Track 17', mode: 'editor', confirm: true });
  assert.equal(result.executed, null);
  assert.equal(result.executionUnknown, true);
  assert.equal(disconnected.commands.length, 1);
});

test('independent read failure after known selection retains executed true and never repeats selection', async () => {
  const s = service({ failAfter: true });
  const result = await selectTrack(s, { track: { id: 'id17' }, expectedName: 'Track 17', mode: 'editor', confirm: true });
  assert.equal(result.verified, false);
  assert.equal(result.executed, true);
  assert.equal(result.error.code, 'EXTENSION_NOT_CONNECTED');
  assert.equal(s.commands.filter(command => command.op === 'selectTrack').length, 1);
});

test('unknown selection read stops immediately without paging restoration or a retry', async () => {
  const s = service({ unknownSelection: true });
  await assert.rejects(getTrackSelection(s), error => error.code === 'EXECUTION_UNKNOWN');
  assert.equal(s.offset, 0);
  assert.equal(s.commands.filter(command => command.op === 'trackSelectionWindow').length, 1);
});
