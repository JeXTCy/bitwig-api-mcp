import assert from 'node:assert/strict';
import test from 'node:test';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';
import {syntheticLauncherReceipt} from './fixtures/launcher-inventory-protocol.mjs';

const expectedScope = {
  project: 'Synthetic Production Project',
  projectRootId: 'synthetic-production-root',
  buildId: 'f'.repeat(64),
  extensionInstanceId: '00000000-0000-4000-8000-000000000001',
};
const projectScope = {
  projectRootId: expectedScope.projectRootId,
  rootRevision: 1,
  project: expectedScope.project,
  nameRevision: 1,
  extension: {instance: expectedScope.extensionInstanceId, build: expectedScope.buildId},
};

function createSyntheticProductionService() {
  const calls = [];
  const scenes = [];
  const tracks = [];
  let sceneOffset = 0;
  let journal = null;
  const master = {id: 'synthetic-master', name: 'Master', type: 'Master', isMaster: true};
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 1,
    scopeGeneration: 0,
    state: {
      buildId: expectedScope.buildId,
      extensionInstanceId: expectedScope.extensionInstanceId,
    },
  };
  const service = {
    syntheticOnly: true,
    nativeBitwigVerified: false,
    bridge,
    calls,
    batchJournalStore: {
      async begin(executionId, scope) {
        assert.deepEqual(scope, expectedScope);
        assert.match(executionId, /^[0-9a-f-]{36}$/i);
        assert.equal(journal, null, 'this isolated execution creates exactly one local journal');
        journal = {
          schemaVersion: 1,
          executionId,
          expectedScope: structuredClone(scope),
          status: 'RUNNING',
          receipts: [],
          result: null,
        };
        return structuredClone(journal);
      },
      async save(value) {
        journal = structuredClone(value);
      },
      async read(executionId, scope) {
        assert.equal(executionId, journal?.executionId);
        assert.deepEqual(scope, expectedScope);
        return structuredClone(journal);
      },
    },
    async read(path) {
      calls.push({op: 'read', path});
      const fixed = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': expectedScope.project,
        'transport.isPlaying': false,
        'transport.isArrangerRecordEnabled': false,
        'transport.isArrangerAutomationWriteEnabled': false,
        'transport.isClipLauncherAutomationWriteEnabled': false,
        'scenes.itemCount': scenes.length,
        'scenes.scrollPosition': sceneOffset,
        'tracks.itemCount': tracks.length + 1,
      };
      if (Object.hasOwn(fixed, path)) {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          value: fixed[path],
          context: `synthetic-read:${path}`,
          observedRevision: path === 'tracks.itemCount' ? tracks.length + 1 : 1,
          nativeBitwigVerified: false,
        };
      }
      const scene = /^scenes\.(\d+)\.(exists|sceneIndex|name|color|clipCount)$/.exec(path);
      if (scene) {
        const index = sceneOffset + Number(scene[1]);
        const row = scenes[index];
        const field = scene[2];
        const value = field === 'exists' ? Boolean(row) : row?.[field];
        return {
          success: true,
          verified: true,
          executed: false,
          value,
          context: `synthetic-read:${path}`,
          observedRevision: 1,
          nativeBitwigVerified: false,
        };
      }
      const track = /^tracks\.(\d+)\.(mute|arm|name)$/.exec(path);
      if (track) {
        const row = tracks[Number(track[1])];
        assert.ok(row, `track exists for synthetic read ${path}`);
        return {
          success: true,
          verified: true,
          executed: false,
          value: row[track[2]],
          context: row.context,
          observedRevision: row.revision,
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic read: ${path}`);
    },
    async page(path, value) {
      assert.equal(path, 'scenes.scrollPosition');
      assert.ok(Number.isInteger(value) && value >= 0);
      sceneOffset = value;
      calls.push({op: 'page', path, value});
      return {success: true, verified: true, executed: false, value, nativeBitwigVerified: false};
    },
    async listTracks() {
      calls.push({op: 'listTracks'});
      const rows = structuredClone(tracks);
      const bankItems = [...rows, master].map((track, bankIndex) => ({...track, bankIndex}));
      return {
        success: true,
        verified: true,
        count: rows.length,
        bankItemCount: bankItems.length,
        tracks: rows,
        master: structuredClone(master),
        bankItems,
        bankWindow: {size: 16, offset: 0, capacity: 16},
        projectScope: structuredClone(projectScope),
        nativeBitwigVerified: false,
      };
    },
    async track(target) {
      const found = tracks.find(row => row.id === target.id);
      assert.ok(found, `synthetic track resolves: ${target.id}`);
      return structuredClone(found);
    },
    async set(path, value, options = {}) {
      const previous = await service.read(path);
      return service.call({
        op: 'set',
        path,
        value,
        expectedCurrent: options.expectedCurrent ?? previous.value,
        context: options.context ?? previous.context,
        confirm: true,
        dryRun: options.dryRun ?? false,
      });
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'projectIdentity') {
        return {
          success: true,
          verified: true,
          executed: false,
          data: {project: expectedScope.project, projectRootId: expectedScope.projectRootId},
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'launcherWindow' || command.op === 'launcherItems') {
        const offset = command.op === 'launcherItems' ? command.offset : sceneOffset;
        const items = command.op === 'launcherItems'
          ? structuredClone(scenes.slice(offset, offset + command.limit))
          : [];
        return syntheticLauncherReceipt(expectedScope, {
          kind: 'scenes',
          size: 16,
          count: scenes.length,
          offset,
          items,
          itemsIncluded: command.op === 'launcherItems',
          valueFreshness: 'stableGetters',
        });
      }
      if (command.op === 'sceneMutation') {
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.equal(command.project, expectedScope.project);
        assert.equal(command.projectRootId, expectedScope.projectRootId);
        assert.equal(command.expectedCount, scenes.length);
        if (command.action === 'create') {
          scenes.push({
            sceneIndex: scenes.length,
            name: `Synthetic Scene ${scenes.length + 1}`,
            color: [0.2, 0.4, 0.6, 1],
            clipCount: 0,
          });
        } else {
          assert.equal(command.action, 'rename');
          const row = scenes[command.sceneIndex];
          assert.ok(row, 'rename target exists in the synthetic scene inventory');
          assert.equal(row.name, command.preconditions.find(item => item.path === `scenes.${command.sceneIndex}.name`)?.value);
          row.name = command.newName;
        }
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'SYNTHETIC_ONLY',
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'inspect') {
        assert.equal(command.path, 'application');
        return {success: true, verified: true, executed: false, data: {context: 'synthetic-application-context'}, nativeBitwigVerified: false};
      }
      if (command.op === 'invoke') {
        assert.equal(command.path, 'application');
        assert.equal(command.method, 'createInstrumentTrack');
        assert.deepEqual(command.args, [-1]);
        assert.equal(command.dryRun, false);
        assert.ok(command.preconditions.some(item => item.path === 'application.projectName' && item.value === expectedScope.project));
        assert.ok(command.preconditions.some(item => item.path === 'tracks.itemCount' && item.value === tracks.length + 1));
        const index = tracks.length;
        tracks.push({
          id: 'synthetic-instrument-1',
          name: 'Synthetic Instrument',
          type: 'Instrument',
          handle: `tracks.${index}`,
          context: `synthetic-track-context-${index}`,
          mute: false,
          arm: true,
          revision: 1,
          nativeBitwigVerified: false,
        });
        return {success: true, verified: false, executed: true, executionUnknown: false, state: 'SYNTHETIC_ONLY', nativeBitwigVerified: false};
      }
      if (command.op === 'set') {
        const match = /^tracks\.(\d+)\.(mute|arm|name)$/.exec(command.path);
        assert.ok(match, `expected the planned mute/arm setter, got ${command.path}`);
        const row = tracks[Number(match[1])];
        assert.ok(row);
        assert.equal(command.expectedCurrent, row[match[2]]);
        assert.equal(command.context, row.context);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        row[match[2]] = command.value;
        row.revision += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'TARGET_STATE_VERIFIED',
          actual: command.value,
          context: row.context,
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic command: ${command.op}`);
    },
  };
  Object.defineProperty(service, 'syntheticState', {
    get() {
      return {scenes: structuredClone(scenes), tracks: structuredClone(tracks), journal: structuredClone(journal)};
    },
  });
  return service;
}

test('registered bitwig_build_production executes a five-step synthetic MCP workflow and separate SDK getters confirm its final state', async () => {
  const build = definitions.find(item => item.name === 'bitwig_build_production');
  const listScenes = definitions.find(item => item.name === 'bitwig_list_scenes');
  const listTracks = definitions.find(item => item.name === 'bitwig_list_tracks');
  assert.ok(build);
  assert.ok(listScenes);
  assert.ok(listTracks);
  const input = z.object(build.schema).strict().parse({
    expectedScope,
    expectedSceneCount: 0,
    sections: [{key: 'intro', name: 'Intro', lengthBeats: 4}],
    tracks: [{name: 'Synthetic Instrument', type: 'instrument'}],
    confirm: true,
    dryRun: false,
  });
  const service = createSyntheticProductionService();
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({name: build.name, arguments: input});
    const debugTail = service.calls.slice(-10).map(({op, path, method, value, result, success, verified, executed, code}) => ({op, path, method, value, result, success, verified, executed, code}));
    assert.equal(response.isError, false, JSON.stringify({result: response.structuredContent, debugTail}));
    const result = response.structuredContent;
    assert.equal(result.success, true, JSON.stringify({result, debugTail}));
    assert.equal(result.verified, true);
    assert.equal(result.executed, true);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'BATCH_TARGETS_VERIFIED');
    assert.equal(result.productionScope, 'new_tracks_and_launcher_sections');
    assert.deepEqual(result.coverage, {tracks: 1, groups: 0, sections: 1, clips: 0, devices: 0, sends: 0});
    assert.equal(result.noteCount, 0);
    assert.equal(result.completedSteps, 5);
    assert.deepEqual(result.unstartedSteps, []);
    assert.equal(result.arrangerTimelineVerified, false);
    assert.equal(result.audioVerified, false);
    assert.equal(result.persistenceVerified, false);
    assert.ok(result.receipts.every(receipt => receipt.result.success === true && receipt.result.verified === true));
    assert.deepEqual(result.receipts.map(receipt => receipt.tool), [
      'bitwig_create_scene',
      'bitwig_control_scene',
      'bitwig_create_track',
      'bitwig_set_track_property',
      'bitwig_set_track_property',
    ]);
    assert.ok(result.receipts.every(receipt => receipt.result.nativeBitwigVerified !== true));

    const sceneReadback = await session.client.callTool({
      name: listScenes.name,
      arguments: z.object(listScenes.schema).strict().parse({offset: 0, limit: 16}),
    });
    assert.equal(sceneReadback.isError, false, JSON.stringify(sceneReadback.structuredContent));
    assert.equal(sceneReadback.structuredContent.success, true);
    assert.equal(sceneReadback.structuredContent.verified, true);
    assert.equal(sceneReadback.structuredContent.complete, true);
    assert.equal(sceneReadback.structuredContent.totalItems, 1);
    assert.equal(sceneReadback.structuredContent.items[0].name, 'Intro');
    assert.equal(sceneReadback.structuredContent.items[0].clipCount, 0);

    const trackReadback = await session.client.callTool({name: listTracks.name, arguments: {}});
    assert.equal(trackReadback.isError, false, JSON.stringify(trackReadback.structuredContent));
    assert.equal(trackReadback.structuredContent.success, true);
    assert.equal(trackReadback.structuredContent.verified, true);
    assert.equal(trackReadback.structuredContent.count, 1);
    assert.equal(trackReadback.structuredContent.master.id, 'synthetic-master');
    assert.deepEqual(trackReadback.structuredContent.tracks.map(({id, name, type, mute, arm}) => ({id, name, type, mute, arm})), [{
      id: 'synthetic-instrument-1',
      name: 'Synthetic Instrument',
      type: 'Instrument',
      mute: true,
      arm: false,
    }]);
    assert.equal(trackReadback.structuredContent.nativeBitwigVerified, false);

    const state = service.syntheticState;
    assert.equal(state.scenes[0].name, 'Intro');
    assert.equal(state.tracks[0].mute, true);
    assert.equal(state.tracks[0].arm, false);
    assert.equal(state.journal.status, 'TERMINAL');
    assert.equal(state.journal.result.state, 'BATCH_TARGETS_VERIFIED');
    assert.equal(state.journal.receipts.length, 5);
    assert.equal(service.calls.filter(command => command.op === 'sceneMutation' && command.action === 'create').length, 1);
    assert.equal(service.calls.filter(command => command.op === 'sceneMutation' && command.action === 'rename').length, 1);
    assert.equal(service.calls.filter(command => command.op === 'invoke' && command.method === 'createInstrumentTrack').length, 1);
    assert.equal(service.calls.filter(command => command.op === 'set').length, 3);
    assert.equal(service.syntheticOnly, true);
    assert.equal(service.nativeBitwigVerified, false);
  } finally {
    await session.close();
  }
});
