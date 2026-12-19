import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';
import { syntheticLauncherReceipt } from './fixtures/launcher-inventory-protocol.mjs';

// The SDK and service are synthetic and in-memory. This does not prove native Bitwig state.
const project = 'Offline Clip Delete Readback';
const projectRootId = 'offline-clip-delete-root';
const trackId = 'offline-clip-delete-track';
const trackPath = 'cursorTrack';
const bankPath = `${trackPath}.clipLauncherSlotBank`;
const targetName = 'Synthetic Bass';
const targetColor = [0.1, 0.2, 0.3, 1];

const slot = (sceneIndex, { name = '', color = null, hasContent = false, isPlaying = false,
  isRecording = false, isPlaybackQueued = false, isRecordingQueued = false, isStopQueued = false } = {}) => ({
  sceneIndex,
  name,
  color,
  hasContent,
  isSelected: false,
  isPlaying,
  isRecording,
  isPlaybackQueued,
  isRecordingQueued,
  isStopQueued,
});

const publicSlot = row => Object.fromEntries([
  'sceneIndex', 'name', 'color', 'hasContent', 'isSelected', 'isPlaying',
  'isPlaybackQueued', 'isRecording', 'isRecordingQueued', 'isStopQueued',
].map(field => [field, row[field]]));

function clipDeleteFixture() {
  const rows = [
    slot(0, { name: targetName, color: targetColor, hasContent: true }),
    slot(1, { name: 'Preserved Lead', color: [0.2, 0.4, 0.6, 1], hasContent: true }),
    slot(2),
  ];
  const originalRows = structuredClone(rows);
  const positions = new Map();
  const commands = [];
  const projectScope = { project, projectRootId };
  const service = {
    commands,
    async track(target) {
      assert.equal(target.id, trackId);
      return { id: trackId, handle: trackPath, name: 'Offline Track', isMaster: false };
    },
    async focusTrack(target) {
      assert.equal(target.id, trackId);
      return { id: trackId, handle: trackPath };
    },
    async read(path) {
      if (path === 'project.getRootTrackGroup.channelId') return { value: projectRootId, observedRevision: 1 };
      if (path === 'project.getRootTrackGroup.exists') return { value: true, observedRevision: 1 };
      if (path === 'application.projectName') return { value: project, observedRevision: 1 };
      if (path === `${bankPath}.scrollPosition`) return { value: positions.get(path) ?? 0, observedRevision: 1 };
      if (path === `${trackPath}.channelId`) return { value: trackId, context: 'synthetic-track-context' };
      const match = /^cursorTrack\.clips\.(\d+)\.(.+)$/.exec(path);
      if (match) {
        const sceneIndex = Number(match[1]);
        const field = match[2];
        const current = rows[sceneIndex];
        assert.ok(current, `unknown synthetic slot ${sceneIndex}`);
        if (field === 'sceneIndex') return { value: current.sceneIndex, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'name') return { value: current.name, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'hasContent') return { value: current.hasContent, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'isPlaying') return { value: current.isPlaying, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'isRecording') return { value: current.isRecording, context: `synthetic-slot-${sceneIndex}` };
      }
      throw new Error(`unexpected synthetic read ${path}`);
    },
    async page(path, value) {
      positions.set(path, value);
      commands.push({ op: 'page', path, value });
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'launcherWindow' || command.op === 'launcherItems') {
        assert.equal(command.trackPath, trackPath);
        assert.equal(command.trackId, trackId);
        const offset = positions.get(`${bankPath}.scrollPosition`) ?? 0;
        return syntheticLauncherReceipt(projectScope, {
          kind: 'clips',
          trackPath,
          trackId,
          count: rows.length,
          offset,
          items: command.op === 'launcherItems'
            ? structuredClone(rows.slice(command.offset, command.offset + command.limit))
            : [],
          itemsIncluded: command.op === 'launcherItems',
          valueFreshness: 'stableGetters',
        });
      }
      if (command.op === 'inspect') {
        assert.equal(command.path, `${trackPath}.clips.0`);
        return {
          success: true,
          verified: true,
          executed: false,
          data: { context: 'synthetic-target-slot-context' },
        };
      }
      throw new Error(`unexpected synthetic operation ${command.op}`);
    },
    async invoke(path, method, args, verifyPath, expected, options) {
      commands.push({ op: 'invoke', path, method, args, verifyPath, expected, options: structuredClone(options) });
      assert.equal(path, `${trackPath}.clips.0`);
      assert.equal(method, 'deleteObject');
      assert.deepEqual(args, []);
      assert.equal(verifyPath, `${trackPath}.clips.0.hasContent`);
      assert.equal(expected, false);
      assert.equal(options.context, 'synthetic-target-slot-context');
      assert.equal(options.dryRun, false);
      assert.equal(options.clipSlotPath, `${trackPath}.clips.0`);
      assert.equal(options.projectScope.project, project);
      assert.equal(options.projectScope.projectRootId, projectRootId);
      const preconditions = new Map(options.preconditions.map(condition => [condition.path, condition.value]));
      assert.equal(preconditions.get(`${trackPath}.channelId`), trackId);
      assert.equal(preconditions.get(`${trackPath}.clips.0.sceneIndex`), 0);
      assert.equal(preconditions.get(`${trackPath}.clips.0.name`), targetName);
      assert.equal(preconditions.get(`${trackPath}.clips.0.hasContent`), true);
      assert.equal(preconditions.get(`${trackPath}.clips.0.isPlaying`), false);
      assert.equal(preconditions.get(`${trackPath}.clips.0.isRecording`), false);
      assert.deepEqual(rows[0], originalRows[0], 'the exact target is populated and inactive at dispatch');

      rows[0] = slot(0);
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'TARGET_STATE_VERIFIED',
        actual: false,
        syntheticFixture: 'offline_clip_delete_only',
      };
    },
  };
  return { service, originalRows };
}

test('registered bitwig_control_clip delete removes one inactive synthetic slot and a separate bitwig_list_clips call reads survivors', async () => {
  const tool = definitions.find(item => item.name === 'bitwig_control_clip');
  const readTool = definitions.find(item => item.name === 'bitwig_list_clips');
  assert.ok(tool, 'the Full192 registry contains bitwig_control_clip');
  assert.ok(readTool, 'the Full192 registry contains bitwig_list_clips');
  const input = z.object(tool.schema).strict().parse({
    track: { id: trackId },
    sceneIndex: 0,
    action: 'delete',
    expectedName: targetName,
    confirm: true,
    dryRun: false,
  });
  const listArguments = { track: { id: trackId }, offset: 0, limit: 128 };
  const { service, originalRows } = clipDeleteFixture();
  const session = await connectOfflineMcpClient(service);

  try {
    const before = await session.client.callTool({
      name: readTool.name,
      arguments: z.object(readTool.schema).strict().parse(listArguments),
    });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.verified, true);
    assert.equal(before.structuredContent.complete, true);
    assert.equal(before.structuredContent.totalItems, originalRows.length);
    assert.equal(before.structuredContent.trackId, trackId);
    assert.equal(before.structuredContent.trackPath, trackPath);
    assert.deepEqual(before.structuredContent.items[0], originalRows[0]);

    const deletion = await session.client.callTool({ name: tool.name, arguments: input });
    assert.equal(deletion.isError, false, JSON.stringify({ result: deletion.structuredContent, commands: service.commands }));
    assert.equal(deletion.structuredContent.success, true);
    assert.equal(deletion.structuredContent.verified, true);
    assert.equal(deletion.structuredContent.executed, true);
    assert.equal(deletion.structuredContent.executionUnknown, false);
    assert.equal(deletion.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(deletion.structuredContent.actual, false);
    assert.equal(deletion.structuredContent.syntheticFixture, 'offline_clip_delete_only');

    const invocations = service.commands.filter(command => command.op === 'invoke');
    assert.equal(invocations.length, 1, 'deleteObject is dispatched exactly once');
    assert.equal(invocations[0].path, `${trackPath}.clips.0`);
    assert.equal(invocations[0].method, 'deleteObject');
    assert.deepEqual(invocations[0].args, []);
    assert.equal(invocations[0].verifyPath, `${trackPath}.clips.0.hasContent`);
    assert.equal(invocations[0].expected, false);
    assert.equal(invocations[0].options.dryRun, false);

    const readbackStart = service.commands.length;
    const after = await session.client.callTool({
      name: readTool.name,
      arguments: z.object(readTool.schema).strict().parse(listArguments),
    });
    assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
    const inventory = after.structuredContent;
    assert.equal(inventory.success, true);
    assert.equal(inventory.verified, true);
    assert.equal(inventory.complete, true);
    assert.equal(inventory.totalItems, originalRows.length);
    assert.equal(inventory.trackId, trackId);
    assert.equal(inventory.trackPath, trackPath);

    const target = inventory.items[0];
    assert.deepEqual(publicSlot(target), slot(0));
    assert.equal(target.hasContent, false, 'the targeted launcher slot is independently observed empty');

    assert.deepEqual(publicSlot(inventory.items[1]), originalRows[1], 'the populated unrelated slot retains every public row field');
    assert.deepEqual(publicSlot(inventory.items[2]), originalRows[2], 'the unrelated empty slot retains every public row field');
    assert.ok(service.commands.slice(readbackStart).some(command =>
      command.op === 'launcherItems' && command.trackId === trackId && command.trackPath === trackPath),
    'the separate registered list_clips call reads the final scoped inventory');
    assert.equal(service.commands.filter(command => command.op === 'invoke').length, 1,
      'the separate getter performs no additional write');
  } finally {
    await session.close();
  }
});
