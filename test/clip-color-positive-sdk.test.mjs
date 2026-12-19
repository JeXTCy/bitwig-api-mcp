import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';
import { syntheticLauncherReceipt } from './fixtures/launcher-inventory-protocol.mjs';

const project = 'Offline Clip Color Test Project';
const projectRootId = 'offline-clip-color-root';
const trackId = 'offline-clip-color-track';
const trackPath = 'cursorTrack';
const bankPath = `${trackPath}.clipLauncherSlotBank`;
const expectedName = 'Synthetic Bass';
const previousColor = [0.1, 0.2, 0.3, 1];
const requestedColor = [0.85, 0.25, 0.15, 1];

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

function clipColorFixture() {
  const rows = [
    slot(0, { name: expectedName, color: previousColor, hasContent: true }),
    slot(1, { name: 'Preserved Lead', color: [0.2, 0.4, 0.6, 1], hasContent: true }),
    slot(2),
  ];
  const originalSurvivor = structuredClone(rows[1]);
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
      const clipMatch = /^cursorTrack\.clips\.(\d+)\.(.+)$/.exec(path);
      if (clipMatch) {
        const sceneIndex = Number(clipMatch[1]);
        const field = clipMatch[2];
        const current = rows[sceneIndex];
        assert.ok(current, `unknown synthetic slot ${sceneIndex}`);
        if (field === 'sceneIndex') return { value: current.sceneIndex, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'name') return { value: current.name, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'hasContent') return { value: current.hasContent, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'color') return { value: structuredClone(current.color), context: `synthetic-slot-${sceneIndex}` };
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
        return { success: true, verified: true, executed: false, data: { context: 'synthetic-clip-context' } };
      }
      throw new Error(`unexpected synthetic operation ${command.op}`);
    },
    async set(path, value, options) {
      commands.push({ op: 'set', path, value: structuredClone(value), options: structuredClone(options) });
      assert.equal(path, `${trackPath}.clips.0.color`);
      assert.deepEqual(options.expectedCurrent, previousColor);
      assert.equal(options.dryRun, false);
      assert.ok(options.preconditions.some(condition =>
        condition.path === `${trackPath}.channelId` && condition.value === trackId));
      assert.ok(options.preconditions.some(condition =>
        condition.path === `${trackPath}.clips.0.sceneIndex` && condition.value === 0));
      assert.ok(options.preconditions.some(condition =>
        condition.path === `${trackPath}.clips.0.name` && condition.value === expectedName));
      assert.ok(options.preconditions.some(condition =>
        condition.path === `${trackPath}.clips.0.hasContent` && condition.value === true));
      assert.equal(rows[0].hasContent, true);
      assert.equal(rows[0].name, expectedName);
      rows[0].color = structuredClone(value);
      return {
        success: true,
        verified: true,
        executed: true,
        state: 'TARGET_STATE_VERIFIED',
        previous: previousColor,
        actual: structuredClone(rows[0].color),
        syntheticFixture: 'offline_clip_color_only',
      };
    },
  };
  return { service, originalSurvivor };
}

test('registered bitwig_control_clip color write uses slot/name/content guards and preserves clip metadata', async () => {
  const tool = definitions.find(item => item.name === 'bitwig_control_clip');
  const readTool = definitions.find(item => item.name === 'bitwig_list_clips');
  assert.ok(tool, 'registered clip control route exists');
  assert.ok(readTool, 'registered clip inventory route exists');
  const input = z.object(tool.schema).strict().parse({
    track: { id: trackId },
    sceneIndex: 0,
    action: 'color',
    expectedName,
    color: requestedColor,
    confirm: true,
    dryRun: false,
  });
  const { service, originalSurvivor } = clipColorFixture();
  const session = await connectOfflineMcpClient(service);
  try {
    const written = await session.client.callTool({ name: tool.name, arguments: input });
    assert.equal(written.isError, false, JSON.stringify(written.structuredContent));
    const result = written.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, true);
    assert.equal(result.state, 'TARGET_STATE_VERIFIED');
    assert.deepEqual(result.previous, previousColor);
    assert.deepEqual(result.actual, requestedColor);
    assert.equal(result.syntheticFixture, 'offline_clip_color_only');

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
    assert.equal(inventory.totalItems, 3);
    const target = inventory.items[0];
    assert.equal(target.sceneIndex, 0);
    assert.equal(target.name, expectedName);
    assert.equal(target.hasContent, true);
    assert.deepEqual(target.color, requestedColor);
    const survivor = inventory.items[1];
    assert.deepEqual({
      sceneIndex: survivor.sceneIndex,
      name: survivor.name,
      color: survivor.color,
      hasContent: survivor.hasContent,
      isSelected: survivor.isSelected,
      isPlaying: survivor.isPlaying,
      isRecording: survivor.isRecording,
      isPlaybackQueued: survivor.isPlaybackQueued,
      isRecordingQueued: survivor.isRecordingQueued,
      isStopQueued: survivor.isStopQueued,
    }, originalSurvivor);
    assert.equal(inventory.items[2].hasContent, false, 'unaffected empty slot remains empty');

    const writes = service.commands.filter(command => command.op === 'set');
    assert.equal(writes.length, 1);
    assert.equal(writes[0].path, `${trackPath}.clips.0.color`);
    assert.deepEqual(writes[0].value, requestedColor);
    assert.ok(service.commands.slice(inventoryStart).some(command =>
      command.op === 'launcherItems' && command.trackId === trackId), 'separate list_clips call reads the final inventory');
  } finally {
    await session.close();
  }
});
