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

function sceneRenameService() {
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
        assert.equal(request.action, 'rename');
        assert.equal(request.expectedCount, 3);
        assert.equal(request.sceneIndex, 1);
        assert.equal(request.path, 'scenes.1');
        assert.equal(request.newName, 'Chorus');
        assert.equal(request.confirm, true);
        assert.equal(request.dryRun, false);
        const target = scenes[1];
        assert.equal(target.name, 'Verse');
        target.name = request.newName;
        return { success: true, verified: true, executed: true, executionUnknown: false };
      }
      throw new Error(`unexpected synthetic scene call: ${request.op}`);
    },
  };
  return service;
}

test('registered bitwig_control_scene rename changes one synthetic name and independently reads the complete survivor inventory', async () => {
  const control = definitions.find(item => item.name === 'bitwig_control_scene');
  const list = definitions.find(item => item.name === 'bitwig_list_scenes');
  assert.ok(control);
  assert.ok(list);
  const args = z.object(control.schema).strict().parse({
    sceneIndex: 1,
    expectedCount: 3,
    expectedName: 'Verse',
    action: 'rename',
    newName: 'Chorus',
    confirm: true,
    dryRun: false,
  });
  const listArgs = z.object(list.schema).strict().parse({ offset: 0, limit: 16 });
  const service = sceneRenameService();
  const original = service.scenes;
  const session = await connectOfflineMcpClient(service);

  try {
    const renameResponse = await session.client.callTool({ name: 'bitwig_control_scene', arguments: args });
    assert.equal(renameResponse.isError, false, JSON.stringify(renameResponse.structuredContent));
    const result = renameResponse.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, true);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'TARGET_STATE_VERIFIED');
    assert.equal(result.actualCount, 3);
    assert.deepEqual(result.scene, { ...original[1], name: 'Chorus' });
    assert.equal(result.contentVerified, false);

    const mutations = service.commands.filter(command => command.op === 'sceneMutation');
    assert.equal(mutations.length, 1, 'exactly one synthetic rename command was dispatched');
    assert.equal(mutations[0].action, 'rename');
    assert.equal(mutations[0].path, 'scenes.1');
    assert.equal(mutations[0].newName, 'Chorus');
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
        { sceneIndex: 1, name: 'Chorus', color: original[1].color, clipCount: 0 },
        { sceneIndex: 2, name: 'Outro', color: original[2].color, clipCount: 0 },
      ],
    );
  } finally {
    await session.close();
  }
});
