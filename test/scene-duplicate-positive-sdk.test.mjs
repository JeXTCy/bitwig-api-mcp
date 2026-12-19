import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { syntheticSceneLauncherWindow } from './fixtures/scene-native-protocol.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

// Stateful in-memory protocol fixture only; no native Bitwig state is used.
const project = 'New 1';
const projectRootId = 'root';
const buildId = 'c'.repeat(64);
const extensionInstanceId = '00000000-0000-4000-8000-000000000001';
const sourceIndex = 1;

function sceneDuplicateService() {
  let scenes = [
    { sceneIndex: 0, name: 'Intro', color: [0.1, 0.2, 0.3, 1], clipCount: 0 },
    { sceneIndex: 1, name: 'Verse', color: [0.3, 0.4, 0.5, 1], clipCount: 1 },
    { sceneIndex: 2, name: 'Outro', color: [0.6, 0.7, 0.8, 1], clipCount: 0 },
  ];
  let clips = [
    {
      sceneIndex: 0, name: '', color: null, hasContent: false, isSelected: false,
      isPlaying: false, isRecording: false, isPlaybackQueued: false,
      isRecordingQueued: false, isStopQueued: false,
    },
    {
      sceneIndex: 1, name: 'Verse Clip', color: [0.3, 0.4, 0.5, 1], hasContent: true,
      isSelected: false, isPlaying: false, isRecording: false, isPlaybackQueued: false,
      isRecordingQueued: false, isStopQueued: false,
    },
    {
      sceneIndex: 2, name: '', color: null, hasContent: false, isSelected: false,
      isPlaying: false, isRecording: false, isPlaybackQueued: false,
      isRecordingQueued: false, isStopQueued: false,
    },
  ];
  let sceneOffset = 0;
  let clipOffset = 0;
  const sceneScopeOffsets = { sceneSource: 0, sceneTarget: 0 };
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 1,
    scopeGeneration: 0,
    state: { buildId, extensionInstanceId },
  };
  const service = {
    bridge,
    commands,
    get scenes() { return structuredClone(scenes); },
    get clips() { return structuredClone(clips); },
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': project,
        'project.exists': true,
        'transport.isPlaying': false,
        'scenes.itemCount': scenes.length,
        'scenes.scrollPosition': sceneOffset,
        'cursorTrack.exists': true,
        'cursorTrack.channelId': 'track-01',
        'cursorTrack.clipLauncherSlotBank.itemCount': clips.length,
        'cursorTrack.clipLauncherSlotBank.scrollPosition': clipOffset,
      };
      if (Object.hasOwn(values, path)) return { value: values[path], observedRevision: 1, context: `offline:${path}` };
      throw new Error(`unexpected synthetic scene read: ${path}`);
    },
    async page(path, offset) {
      assert.ok(Number.isInteger(offset) && offset >= 0);
      if (path === 'scenes.scrollPosition') sceneOffset = offset;
      else if (path === 'cursorTrack.clipLauncherSlotBank.scrollPosition') clipOffset = offset;
      else if (path === 'sceneSource.bank.scrollPosition') sceneScopeOffsets.sceneSource = offset;
      else if (path === 'sceneTarget.bank.scrollPosition') sceneScopeOffsets.sceneTarget = offset;
      else throw new Error(`unexpected synthetic paging path: ${path}`);
      return { success: true, verified: true, executed: false, value: offset };
    },
    async listTracks() {
      return { tracks: [{ id: 'track-01' }], master: { id: 'master' } };
    },
    async track(target) {
      assert.equal(target.id, 'track-01');
      return { id: 'track-01', handle: 'cursorTrack' };
    },
    async call(request) {
      commands.push(structuredClone(request));
      if (request.op === 'projectIdentity') {
        return { success: true, data: { project, projectRootId } };
      }
      if (request.op === 'launcherWindow' || request.op === 'launcherItems') {
        const isSceneBank = request.kind === 'scenes';
        const rows = isSceneBank ? scenes : clips;
        const offset = request.offset ?? (isSceneBank ? sceneOffset : clipOffset);
        const items = request.op === 'launcherItems'
          ? structuredClone(rows.slice(offset, offset + request.limit))
          : [];
        return syntheticSceneLauncherWindow(request, {
          count: rows.length,
          offset,
          items,
          itemsIncluded: request.op === 'launcherItems',
        });
      }
      if (request.op === 'sceneScopeState') {
        const index = sceneScopeOffsets[request.scope];
        assert.ok(Number.isInteger(index), `unexpected synthetic scene scope: ${request.scope}`);
        return {
          success: true,
          data: {
            project,
            projectRootId,
            sceneCount: scenes.length,
            offset: index,
            exists: true,
            ...scenes[index],
          },
        };
      }
      if (request.op === 'sceneMutation') {
        assert.equal(request.action, 'create');
        assert.equal(request.expectedCount, scenes.length);
        assert.equal(request.confirm, true);
        const sceneIndex = scenes.length;
        const scene = { sceneIndex, name: 'New Scene', color: [0, 0, 0, 1], clipCount: 0 };
        scenes.push(scene);
        clips.push({
          sceneIndex, name: '', color: null, hasContent: false, isSelected: false,
          isPlaying: false, isRecording: false, isPlaybackQueued: false,
          isRecordingQueued: false, isStopQueued: false,
        });
        return { success: true, verified: true, executed: true, scene: structuredClone(scene) };
      }
      if (request.op === 'mutateSceneStructure') {
        assert.equal(request.action, 'copy');
        assert.equal(request.beforeSource.sceneIndex, sourceIndex);
        const destinationIndex = request.beforeTarget.sceneIndex;
        assert.equal(scenes[destinationIndex].clipCount, 0);
        assert.equal(clips[destinationIndex].hasContent, false);
        scenes[destinationIndex] = { ...scenes[sourceIndex], sceneIndex: destinationIndex };
        clips[destinationIndex] = { ...clips[sourceIndex], sceneIndex: destinationIndex };
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic scene operation: ${request.op}`);
    },
  };
  return service;
}

test('registered bitwig_duplicate_scene appends a synthetic copy and independent scene inventory confirms it', async () => {
  const duplicate = definitions.find(item => item.name === 'bitwig_duplicate_scene');
  const list = definitions.find(item => item.name === 'bitwig_list_scenes');
  assert.ok(duplicate, 'the Full192 registry contains bitwig_duplicate_scene');
  assert.ok(list, 'the Full192 registry contains bitwig_list_scenes');
  const args = z.object(duplicate.schema).strict().parse({
    sceneIndex: sourceIndex,
    expectedName: 'Verse',
    expectedCount: 3,
    confirm: true,
    dryRun: false,
  });
  const listArgs = z.object(list.schema).strict().parse({ offset: 0, limit: 16 });
  const service = sceneDuplicateService();
  const originalScenes = service.scenes;
  const originalClips = service.clips;
  const session = await connectOfflineMcpClient(service);

  try {
    const duplicateResponse = await session.client.callTool({ name: 'bitwig_duplicate_scene', arguments: args });
    assert.equal(duplicateResponse.isError, false, JSON.stringify(duplicateResponse.structuredContent));
    const result = duplicateResponse.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, true);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'TARGET_STATE_VERIFIED');
    assert.equal(result.beforeCount, 3);
    assert.equal(result.actualCount, 4);
    assert.equal(result.destinationIndex, 3);
    assert.equal(result.originalRowsPreserved, true);
    assert.equal(result.contentVerified, false);
    assert.deepEqual(result.order, [0, 1, 2, 1]);
    assert.deepEqual(result.scene, { ...originalScenes[sourceIndex], sceneIndex: 3 });

    const mutations = service.commands.filter(command =>
      command.op === 'sceneMutation' || command.op === 'mutateSceneStructure');
    assert.deepEqual(mutations.map(command => [command.op, command.action]), [
      ['sceneMutation', 'create'],
      ['mutateSceneStructure', 'copy'],
    ]);
    assert.equal(mutations.filter(command => command.op === 'sceneMutation').length, 1);
    assert.equal(mutations[0].expectedCount, originalScenes.length);
    assert.equal(mutations[1].beforeTarget.clipCount, 0);

    const inventoryResponse = await session.client.callTool({ name: 'bitwig_list_scenes', arguments: listArgs });
    assert.equal(inventoryResponse.isError, false, JSON.stringify(inventoryResponse.structuredContent));
    const inventory = inventoryResponse.structuredContent;
    assert.equal(inventory.success, true);
    assert.equal(inventory.verified, true);
    assert.equal(inventory.complete, true);
    assert.equal(inventory.totalItems, 4);
    const metadata = rows => rows.map(({ sceneIndex, name, color, clipCount }) => ({ sceneIndex, name, color, clipCount }));
    assert.deepEqual(metadata(inventory.items.slice(0, originalScenes.length)), metadata(originalScenes));
    assert.deepEqual(inventory.items.at(-1), { ...originalScenes[sourceIndex], sceneIndex: 3 });
    assert.deepEqual(inventory.items.map(scene => scene.sceneIndex), [0, 1, 2, 3]);

    const finalSlots = service.clips;
    assert.deepEqual(finalSlots.slice(0, originalClips.length), originalClips);
    assert.deepEqual(finalSlots.at(-1), { ...originalClips[sourceIndex], sceneIndex: 3 });
  } finally {
    await session.close();
  }
});
