import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

// This in-memory MCP SDK fixture models the production handler contract only.
// It does not connect to Bitwig or prove native application state.
const scope = {
  project: 'Offline Clip Play Range Project',
  projectRootId: 'synthetic-play-range-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000192',
  buildId: '9'.repeat(64),
};
const context = 'synthetic-bound-clip-context';
const rangeFields = {
  playStart: 'clip.getPlayStart',
  playStop: 'clip.getPlayStop',
  loopStart: 'clip.getLoopStart',
  loopLength: 'clip.getLoopLength',
  loopEnabled: 'clip.isLoopEnabled',
};
const before = {
  playStart: 0,
  playStop: 8,
  loopStart: 0,
  loopLength: 4,
  loopEnabled: true,
};
const after = { ...before, loopLength: 8 };

function createService() {
  const calls = [];
  const reads = [];
  const range = { ...before };
  let loopLengthRevision = 1;
  let setterCount = 0;
  const identity = {
    'project.getRootTrackGroup.channelId': scope.projectRootId,
    'application.projectName': scope.project,
    'project.getRootTrackGroup.exists': true,
    'clip.exists': true,
    'clip.track.channelId': 'synthetic-track-01',
    'clip.clipLauncherSlot.exists': true,
    'clip.clipLauncherSlot.sceneIndex': 3,
    'clip.clipLauncherSlot.name': 'Synthetic Bass',
    'clip.clipLauncherSlot.hasContent': true,
    'clip.isPinned': true,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false,
  };
  const fieldByPath = new Map(Object.entries(rangeFields).map(([field, path]) => [path, field]));

  const service = {
    syntheticOnly: true,
    bridge: {
      // `connected` is fixture metadata needed by the production guard; this
      // offline SDK service has no Bitwig bridge or native application behind it.
      connected: true,
      compatible: true,
      syntheticOnly: true,
      state: {
        extensionInstanceId: scope.extensionInstanceId,
        buildId: scope.buildId,
        clipPlaybackGuardVersion: 1,
      },
    },
    calls,
    reads,
    get range() { return { ...range }; },
    get setterCount() { return setterCount; },

    async read(path) {
      reads.push(path);
      if (Object.hasOwn(identity, path)) {
        return {
          success: true,
          verified: true,
          executed: false,
          value: identity[path],
          observedRevision: 1,
          context: `synthetic-read:${path}`,
          nativeBitwigVerified: false,
        };
      }
      const field = fieldByPath.get(path);
      assert.ok(field, `unexpected synthetic public read path: ${path}`);
      return {
        success: true,
        verified: true,
        executed: false,
        value: range[field],
        observedRevision: field === 'loopLength' ? loopLengthRevision : 1,
        context,
        nativeBitwigVerified: false,
      };
    },

    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'clipPlayRangeBinding') {
        assert.equal(command.cursor, 'track');
        assert.equal(command.context, context);
        assert.equal(command.expectedExtensionInstanceId, scope.extensionInstanceId);
        return {
          success: true,
          verified: true,
          executed: false,
          context,
          bindingRoot: 'clip',
          bindingGuardVersion: 1,
          nativeBitwigVerified: false,
        };
      }

      assert.equal(command.op, 'set', 'only the guarded range setter is expected');
      setterCount += 1;
      assert.equal(setterCount, 1, 'the synthetic setter must never be retried');
      assert.equal(command.path, 'clip.getLoopLength');
      assert.equal(command.mode, 'normalized');
      assert.equal(command.value, after.loopLength);
      assert.equal(command.expectedCurrent, before.loopLength);
      assert.equal(command.context, context);
      assert.equal(command.tolerance, 1e-6);
      assert.equal(command.expectedExtensionInstanceId, scope.extensionInstanceId);
      assert.deepEqual(command.clipPlaybackGuard, { cursor: 'track', context });

      const preconditions = new Map(command.preconditions.map(item => [item.path, item.value]));
      assert.equal(preconditions.get('project.getRootTrackGroup.channelId'), scope.projectRootId);
      assert.equal(preconditions.get('application.projectName'), scope.project);
      assert.equal(preconditions.get('clip.exists'), true);
      assert.equal(preconditions.get('clip.track.channelId'), 'synthetic-track-01');
      assert.equal(preconditions.get('clip.clipLauncherSlot.exists'), true);
      assert.equal(preconditions.get('clip.clipLauncherSlot.sceneIndex'), 3);
      assert.equal(preconditions.get('clip.clipLauncherSlot.name'), 'Synthetic Bass');
      assert.equal(preconditions.get('clip.clipLauncherSlot.hasContent'), true);
      assert.equal(preconditions.get('clip.isPinned'), true);
      for (const [field, path] of Object.entries(rangeFields)) {
        assert.equal(preconditions.get(path), before[field], `full compare-and-set prevalue for ${field}`);
      }
      for (const path of [
        'transport.isPlaying',
        'transport.isArrangerRecordEnabled',
        'transport.isArrangerAutomationWriteEnabled',
        'transport.isClipLauncherAutomationWriteEnabled',
      ]) {
        assert.equal(preconditions.get(path), false, `stopped-transport guard for ${path}`);
      }

      range.loopLength = command.value;
      loopLengthRevision += 1;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_MUTATION',
        getterPasses: 2,
        clipPlaybackGuardVerified: true,
        actual: range.loopLength,
        nativeBitwigVerified: false,
        offlineEvidence: 'OFFLINE_SYNTHETIC_ONLY',
      };
    },
  };
  return service;
}

test('registered bitwig_clip_play_range updates one synthetic field and a separate registered read call verifies the bound clip state', async () => {
  const tool = definitions.find(item => item.name === 'bitwig_clip_play_range');
  assert.ok(tool, 'the Full192 registry contains bitwig_clip_play_range');
  const service = createService();
  const session = await connectOfflineMcpClient(service);
  const requests = [];

  try {
    const updateArguments = z.object(tool.schema).strict().parse({
      expectedScope: scope,
      request: {
        cursor: 'track',
        context,
        action: 'update',
        expectedCurrent: before,
        changes: { loopLength: after.loopLength },
        confirm: true,
        dryRun: false,
      },
    });
    requests.push({ tool: tool.name, action: updateArguments.request.action });
    const update = await session.client.callTool({
      name: tool.name,
      arguments: updateArguments,
    });

    assert.equal(update.isError, false, JSON.stringify(update.structuredContent));
    assert.equal(update.structuredContent.success, true);
    assert.equal(update.structuredContent.verified, true);
    assert.equal(update.structuredContent.executed, true);
    assert.equal(update.structuredContent.executionUnknown, false);
    assert.equal(update.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(update.structuredContent.noAutomaticRetry, true);
    assert.deepEqual(update.structuredContent.previous, before);
    assert.deepEqual(update.structuredContent.values, after);
    assert.deepEqual(update.structuredContent.fieldsVerified, ['loopLength']);
    assert.equal(update.structuredContent.receipts.length, 1);
    assert.equal(update.structuredContent.receipts[0].field, 'loopLength');
    assert.equal(update.structuredContent.receipts[0].result.getterPasses, 2);
    assert.equal(update.structuredContent.receipts[0].result.nativeBitwigVerified, false);

    const readArguments = z.object(tool.schema).strict().parse({
      expectedScope: scope,
      request: { cursor: 'track', context, action: 'read' },
    });
    requests.push({ tool: tool.name, action: readArguments.request.action });
    const readback = await session.client.callTool({
      name: tool.name,
      arguments: readArguments,
    });

    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
    assert.equal(readback.structuredContent.success, true);
    assert.equal(readback.structuredContent.verified, true);
    assert.equal(readback.structuredContent.executed, false);
    assert.equal(readback.structuredContent.executionUnknown, false);
    assert.equal(readback.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(readback.structuredContent.samples, 2);
    assert.deepEqual(readback.structuredContent.values, after);
    assert.equal(readback.structuredContent.valueRevisions['clip.getPlayStart'], 1);
    assert.equal(readback.structuredContent.valueRevisions['clip.getPlayStop'], 1);
    assert.equal(readback.structuredContent.valueRevisions['clip.getLoopStart'], 1);
    assert.equal(readback.structuredContent.valueRevisions['clip.getLoopLength'], 2);
    assert.equal(readback.structuredContent.valueRevisions['clip.isLoopEnabled'], 1);
    assert.equal(readback.structuredContent.identity['clip.track.channelId'], 'synthetic-track-01');
    assert.equal(readback.structuredContent.identity['clip.clipLauncherSlot.sceneIndex'], 3);
    assert.equal(readback.structuredContent.identity['clip.clipLauncherSlot.name'], 'Synthetic Bass');
    assert.equal(readback.structuredContent.scope.projectRootId, scope.projectRootId);
    assert.equal(readback.structuredContent.scope.project, scope.project);

    assert.deepEqual(requests, [
      { tool: 'bitwig_clip_play_range', action: 'update' },
      { tool: 'bitwig_clip_play_range', action: 'read' },
    ]);
    assert.equal(service.setterCount, 1);
    assert.deepEqual(service.range, after);
    assert.equal(service.syntheticOnly, true);
    assert.equal(service.bridge.syntheticOnly, true);
    assert.equal(service.calls.filter(command => command.op === 'set').length, 1);
    assert.ok(service.calls.every(command => command.op === 'set' || command.op === 'clipPlayRangeBinding'));
  } finally {
    await session.close();
  }
});
