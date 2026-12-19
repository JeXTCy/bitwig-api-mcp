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
const targetColor = [0.9, 0.15, 0.25, 0.8];

function sceneColorService() {
  const scenes = [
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
        assert.equal(request.action, 'color');
        assert.equal(request.expectedCount, 3);
        assert.equal(request.sceneIndex, 1);
        assert.equal(request.path, 'scenes.1');
        assert.deepEqual(request.color, targetColor);
        assert.equal(request.confirm, true);
        assert.equal(request.dryRun, false);
        assert.equal(request.allowContentDeletion, false);
        assert.deepEqual(scenes[1].color, [0.3, 0.4, 0.5, 1]);
        scenes[1].color = [...request.color];
        return { success: true, verified: true, executed: true, executionUnknown: false };
      }
      throw new Error(`unexpected synthetic scene call: ${request.op}`);
    },
  };
  return service;
}

test('registered bitwig_control_scene color changes one synthetic scene and an independent bitwig_list_scenes call reads the result', async () => {
  const control = definitions.find(item => item.name === 'bitwig_control_scene');
  const list = definitions.find(item => item.name === 'bitwig_list_scenes');
  assert.ok(control, 'the Full192 registry contains bitwig_control_scene');
  assert.ok(list, 'the Full192 registry contains bitwig_list_scenes');
  const args = z.object(control.schema).strict().parse({
    sceneIndex: 1,
    expectedCount: 3,
    expectedName: 'Verse',
    action: 'color',
    color: targetColor,
    confirm: true,
    dryRun: false,
  });
  const listArgs = z.object(list.schema).strict().parse({ offset: 0, limit: 16 });
  const service = sceneColorService();
  const original = service.scenes;
  const session = await connectOfflineMcpClient(service);

  try {
    const colorResponse = await session.client.callTool({ name: 'bitwig_control_scene', arguments: args });
    assert.equal(colorResponse.isError, false, JSON.stringify({ result: colorResponse.structuredContent, calls: service.commands }));
    const result = colorResponse.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, true);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'TARGET_STATE_VERIFIED');
    assert.equal(result.actualCount, 3);
    assert.deepEqual(result.scene, { ...original[1], color: targetColor });
    assert.equal(result.verifiedScope, 'complete_scene_metadata_inventory_difference');
    assert.equal(result.contentVerified, false);
    assert.notEqual(result.nativeBitwigVerified, true);

    const mutations = service.commands.filter(command => command.op === 'sceneMutation');
    assert.equal(mutations.length, 1, 'exactly one synthetic scene color command was dispatched');
    assert.equal(mutations[0].action, 'color');
    assert.equal(mutations[0].path, 'scenes.1');
    assert.equal(mutations[0].sceneIndex, 1);
    assert.equal(mutations[0].expectedCount, 3);
    assert.deepEqual(mutations[0].color, targetColor);
    const originalColorPrecondition = mutations[0].preconditions.find(item => item.path === 'scenes.1.color');
    assert.ok(originalColorPrecondition, 'the dispatch is guarded by the observed prior scene color');
    assert.deepEqual(originalColorPrecondition.value, original[1].color);
    assert.ok(mutations[0].preconditions.some(item => item.path === 'scenes.1.name' && item.value === 'Verse'));

    const inventoryResponse = await session.client.callTool({ name: 'bitwig_list_scenes', arguments: listArgs });
    assert.equal(inventoryResponse.isError, false, JSON.stringify(inventoryResponse.structuredContent));
    const inventory = inventoryResponse.structuredContent;
    assert.equal(inventory.success, true);
    assert.equal(inventory.verified, true);
    assert.equal(inventory.complete, true);
    assert.equal(inventory.totalItems, 3);
    assert.deepEqual(
      inventory.items.map(({ sceneIndex, name, color, clipCount }) => ({ sceneIndex, name, color, clipCount })),
      [
        { sceneIndex: 0, name: 'Intro', color: original[0].color, clipCount: 0 },
        { sceneIndex: 1, name: 'Verse', color: targetColor, clipCount: 0 },
        { sceneIndex: 2, name: 'Outro', color: original[2].color, clipCount: 0 },
      ],
    );
    assert.deepEqual(service.scenes[1].color, targetColor);
  } finally {
    await session.close();
  }
});
