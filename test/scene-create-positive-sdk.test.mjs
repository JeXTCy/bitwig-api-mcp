import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { syntheticSceneLauncherWindow } from './fixtures/scene-native-protocol.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const buildId = 'c'.repeat(64);
const extensionInstanceId = '00000000-0000-4000-8000-000000000001';
const project = 'New 1';
const projectRootId = 'root';

function sceneCreateService() {
  let scenes = [
    { sceneIndex: 0, name: 'Opening', color: [0.1, 0.2, 0.3, 1], clipCount: 0 },
    { sceneIndex: 1, name: 'Middle', color: [0.3, 0.4, 0.5, 1], clipCount: 0 },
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
          valueFreshness: 'stableGetters',
        });
      }
      if (request.op === 'sceneMutation') {
        assert.equal(request.action, 'create');
        assert.equal(request.expectedCount, 2);
        assert.equal(request.path, undefined);
        assert.equal(request.confirm, true);
        assert.equal(request.dryRun, false);
        assert.ok(request.preconditions.some(item => item.path === 'scenes.itemCount' && item.value === 2));
        assert.ok(request.preconditions.some(item => item.path === 'application.projectName' && item.value === project));
        assert.equal(scenes.length, 2, 'the synthetic scene count still matches the fresh inventory before dispatch');
        scenes = [
          ...scenes,
          { sceneIndex: 2, name: 'Generated Scene', color: [0.25, 0.5, 0.75, 1], clipCount: 0 },
        ];
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic scene call: ${request.op}`);
    },
  };
  return service;
}

test('registered bitwig_create_scene appends one synthetic empty scene and a separate bitwig_list_scenes call reads the complete inventory', async () => {
  const create = definitions.find(item => item.name === 'bitwig_create_scene');
  const list = definitions.find(item => item.name === 'bitwig_list_scenes');
  assert.ok(create);
  assert.ok(list);
  const createArgs = z.object(create.schema).strict().parse({ expectedCount: 2, confirm: true, dryRun: false });
  const listArgs = z.object(list.schema).strict().parse({ offset: 0, limit: 16 });
  const service = sceneCreateService();
  const original = service.scenes;
  const session = await connectOfflineMcpClient(service);

  try {
    const createResponse = await session.client.callTool({ name: 'bitwig_create_scene', arguments: createArgs });
    assert.equal(createResponse.isError, false, JSON.stringify(createResponse.structuredContent));
    const result = createResponse.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, true);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'TARGET_STATE_VERIFIED');
    assert.equal(result.previousCount, 2);
    assert.equal(result.actualCount, 3);
    assert.deepEqual(result.scene, service.scenes[2]);
    assert.equal(result.scene.clipCount, 0);
    assert.equal(result.contentVerified, false);
    assert.equal(result.nativeBitwigVerified, false);

    const mutations = service.commands.filter(command => command.op === 'sceneMutation');
    assert.equal(mutations.length, 1, 'exactly one synthetic create command is dispatched');
    assert.equal(mutations[0].action, 'create');
    assert.equal(mutations[0].expectedCount, 2);
    assert.equal(mutations[0].dryRun, false);

    const inventoryResponse = await session.client.callTool({ name: 'bitwig_list_scenes', arguments: listArgs });
    assert.equal(inventoryResponse.isError, false, JSON.stringify(inventoryResponse.structuredContent));
    const inventory = inventoryResponse.structuredContent;
    assert.equal(inventory.success, true);
    assert.equal(inventory.verified, true);
    assert.equal(inventory.complete, true);
    assert.equal(inventory.totalItems, 3);
    assert.deepEqual(
      inventory.items.slice(0, original.length).map(({ sceneIndex, name, color, clipCount }) => ({ sceneIndex, name, color, clipCount })),
      original,
      'the complete independent getter preserves metadata for every earlier scene',
    );
    assert.equal(inventory.items[2].sceneIndex, 2);
    assert.equal(inventory.items[2].clipCount, 0, 'the newly appended scene is empty');
    assert.equal(inventory.projectScope.project, project);
    assert.equal(service.bridge.connected, true,
      'the bridge metadata is synthetic; the SDK test never opens a live Bitwig connection');
  } finally {
    await session.close();
  }
});
