import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';
import { syntheticLauncherReceipt } from './fixtures/launcher-inventory-protocol.mjs';

const project = 'Offline Clip Stop Test Project';
const projectRootId = 'offline-clip-stop-root';
const trackId = 'offline-clip-stop-track';
const trackPath = 'cursorTrack';
const bankPath = `${trackPath}.clipLauncherSlotBank`;
const expectedName = 'Synthetic Bass';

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

function clipStopFixture() {
  const rows = [
    slot(0, { name: expectedName, color: [0.1, 0.2, 0.3, 1], hasContent: true, isPlaying: true }),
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
        if (field === 'isPlaying') return { value: current.isPlaying, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'isRecording') return { value: current.isRecording, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'isPlaybackQueued') return { value: current.isPlaybackQueued, context: `synthetic-slot-${sceneIndex}` };
        if (field === 'isRecordingQueued') return { value: current.isRecordingQueued, context: `synthetic-slot-${sceneIndex}` };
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
        assert.ok(command.path === trackPath || command.path === `${trackPath}.clips.0`);
        return {
          success: true,
          verified: true,
          executed: false,
          data: { context: command.path === trackPath ? 'synthetic-track-context' : 'synthetic-slot-context-0' },
        };
      }
      throw new Error(`unexpected synthetic operation ${command.op}`);
    },
    async invoke(path, method, args, verifyPath, expected, options) {
      commands.push({ op: 'invoke', path, method, args, verifyPath, expected, options: structuredClone(options) });
      assert.equal(path, trackPath);
      assert.equal(method, 'stop');
      assert.deepEqual(args, []);
      assert.equal(verifyPath, `${trackPath}.isStopped`);
      assert.equal(expected, true);
      assert.ok(options.preconditions.some(condition => condition.path === `${trackPath}.clips.0.isPlaying` && condition.value === true));
      assert.ok(options.preconditions.some(condition => condition.path === `${trackPath}.clips.0.isRecording` && condition.value === false));
      assert.equal(rows[0].isPlaying, true, 'the exact target starts active');
      assert.equal(rows[0].isRecording, false, 'the exact target is playing rather than recording');
      rows[0].isPlaying = false;
      return {
        success: true,
        verified: true,
        executed: true,
        state: 'TARGET_STATE_VERIFIED',
        actual: true,
        syntheticFixture: 'offline_clip_stop_only',
      };
    },
  };
  return { service, originalSurvivor };
}

test('registered bitwig_control_clip stop uses the active-target guard and separate clip inventory readback', async () => {
  const tool = definitions.find(item => item.name === 'bitwig_control_clip');
  const readTool = definitions.find(item => item.name === 'bitwig_list_clips');
  assert.ok(tool, 'registered clip control route exists');
  assert.ok(readTool, 'registered clip inventory route exists');
  const input = z.object(tool.schema).strict().parse({
    track: { id: trackId },
    sceneIndex: 0,
    action: 'stop',
    expectedName,
    confirm: true,
    dryRun: false,
  });
  const { service, originalSurvivor } = clipStopFixture();
  const session = await connectOfflineMcpClient(service);
  try {
    const stopped = await session.client.callTool({ name: tool.name, arguments: input });
    assert.equal(stopped.isError, false, JSON.stringify({ result: stopped.structuredContent, commands: service.commands }));
    const receipt = stopped.structuredContent;
    assert.equal(receipt.success, true);
    assert.equal(receipt.verified, true);
    assert.equal(receipt.executed, true);
    assert.equal(receipt.slotStopped, true);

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
    assert.equal(inventory.items[0].sceneIndex, 0);
    assert.equal(inventory.items[0].name, expectedName);
    assert.equal(inventory.items[0].hasContent, true);
    assert.equal(inventory.items[0].isPlaying, false);
    assert.equal(inventory.items[0].isRecording, false);
    assert.deepEqual(inventory.items[1], originalSurvivor);
    assert.equal(inventory.items[2].hasContent, false);

    const invocations = service.commands.filter(command => command.op === 'invoke');
    assert.equal(invocations.length, 1);
    assert.equal(invocations[0].path, trackPath);
    assert.equal(invocations[0].method, 'stop');
    assert.equal(invocations[0].options.dryRun, false);
  } finally {
    await session.close();
  }
});
