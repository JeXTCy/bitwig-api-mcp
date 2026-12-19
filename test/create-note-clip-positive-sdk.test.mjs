import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';
import { syntheticLauncherReceipt } from './fixtures/launcher-inventory-protocol.mjs';

const project = 'Offline Note Clip Create Project';
const projectRootId = 'offline-note-clip-root';
const trackId = 'offline-track-01';
const trackPath = 'cursorTrack';
const bankPath = `${trackPath}.clipLauncherSlotBank`;
const clipName = 'Synthetic Created Note Clip';
const clipColor = [0.32, 0.48, 0.64, 1];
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

function createNoteClipFixture() {
  const rows = [
    slot(0, { name: 'Preserved Lead', color: [0.1, 0.2, 0.3, 1], hasContent: true }),
    slot(1),
    slot(2, { name: 'Preserved Bass', color: [0.6, 0.3, 0.2, 1], hasContent: true }),
    slot(3),
  ];
  const beforeSurvivors = structuredClone([rows[0], rows[2]]);
  const positions = new Map();
  const commands = [];
  let loopLengthBeats = null;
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
      if (path === 'cursorTrack.channelId') return { value: trackId, context: 'synthetic-track-context' };
      if (path === 'launcherSelection.track.channelId') return { value: trackId, context: 'synthetic-selection-context' };
      if (path === 'launcherSelection.slot.sceneIndex') return { value: 1, context: 'synthetic-selection-context' };
      if (path === 'launcherSelection.getLoopLength') {
        assert.equal(loopLengthBeats, 8);
        return { value: loopLengthBeats, context: 'synthetic-selection-context' };
      }
      const clipMatch = /^cursorTrack\.clips\.(\d+)\.(.+)$/.exec(path);
      if (clipMatch) {
        const sceneIndex = Number(clipMatch[1]);
        const field = clipMatch[2];
        const current = rows[sceneIndex];
        assert.ok(current, `unknown synthetic clip slot ${sceneIndex}`);
        if (field === 'sceneIndex') return { value: current.sceneIndex, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'hasContent') return { value: current.hasContent, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'name') return { value: current.name, context: `synthetic-slot-${sceneIndex}` };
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
        return { success: true, verified: true, executed: false, data: { context: 'synthetic-selection-context' } };
      }
      if (command.op === 'bindNoteCursor') {
        assert.equal(command.cursor, 'selection');
        assert.equal(command.trackId, trackId);
        assert.equal(command.sceneIndex, 1);
        return { success: true, verified: true, executed: false, context: 'synthetic-selection-context' };
      }
      throw new Error(`unexpected synthetic operation ${command.op}`);
    },
    async invoke(path, method, args, verifyPath, expected, options) {
      commands.push({ op: 'invoke', path, method, args, verifyPath, expected, ...structuredClone(options) });
      assert.equal(path, `${trackPath}.clips.1`);
      assert.equal(method, 'createEmptyClip');
      assert.deepEqual(args, [8]);
      assert.equal(verifyPath, `${path}.hasContent`);
      assert.equal(expected, true);
      assert.equal(options.dryRun, false);
      assert.ok(options.preconditions.some(condition => condition.path === `${path}.hasContent` && condition.value === false));
      assert.equal(rows[1].hasContent, false, 'target slot is empty immediately before the synthetic mutation');
      rows[1] = slot(1, { name: clipName, color: clipColor, hasContent: true });
      loopLengthBeats = 8;
      return {
        success: true,
        verified: true,
        executed: true,
        state: 'TARGET_STATE_VERIFIED',
        syntheticFixture: 'offline_note_clip_create_only',
      };
    },
  };
  return { service, beforeSurvivors };
}

test('registered note-clip creation on an empty slot is followed by complete SDK clip inventory readback', async () => {
  const tool = definitions.find(item => item.name === 'bitwig_create_note_clip');
  const readTool = definitions.find(item => item.name === 'bitwig_list_clips');
  assert.ok(tool, 'registered note-clip creation route exists');
  assert.ok(readTool, 'registered clip inventory reader exists');
  const input = z.object(tool.schema).strict().parse({
    track: { id: trackId },
    sceneIndex: 1,
    lengthBeats: 8,
    confirm: true,
    dryRun: false,
  });
  const { service, beforeSurvivors } = createNoteClipFixture();
  const session = await connectOfflineMcpClient(service);
  try {
    const created = await session.client.callTool({ name: tool.name, arguments: input });
    assert.equal(created.isError, false, JSON.stringify(created.structuredContent));
    const createResult = created.structuredContent;
    assert.equal(createResult.success, true);
    assert.equal(createResult.verified, true);
    assert.equal(createResult.executed, true);
    assert.equal(createResult.lengthBeats, 8);
    assert.equal(createResult.sceneIndex, 1);
    assert.equal(createResult.cursor, 'selection');
    assert.equal(createResult.bindingRoot, 'launcherSelection');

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
    assert.equal(inventory.totalItems, 4);
    assert.equal(inventory.items.length, 4);
    assert.equal(inventory.items[1].sceneIndex, 1);
    assert.equal(inventory.items[1].name, clipName);
    assert.deepEqual(inventory.items[1].color, clipColor);
    assert.equal(inventory.items[1].hasContent, true);
    for (const previous of beforeSurvivors) {
      const actual = inventory.items[previous.sceneIndex];
      assert.deepEqual(
        {
          sceneIndex: actual.sceneIndex,
          name: actual.name,
          color: actual.color,
          hasContent: actual.hasContent,
          isSelected: actual.isSelected,
          isPlaying: actual.isPlaying,
          isRecording: actual.isRecording,
          isPlaybackQueued: actual.isPlaybackQueued,
          isRecordingQueued: actual.isRecordingQueued,
          isStopQueued: actual.isStopQueued,
        },
        previous,
        `existing clip at scene ${previous.sceneIndex} is preserved`,
      );
    }
    assert.equal(inventory.items[3].hasContent, false, 'unaffected empty slot remains empty');

    const createInvocations = service.commands.filter(command => command.op === 'invoke' && command.method === 'createEmptyClip');
    assert.equal(createInvocations.length, 1);
    assert.ok(service.commands.slice(inventoryStart).some(command =>
      command.op === 'launcherItems' && command.trackId === trackId), 'separate list_clips readback pages the current synthetic inventory');
  } finally {
    await session.close();
  }
});
