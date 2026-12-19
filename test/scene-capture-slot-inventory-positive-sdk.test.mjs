import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';
import { syntheticLauncherReceipt, syntheticTrackReceipt } from './fixtures/launcher-inventory-protocol.mjs';

// This in-memory SDK fixture verifies only launcher-slot metadata. It does not
// model or verify copied MIDI/audio content, persistence, or native Bitwig state.
const project = 'Offline Scene Capture Slot Inventory';
const projectRootId = 'offline-capture-root';
const extensionInstanceId = '00000000-0000-4000-8000-000000000292';
const buildId = 'd'.repeat(64);
const destinationSceneIndex = 2;
const trackRows = [
  { id: 'offline-capture-track-a', handle: 'tracks.0', name: 'Synthetic Track A', position: 0, trackType: 'instrument', isGroup: false },
  { id: 'offline-capture-track-b', handle: 'tracks.1', name: 'Synthetic Track B', position: 1, trackType: 'instrument', isGroup: false },
];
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

function captureFixture() {
  const rowsByTrack = new Map([
    [trackRows[0].id, [
      slot(0, { name: 'Source A', color: [0.1, 0.2, 0.3, 1], hasContent: true, isPlaying: true }),
      slot(1, { name: 'Survivor A', color: [0.2, 0.3, 0.4, 1], hasContent: true }),
      slot(2),
    ]],
    [trackRows[1].id, [
      slot(0, { name: 'Source B', color: [0.3, 0.2, 0.1, 1], hasContent: true, isPlaying: true }),
      slot(1),
      slot(2),
    ]],
  ]);
  const beforeRows = new Map([...rowsByTrack].map(([id, rows]) => [id, structuredClone(rows)]));
  const positions = new Map();
  const commands = [];
  const scope = { project, projectRootId, extensionInstanceId, buildId };
  const bridge = { connected: true, compatible: true, state: { extensionInstanceId, buildId } };
  const service = {
    synthetic: true,
    bridge,
    commands,
    async track(target) {
      const match = trackRows.find(row => row.id === target.id);
      assert.ok(match, `unexpected synthetic track target ${JSON.stringify(target)}`);
      return { id: match.id, handle: match.handle, name: match.name, isMaster: false };
    },
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': project,
      };
      if (Object.hasOwn(values, path)) return { value: values[path], observedRevision: 1 };
      const match = /^(tracks\.\d+)\.clipLauncherSlotBank\.scrollPosition$/.exec(path);
      if (match) return { value: positions.get(path) ?? 0, observedRevision: 1 };
      throw new Error(`unexpected synthetic read ${path}`);
    },
    async page(path, value) {
      assert.match(path, /^tracks\.\d+\.clipLauncherSlotBank\.scrollPosition$/);
      positions.set(path, value);
      return { success: true, verified: true, executed: false, value };
    },
    async call(request) {
      commands.push(structuredClone(request));
      if (request.op === 'sceneCapture') {
        assert.equal(request.expectedDestinationSceneIndex, destinationSceneIndex);
        for (const row of trackRows) {
          const rows = rowsByTrack.get(row.id);
          assert.equal(rows[0].hasContent, true, 'the synthetic source slot is occupied');
          assert.equal(rows[0].isPlaying, true, 'the synthetic source slot is playing');
          rows[destinationSceneIndex] = slot(destinationSceneIndex, {
            name: `Captured metadata ${row.name}`,
            color: [0.25, 0.5, 0.75, 1],
            hasContent: true,
          });
        }
        return {
          success: false,
          verified: false,
          executed: true,
          executionUnknown: false,
          state: 'CAPTURE_CONTENT_UNVERIFIED',
          sceneMatrixVerified: true,
          clipContentVerified: false,
          persistentClipIdentityVerified: false,
          audioVerified: false,
          nativeBitwigVerified: false,
          noAutomaticRetry: true,
          rollbackPerformed: false,
          error: {
            code: 'CAPTURE_CONTENT_UNVERIFIED',
            message: 'Synthetic fixture: slot occupancy and metadata only; copied content and persistence are unverified.',
          },
        };
      }
      if (request.op === 'tracks') {
        return syntheticTrackReceipt(scope, trackRows, { count: trackRows.length, offset: 0, size: 16 });
      }
      if (request.op === 'launcherWindow' || request.op === 'launcherItems') {
        assert.equal(request.kind, 'clips');
        const track = trackRows.find(row => row.id === request.trackId && row.handle === request.trackPath);
        assert.ok(track, `unexpected launcher inventory owner ${request.trackPath}/${request.trackId}`);
        const rows = rowsByTrack.get(track.id);
        const offset = request.op === 'launcherItems'
          ? request.offset
          : positions.get(`${track.handle}.clipLauncherSlotBank.scrollPosition`) ?? 0;
        return syntheticLauncherReceipt(scope, {
          kind: 'clips',
          trackPath: track.handle,
          trackId: track.id,
          count: rows.length,
          offset,
          items: request.op === 'launcherItems'
            ? structuredClone(rows.slice(request.offset, request.offset + request.limit))
            : [],
          itemsIncluded: request.op === 'launcherItems',
          trackCount: trackRows.length,
          trackOffset: 0,
          valueFreshness: 'stableGetters',
        });
      }
      throw new Error(`unexpected synthetic operation ${request.op}`);
    },
  };
  return { service, beforeRows };
}

test('registered bitwig_capture_launcher_scene dispatches once and separate bitwig_list_clips calls confirm slot metadata only', async () => {
  const captureTool = definitions.find(item => item.name === 'bitwig_capture_launcher_scene');
  const listTool = definitions.find(item => item.name === 'bitwig_list_clips');
  assert.ok(captureTool, 'the Full192 registry contains bitwig_capture_launcher_scene');
  assert.ok(listTool, 'the Full192 registry contains bitwig_list_clips');
  const captureArgs = z.object(captureTool.schema).strict().parse({
    confirm: true,
    acknowledgeBitwigChoosesDestination: true,
    acknowledgeCaptureNoRollback: true,
    acknowledgeContentUnverified: true,
    context: 'c'.repeat(64),
    expectedDestinationSceneIndex: destinationSceneIndex,
    dryRun: false,
  });
  const listArgsByTrack = new Map(trackRows.map(track => [track.id,
    z.object(listTool.schema).strict().parse({ track: { id: track.id }, offset: 0, limit: 16 }),
  ]));
  const { service, beforeRows } = captureFixture();
  const session = await connectOfflineMcpClient(service);

  try {
    const captureResponse = await session.client.callTool({ name: captureTool.name, arguments: captureArgs });
    assert.equal(captureResponse.isError, true, 'capture with unverified clip content remains fail-closed');
    const receipt = captureResponse.structuredContent;
    assert.equal(receipt.success, false);
    assert.equal(receipt.verified, false);
    assert.equal(receipt.executed, true);
    assert.equal(receipt.executionUnknown, false);
    assert.equal(receipt.state, 'CAPTURE_CONTENT_UNVERIFIED');
    assert.equal(receipt.sceneMatrixVerified, true, 'the modeled evidence covers slot metadata only');
    assert.equal(receipt.clipContentVerified, false);
    assert.equal(receipt.persistentClipIdentityVerified, false);
    assert.equal(receipt.audioVerified, false);
    assert.equal(receipt.nativeBitwigVerified, false);
    assert.equal(receipt.noAutomaticRetry, true);
    assert.equal(receipt.rollbackPerformed, false);

    const inventories = new Map();
    for (const track of trackRows) {
      const response = await session.client.callTool({
        name: listTool.name,
        arguments: listArgsByTrack.get(track.id),
      });
      assert.equal(response.isError, false, JSON.stringify(response.structuredContent));
      const inventory = response.structuredContent;
      assert.equal(inventory.success, true);
      assert.equal(inventory.verified, true);
      assert.equal(inventory.complete, true);
      assert.equal(inventory.totalItems, 3);
      assert.equal(inventory.trackId, track.id);
      assert.equal(inventory.trackPath, track.handle);
      inventories.set(track.id, inventory);

      const rows = inventory.items;
      assert.deepEqual(publicSlot(rows[0]), publicSlot(beforeRows.get(track.id)[0]),
        'the source slot remains occupied with the same observed slot metadata');
      assert.deepEqual(publicSlot(rows[1]), publicSlot(beforeRows.get(track.id)[1]),
        'the non-target survivor slot retains its observed slot metadata');
      assert.equal(rows[destinationSceneIndex].sceneIndex, destinationSceneIndex);
      assert.equal(rows[destinationSceneIndex].hasContent, true,
        'the separate inventory sees occupancy in the requested destination slot');
    }

    assert.equal(service.synthetic, true);
    assert.equal(service.commands.filter(command => command.op === 'sceneCapture').length, 1,
      'the synthetic capture dispatch occurs exactly once');
    assert.deepEqual(service.commands.find(command => command.op === 'sceneCapture'), {
      op: 'sceneCapture',
      ...captureArgs,
    });
    const clipItemReads = service.commands.filter(command => command.op === 'launcherItems' && command.kind === 'clips');
    assert.equal(clipItemReads.length, trackRows.length,
      'each separate registered bitwig_list_clips call obtains its own slot inventory');
    assert.deepEqual(clipItemReads.map(({ trackId, trackPath }) => ({ trackId, trackPath })),
      trackRows.map(({ id, handle }) => ({ trackId: id, trackPath: handle })));
    assert.equal(inventories.size, trackRows.length);
    assert.equal(receipt.clipContentVerified, false,
      'slot occupancy metadata does not upgrade the capture content receipt');
  } finally {
    await session.close();
  }
});
