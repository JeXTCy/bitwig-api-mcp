import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { syntheticSceneLauncherWindow } from './fixtures/scene-native-protocol.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

// Offline synthetic service only; this verifies the registered SDK workflow, not Bitwig state.
const buildId = 'c'.repeat(64);
const extensionInstanceId = '00000000-0000-4000-8000-000000000001';
const project = 'New 1';
const projectRootId = 'root';

function sceneDeleteService() {
  let scenes = [
    { sceneIndex: 0, name: 'Intro', color: [0.1, 0.2, 0.3, 1], clipCount: 0 },
    { sceneIndex: 1, name: 'Verse', color: [0.3, 0.4, 0.5, 1], clipCount: 0 },
    { sceneIndex: 2, name: 'Outro', color: [0.6, 0.7, 0.8, 1], clipCount: 0 },
  ];
  let sceneOffset = 0;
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
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': project,
        'transport.isPlaying': false,
        'scenes.itemCount': scenes.length,
        'scenes.scrollPosition': sceneOffset,
      };
      if (Object.hasOwn(values, path)) return { value: values[path], observedRevision: 1, context: `offline:${path}` };
      const match = /^scenes\.(\d+)\.(exists|sceneIndex|name|color|clipCount)$/.exec(path);
      if (match) {
        const index = sceneOffset + Number(match[1]);
        const scene = scenes[index];
        const field = match[2];
        return {
          value: field === 'exists' ? Boolean(scene) : scene?.[field],
          observedRevision: 1,
          context: `offline:${path}`,
        };
      }
      throw new Error(`unexpected synthetic scene read: ${path}`);
    },
    async page(path, offset) {
      assert.equal(path, 'scenes.scrollPosition');
      assert.ok(Number.isInteger(offset) && offset >= 0);
      sceneOffset = offset;
      return { success: true, verified: true, executed: false, value: sceneOffset };
    },
    async call(request) {
      commands.push(structuredClone(request));
      if (request.op === 'projectIdentity') {
        return { success: true, data: { project, projectRootId } };
      }
      if (request.op === 'launcherWindow' || request.op === 'launcherItems') {
        const offset = request.op === 'launcherItems' ? request.offset : sceneOffset;
        const items = request.op === 'launcherItems'
          ? structuredClone(scenes.slice(offset, offset + request.limit))
          : [];
        return syntheticSceneLauncherWindow(request, {
          count: scenes.length,
          offset,
          items,
          itemsIncluded: request.op === 'launcherItems',
        });
      }
      if (request.op === 'sceneMutation') {
        assert.equal(request.action, 'delete');
        assert.equal(request.expectedCount, 3);
        assert.equal(request.expectedName, undefined);
        assert.equal(request.sceneIndex, 1);
        assert.equal(request.allowContentDeletion, false);
        assert.equal(request.confirm, true);
        const target = scenes[1];
        assert.equal(target.name, 'Verse');
        assert.equal(target.clipCount, 0);
        scenes.splice(1, 1);
        scenes = scenes.map((scene, sceneIndex) => ({ ...scene, sceneIndex }));
        return { success: true, verified: true, executed: true, executionUnknown: false };
      }
      throw new Error(`unexpected synthetic scene call: ${request.op}`);
    },
  };
  return service;
}

test('registered bitwig_control_scene delete removes one empty scene and independently reads preserved survivors', async () => {
  const control = definitions.find(item => item.name === 'bitwig_control_scene');
  const list = definitions.find(item => item.name === 'bitwig_list_scenes');
  assert.ok(control, 'the Full192 registry contains bitwig_control_scene');
  assert.ok(list, 'the Full192 registry contains bitwig_list_scenes');
  const args = z.object(control.schema).strict().parse({
    sceneIndex: 1,
    expectedCount: 3,
    expectedName: 'Verse',
    action: 'delete',
    allowContentDeletion: false,
    confirm: true,
    dryRun: false,
  });
  const listArgs = z.object(list.schema).strict().parse({ offset: 0, limit: 16 });
  const service = sceneDeleteService();
  const original = service.scenes;
  const session = await connectOfflineMcpClient(service);

  try {
    const deletion = await session.client.callTool({ name: 'bitwig_control_scene', arguments: args });
    assert.equal(deletion.isError, false, JSON.stringify(deletion.structuredContent));
    const result = deletion.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, true);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'TARGET_STATE_VERIFIED');
    assert.equal(result.actualCount, 2);
    assert.equal(result.scene, null);
    assert.deepEqual(result.deletedScene, original[1]);
    assert.equal(result.contentVerified, false);

    const mutations = service.commands.filter(command => command.op === 'sceneMutation');
    assert.equal(mutations.length, 1, 'exactly one synthetic delete command was dispatched');
    assert.equal(mutations[0].action, 'delete');
    assert.equal(mutations[0].path, 'scenes.1');
    assert.equal(mutations[0].sceneIndex, 1);
    assert.equal(mutations[0].expectedCount, 3);
    assert.equal(mutations[0].allowContentDeletion, false);
    assert.ok(mutations[0].preconditions.some(item => item.path === 'transport.isPlaying' && item.value === false));
    assert.ok(mutations[0].preconditions.some(item => item.path === 'scenes.1.name' && item.value === 'Verse'));

    const inventoryResponse = await session.client.callTool({ name: 'bitwig_list_scenes', arguments: listArgs });
    assert.equal(inventoryResponse.isError, false, JSON.stringify(inventoryResponse.structuredContent));
    const inventory = inventoryResponse.structuredContent;
    assert.equal(inventory.success, true);
    assert.equal(inventory.verified, true);
    assert.equal(inventory.complete, true);
    assert.equal(inventory.totalItems, 2);
    assert.deepEqual(
      inventory.items.map(({ sceneIndex, name, color, clipCount }) => ({ sceneIndex, name, color, clipCount })),
      [
        { sceneIndex: 0, name: 'Intro', color: original[0].color, clipCount: 0 },
        { sceneIndex: 1, name: 'Outro', color: original[2].color, clipCount: 0 },
      ],
    );
    assert.deepEqual(service.scenes.map(scene => scene.sceneIndex), [0, 1]);
  } finally {
    await session.close();
  }
});
