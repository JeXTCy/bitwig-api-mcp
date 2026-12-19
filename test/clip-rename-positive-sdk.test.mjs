import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';
import { syntheticLauncherReceipt } from './fixtures/launcher-inventory-protocol.mjs';

const project = 'Offline Clip Rename Test Project';
const projectRootId = 'offline-clip-rename-root';
const trackId = 'offline-clip-rename-track';
const trackPath = 'cursorTrack';
const bankPath = `${trackPath}.clipLauncherSlotBank`;
const previousName = 'Synthetic Bass';
const requestedName = 'Synthetic Bass Renamed';

const slot = (sceneIndex, { name = '', color = null, hasContent = false } = {}) => ({
  sceneIndex,
  name,
  color,
  hasContent,
  isSelected: false,
  isPlaying: false,
  isRecording: false,
  isPlaybackQueued: false,
  isRecordingQueued: false,
  isStopQueued: false,
});

function clipRenameFixture() {
  const rows = [
    slot(0, { name: previousName, color: [0.1, 0.2, 0.3, 1], hasContent: true }),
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
      if (path === 'launcherSelection.track.channelId') return { value: trackId, context: 'synthetic-selection-context' };
      if (path === 'launcherSelection.slot.sceneIndex') return { value: 0, context: 'synthetic-selection-context' };
      const clipMatch = /^cursorTrack\.clips\.(\d+)\.(.+)$/.exec(path);
      if (clipMatch) {
        const sceneIndex = Number(clipMatch[1]);
        const field = clipMatch[2];
        const current = rows[sceneIndex];
        assert.ok(current, `unknown synthetic slot ${sceneIndex}`);
        if (field === 'sceneIndex') return { value: current.sceneIndex, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'name') return { value: current.name, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'hasContent') return { value: current.hasContent, context: `synthetic-slot-${sceneIndex}` };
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
      if (command.op === 'projectIdentity') {
        return { success: true, data: { project, projectRootId } };
      }
      if (command.op === 'inspect') {
        return { success: true, verified: true, executed: false, data: { context: 'synthetic-selection-context' } };
      }
      if (command.op === 'bindNoteCursor') {
        assert.equal(command.cursor, 'selection');
        assert.equal(command.trackId, trackId);
        assert.equal(command.sceneIndex, 0);
        assert.ok(command.preconditions.some(condition => condition.path === `${trackPath}.clips.0.name` && condition.value === previousName));
        return { success: true, verified: true, executed: true, context: 'synthetic-selection-context' };
      }
      throw new Error(`unexpected synthetic operation ${command.op}`);
    },
    async invoke(path, method, args, verifyPath, expected, options) {
      commands.push({ op: 'invoke', path, method, args, verifyPath, expected, options: structuredClone(options) });
      assert.equal(path, 'launcherSelection');
      assert.equal(method, 'setName');
      assert.deepEqual(args, [requestedName]);
      assert.equal(verifyPath, 'launcherSelection.slot.name');
      assert.equal(expected, requestedName);
      assert.ok(options.preconditions.some(condition => condition.path === 'launcherSelection.track.channelId' && condition.value === trackId));
      assert.ok(options.preconditions.some(condition => condition.path === 'launcherSelection.slot.sceneIndex' && condition.value === 0));
      assert.ok(options.preconditions.some(condition => condition.path === 'launcherSelection.slot.name' && condition.value === previousName));
      assert.ok(options.preconditions.some(condition => condition.path === 'launcherSelection.slot.hasContent' && condition.value === true));
      rows[0].name = requestedName;
      return {
        success: true,
        verified: true,
        executed: true,
        state: 'TARGET_STATE_VERIFIED',
        previous: previousName,
        actual: requestedName,
        syntheticFixture: 'offline_clip_rename_only',
      };
    },
  };
  return { service, originalRows };
}

test('registered bitwig_control_clip rename uses guarded selection and a separate complete SDK inventory readback', async () => {
  const tool = definitions.find(item => item.name === 'bitwig_control_clip');
  const readTool = definitions.find(item => item.name === 'bitwig_list_clips');
  assert.ok(tool, 'registered clip control route exists');
  assert.ok(readTool, 'registered clip inventory route exists');
  const input = z.object(tool.schema).strict().parse({
    track: { id: trackId },
    sceneIndex: 0,
    action: 'rename',
    expectedName: previousName,
    newName: requestedName,
    confirm: true,
    dryRun: false,
  });
  const { service, originalRows } = clipRenameFixture();
  const session = await connectOfflineMcpClient(service);
  try {
    const renamed = await session.client.callTool({ name: tool.name, arguments: input });
    assert.equal(renamed.isError, false, JSON.stringify(renamed.structuredContent));
    const result = renamed.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, true);
    assert.equal(result.state, 'TARGET_STATE_VERIFIED');
    assert.equal(result.previous, previousName);
    assert.equal(result.actual, requestedName);
    assert.equal(result.bindingRoot, 'launcherSelection');
    assert.equal(result.pinSupported, false);
    assert.equal(result.independentSlotReadbackVerified, true);

    const inventoryStart = service.commands.length;
    const readback = await session.client.callTool({
      name: readTool.name,
      arguments: { track: { id: trackId }, offset: 0, limit: 128 },
    });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
    const inventory = readback.structuredContent;
    assert.equal(inventory.success, true);
    assert.equal(inventory.verified, true);
    assert.equal(inventory.complete, true);
    assert.equal(inventory.totalItems, originalRows.length);
    assert.equal(inventory.items[0].sceneIndex, 0);
    assert.equal(inventory.items[0].name, requestedName);
    assert.equal(inventory.items[0].hasContent, true);
    assert.deepEqual(inventory.items[0].color, originalRows[0].color);
    assert.deepEqual(inventory.items[1], originalRows[1], 'unmodified populated clip survives exactly');
    assert.deepEqual({
      sceneIndex: inventory.items[2].sceneIndex,
      name: inventory.items[2].name,
      color: inventory.items[2].color,
      hasContent: inventory.items[2].hasContent,
      isSelected: inventory.items[2].isSelected,
      isPlaying: inventory.items[2].isPlaying,
      isRecording: inventory.items[2].isRecording,
      isPlaybackQueued: inventory.items[2].isPlaybackQueued,
      isRecordingQueued: inventory.items[2].isRecordingQueued,
      isStopQueued: inventory.items[2].isStopQueued,
    }, originalRows[2], 'unmodified empty slot survives exactly');

    const nameInvocations = service.commands.filter(command => command.op === 'invoke' && command.method === 'setName');
    assert.equal(nameInvocations.length, 1, 'the requested clip name setter runs exactly once');
    assert.ok(service.commands.slice(inventoryStart).some(command =>
      command.op === 'launcherItems' && command.trackId === trackId), 'separate list_clips call reads the final inventory');
  } finally {
    await session.close();
  }
});
