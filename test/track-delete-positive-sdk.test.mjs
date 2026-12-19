import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

// The MCP SDK and service state are synthetic and in-memory. This test does
// not connect to or prove any native Bitwig project state.
const project = 'Offline Track Delete Readback';
const projectRootId = '10000000-0000-4000-8000-000000000292';
const extensionInstanceId = '20000000-0000-4000-8000-000000000292';
const buildId = 'd'.repeat(64);
const projectScope = {
  projectRootId,
  rootRevision: 1,
  project,
  nameRevision: 1,
  extension: { instance: extensionInstanceId, build: buildId },
};
const targetId = 'track-delete-target';
const context = 'offline-track-delete-context';

function createFixture() {
  let tracks = [
    { id: 'track-keep-a', name: 'Keep A', type: 'Instrument', arm: false },
    { id: targetId, name: 'Delete Target', type: 'Audio', arm: false },
    { id: 'track-keep-b', name: 'Keep B', type: 'Audio', arm: true },
  ];
  const master = {
    id: 'master',
    isMaster: true,
    name: 'Master',
    type: 'Master',
    arm: false,
  };
  const commands = [];
  const listSnapshots = [];
  let mutationCount = 0;

  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 1,
    scopeGeneration: 0,
    state: { extensionInstanceId, buildId },
  };

  const service = {
    bridge,
    commands,
    listSnapshots,
    get mutationCount() { return mutationCount; },
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': project,
        'tracks.itemCount': tracks.length + 1,
      };
      assert.ok(Object.hasOwn(values, path), `unexpected synthetic read: ${path}`);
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
    async listTracks() {
      const indexedTracks = tracks.map((track, index) => ({
        ...track,
        index,
        bankIndex: index,
      }));
      const indexedMaster = {
        ...master,
        index: indexedTracks.length,
        bankIndex: indexedTracks.length,
      };
      const result = {
        success: true,
        verified: true,
        count: indexedTracks.length,
        bankItemCount: indexedTracks.length + 1,
        tracks: structuredClone(indexedTracks),
        master: structuredClone(indexedMaster),
        bankItems: [...indexedTracks, indexedMaster].map(({ id }, bankIndex) => ({ id, bankIndex })),
        bankWindow: { size: 16, capacity: 16, offset: 0 },
        projectScope: structuredClone(projectScope),
      };
      listSnapshots.push(structuredClone(result));
      return result;
    },
    async track(target) {
      const index = tracks.findIndex(track => track.id === target.id);
      assert.notEqual(index, -1, `synthetic track exists before delete: ${target.id}`);
      const track = tracks[index];
      return {
        ...track,
        index,
        bankIndex: index,
        handle: `tracks.${index}`,
        context,
      };
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'inspect') {
        assert.equal(command.path, 'tracks.1');
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: { context },
          nativeBitwigVerified: false,
        };
      }
      assert.equal(command.op, 'invoke', 'only the confirmed delete invocation is expected');
      assert.equal(mutationCount, 0, 'delete must be dispatched at most once');
      assert.equal(command.path, 'tracks.1');
      assert.equal(command.method, 'deleteObject');
      assert.deepEqual(command.args, []);
      assert.equal(command.context, context);
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      const preconditions = new Map(command.preconditions.map(item => [item.path, item.value]));
      assert.equal(preconditions.get('application.projectName'), project);
      assert.equal(preconditions.get('tracks.itemCount'), 4);
      assert.equal(preconditions.get('tracks.1.channelId'), targetId);
      assert.equal(preconditions.get('tracks.1.name'), 'Delete Target');
      assert.equal(preconditions.get('tracks.1.exists'), true);

      tracks = tracks.filter(track => track.id !== targetId);
      mutationCount += 1;
      return {
        success: true,
        verified: false,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
        nativeBitwigVerified: false,
        offlineEvidence: 'OFFLINE_SYNTHETIC_ONLY',
      };
    },
  };
  return service;
}

test('registered bitwig_delete_track is independently confirmed by separate registered list_tracks SDK readbacks', async () => {
  const deleteTool = definitions.find(definition => definition.name === 'bitwig_delete_track');
  const listTool = definitions.find(definition => definition.name === 'bitwig_list_tracks');
  assert.ok(deleteTool, 'the Full192 registry contains bitwig_delete_track');
  assert.ok(listTool, 'the Full192 registry contains bitwig_list_tracks');

  const listArguments = z.object(listTool.schema).strict().parse({});
  const deleteArguments = z.object(deleteTool.schema).strict().parse({
    trackId: targetId,
    expectedName: 'Delete Target',
    confirm: true,
    dryRun: false,
  });
  const service = createFixture();
  const session = await connectOfflineMcpClient(service);

  try {
    const before = await session.client.callTool({
      name: listTool.name,
      arguments: listArguments,
    });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.verified, true);
    assert.deepEqual(before.structuredContent.tracks.map(track => track.id), [
      'track-keep-a', targetId, 'track-keep-b',
    ]);
    assert.equal(before.structuredContent.master.id, 'master');
    assert.deepEqual(before.structuredContent.projectScope, projectScope);
    assert.equal(service.listSnapshots.length, 1, 'the first registered list_tracks call has its own inventory read');

    const deletion = await session.client.callTool({
      name: deleteTool.name,
      arguments: deleteArguments,
    });
    assert.equal(deletion.isError, false, JSON.stringify(deletion.structuredContent));
    assert.equal(deletion.structuredContent.success, true);
    assert.equal(deletion.structuredContent.verified, true);
    assert.equal(deletion.structuredContent.executed, true);
    assert.notEqual(deletion.structuredContent.executionUnknown, true);
    assert.equal(deletion.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(deletion.structuredContent.deletedTrackId, targetId);
    assert.equal(deletion.structuredContent.beforeCount, 3);
    assert.equal(deletion.structuredContent.actualCount, 2);
    assert.equal(service.mutationCount, 1);
    assert.equal(service.commands.filter(command => command.op === 'invoke').length, 1);
    assert.equal(service.listSnapshots.length, 3,
      'the delete handler performs its own pre-mutation and final-inventory reads');

    const after = await session.client.callTool({
      name: listTool.name,
      arguments: listArguments,
    });
    assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
    assert.equal(after.structuredContent.success, true);
    assert.equal(after.structuredContent.verified, true);
    assert.equal(after.structuredContent.count, 2);
    assert.equal(after.structuredContent.bankItemCount, 3);
    assert.deepEqual(after.structuredContent.tracks.map(track => track.id), [
      'track-keep-a', 'track-keep-b',
    ]);
    assert.deepEqual(after.structuredContent.bankItems.map(item => item.id), [
      'track-keep-a', 'track-keep-b', 'master',
    ]);
    assert.equal(after.structuredContent.tracks.some(track => track.id === targetId), false);
    const stableTrackFields = tracks => tracks.map(({ id, name, type, arm }) => ({ id, name, type, arm }));
    assert.deepEqual(
      stableTrackFields(after.structuredContent.tracks),
      stableTrackFields(before.structuredContent.tracks.filter(track => track.id !== targetId)),
      'both unrelated public rows retain their IDs and observed properties',
    );
    const stableMasterFields = ({ id, isMaster, name, type, arm }) => ({ id, isMaster, name, type, arm });
    assert.deepEqual(
      stableMasterFields(after.structuredContent.master),
      stableMasterFields(before.structuredContent.master),
      'Master retains its identity and observed properties after bank reindexing',
    );
    assert.deepEqual(after.structuredContent.projectScope, before.structuredContent.projectScope,
      'the separate getter remains in the same project and root scope');
    assert.equal(service.listSnapshots.length, 4,
      'the final public getter performs an additional inventory read after delete verification');
    assert.equal(service.mutationCount, 1, 'the separate getter performs no additional mutation');
    assert.deepEqual(service.listSnapshots.map(snapshot => snapshot.tracks.map(track => track.id)), [
      ['track-keep-a', targetId, 'track-keep-b'],
      ['track-keep-a', targetId, 'track-keep-b'],
      ['track-keep-a', 'track-keep-b'],
      ['track-keep-a', 'track-keep-b'],
    ]);
    assert.deepEqual(service.commands.filter(command => command.op === 'invoke').map(command => command.method), [
      'deleteObject',
    ]);
  } finally {
    await session.close();
  }
});
