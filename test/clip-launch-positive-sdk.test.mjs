import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';
import { syntheticLauncherReceipt } from './fixtures/launcher-inventory-protocol.mjs';

const project = 'Offline Clip Launch Test Project';
const projectRootId = 'offline-clip-launch-root';
const trackId = 'offline-clip-launch-track';
const trackPath = 'cursorTrack';
const bankPath = `${trackPath}.clipLauncherSlotBank`;
const targetName = 'Synthetic Pattern';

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

function clipLaunchFixture() {
  const rows = [
    slot(0, { name: targetName, color: [0.15, 0.3, 0.45, 1], hasContent: true }),
    slot(1, { name: 'Preserved Neighbor', color: [0.2, 0.4, 0.6, 1], hasContent: true }),
    slot(2),
  ];
  const originalNeighbor = structuredClone(rows[1]);
  const positions = new Map();
  const commands = [];
  const scope = {
    project,
    projectRootId,
    extensionInstanceId: '00000000-0000-4000-8000-000000000207',
    buildId: 'f'.repeat(64),
  };
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      extensionInstanceId: scope.extensionInstanceId,
      buildId: scope.buildId,
    },
  };
  const service = {
    bridge,
    commands,
    async track(target) {
      assert.equal(target.id, trackId);
      return { id: trackId, handle: trackPath, name: 'Synthetic Track', isMaster: false };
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
      if (path === `${trackPath}.channelId`) return { value: trackId, context: 'synthetic-track-context', observedRevision: 1 };
      if (path === `${trackPath}.exists`) return { value: true, observedRevision: 1 };
      const match = /^cursorTrack\.clips\.(\d+)\.(.+)$/.exec(path);
      if (match) {
        const sceneIndex = Number(match[1]);
        const field = match[2];
        const current = rows[sceneIndex];
        assert.ok(current, `unknown synthetic slot ${sceneIndex}`);
        if (field === 'sceneIndex') return { value: current.sceneIndex, context: `synthetic-slot-${sceneIndex}`, observedRevision: 1 };
        if (field === 'exists') return { value: true, context: `synthetic-slot-${sceneIndex}`, observedRevision: 1 };
        if (field === 'hasContent') return { value: current.hasContent, context: `synthetic-slot-${sceneIndex}`, observedRevision: 1 };
        if (field === 'isPlaying') return { value: current.isPlaying, context: `synthetic-slot-${sceneIndex}`, observedRevision: 1 };
      }
      throw new Error(`unexpected synthetic read ${path}`);
    },
    async page(path, value) {
      positions.set(path, value);
      commands.push({ op: 'page', path, value });
      return { success: true, verified: true, executed: false, value };
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'launcherWindow' || command.op === 'launcherItems') {
        assert.equal(command.trackPath, trackPath);
        assert.equal(command.trackId, trackId);
        const offset = command.offset ?? positions.get(`${bankPath}.scrollPosition`) ?? 0;
        return syntheticLauncherReceipt(scope, {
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
      throw new Error(`unexpected synthetic call ${command.op}`);
    },
    async invoke(path, method, args, verifyPath, expected, options) {
      commands.push({ op: 'invoke', path, method, args, verifyPath, expected, options: structuredClone(options) });
      assert.equal(path, `${trackPath}.clips.0`);
      assert.equal(method, 'launch');
      assert.deepEqual(args, []);
      assert.equal(verifyPath, `${path}.isPlaying`);
      assert.equal(expected, true);
      assert.equal(rows[0].hasContent, true, 'the exact synthetic target contains a clip');
      assert.equal(rows[0].isPlaying, false, 'the exact synthetic target is stopped before launch');
      assert.ok(options.preconditions.some(condition => condition.path === `${trackPath}.clips.0.hasContent` && condition.value === true));
      rows[0].isPlaying = true;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        actual: true,
        state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
        nativeBitwigVerified: false,
      };
    },
  };
  return { service, originalNeighbor };
}

test('registered bitwig_launch_clip starts one synthetic target and a separate bitwig_list_clips call reads it back', async () => {
  const launchTool = definitions.find(item => item.name === 'bitwig_launch_clip');
  const listTool = definitions.find(item => item.name === 'bitwig_list_clips');
  assert.ok(launchTool, 'registered clip launch route exists');
  assert.ok(listTool, 'registered clip inventory route exists');
  const launchInput = z.object(launchTool.schema).strict().parse({
    track: { id: trackId },
    sceneIndex: 0,
    dryRun: false,
  });
  const listInput = z.object(listTool.schema).strict().parse({ track: { id: trackId }, offset: 0, limit: 16 });
  const { service, originalNeighbor } = clipLaunchFixture();
  const session = await connectOfflineMcpClient(service);
  try {
    const launched = await session.client.callTool({ name: launchTool.name, arguments: launchInput });
    assert.equal(launched.isError, false, JSON.stringify({ result: launched.structuredContent, commands: service.commands }));
    const receipt = launched.structuredContent;
    assert.equal(receipt.success, true);
    assert.equal(receipt.verified, true);
    assert.equal(receipt.executed, true);
    assert.equal(receipt.executionUnknown, false);
    assert.equal(receipt.actual, true);
    assert.equal(receipt.nativeBitwigVerified, false);

    const readback = await session.client.callTool({ name: listTool.name, arguments: listInput });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
    const inventory = readback.structuredContent;
    assert.equal(inventory.success, true);
    assert.equal(inventory.verified, true);
    assert.equal(inventory.complete, true);
    assert.equal(inventory.totalItems, 3);
    assert.equal(inventory.items[0].sceneIndex, 0);
    assert.equal(inventory.items[0].name, targetName);
    assert.equal(inventory.items[0].hasContent, true);
    assert.equal(inventory.items[0].isPlaying, true);
    assert.deepEqual(inventory.items[1], originalNeighbor, 'the independent getter preserves the neighboring clip');
    assert.equal(inventory.items[2].hasContent, false, 'the neighboring empty slot remains empty');
    const invocations = service.commands.filter(command => command.op === 'invoke');
    assert.equal(invocations.length, 1);
    assert.equal(invocations[0].path, `${trackPath}.clips.0`);
    assert.equal(invocations[0].method, 'launch');
    assert.equal(invocations[0].options.dryRun, false);
  } finally {
    await session.close();
  }
});
