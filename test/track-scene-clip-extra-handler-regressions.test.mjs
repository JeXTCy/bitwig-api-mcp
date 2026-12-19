import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';
import { syntheticLauncherReceipt } from './fixtures/launcher-inventory-protocol.mjs';

const projectScope = {
  project: 'Offline Test Project',
  projectRootId: 'offline-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000001',
  buildId: 'a'.repeat(64),
};
const context = 'b'.repeat(64);
const definition = name => {
  const found = definitions.find(item => item.name === name);
  assert.ok(found, `missing MCP definition: ${name}`);
  return found;
};
const parseInput = (name, args) => {
  const tool = definition(name);
  return { tool, input: z.object(tool.schema).strict().parse(args) };
};
async function callThroughOfflineMcp(name, input, service) {
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({ name, arguments: input });
    assert.equal(response.isError, false, `${name} MCP SDK call succeeds`);
    assert.ok(response.structuredContent, `${name} returns structured content`);
    return response.structuredContent;
  } finally {
    await session.close();
  }
}

test('track-bank read and scroll handlers send exact scoped commands; invalid offsets stop before dispatch', async () => {
  const calls = [];
  const service = { async call(command) { calls.push(command); return { success: true, verified: true, executed: false, state: 'SYNTHETIC_DRY_RUN' }; } };
  const read = parseInput('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: false });
  await read.tool.handler(service, read.input);
  assert.deepEqual(calls[0], {
    op: 'trackBankWindow', action: 'state', scope: 'tracks', includeItems: false,
    profile: 'identity', rowFreshness: 'stableGetters',
  });

  const scroll = parseInput('bitwig_scroll_track_bank_window', {
    scope: 'tracks', expectedScope: projectScope, context, expectedCurrentOffset: 0,
    expectedCount: 8, targetOffset: 3, confirm: true,
    acknowledgeBankRetarget: true, dryRun: true,
  });
  await scroll.tool.handler(service, scroll.input);
  assert.deepEqual(calls[1], {
    op: 'trackBankWindow', action: 'scroll', scope: 'tracks', expectedScope: projectScope,
    context, expectedCurrentOffset: 0, expectedCount: 8, targetOffset: 3,
    confirm: true, acknowledgeBankRetarget: true, dryRun: true,
  });

  assert.throws(
    () => scroll.tool.handler(service, { ...scroll.input, targetOffset: 8 }),
    error => error.code === 'INVALID_ARGUMENTS',
  );
  assert.equal(calls.length, 2);
});

test('track-bank state and scroll cases pass through the registered MCP SDK client', async t => {
  await t.test('bitwig_get_track_bank_window', async () => {
    const calls = [];
    const service = {
      async call(command) {
        calls.push(command);
        return { success: true, verified: true, executed: false, state: 'SYNTHETIC_DRY_RUN' };
      },
    };
    const { input } = parseInput('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: false });

    const result = await callThroughOfflineMcp('bitwig_get_track_bank_window', input, service);

    assert.equal(result.success, true);
    assert.equal(result.executed, false);
    assert.equal(result.state, 'SYNTHETIC_DRY_RUN');
    assert.deepEqual(calls, [{
      op: 'trackBankWindow', action: 'state', scope: 'tracks', includeItems: false,
      profile: 'identity', rowFreshness: 'stableGetters',
    }]);
  });

  await t.test('bitwig_scroll_track_bank_window', async () => {
    const calls = [];
    const service = {
      async call(command) {
        calls.push(command);
        return { success: true, verified: true, executed: false, state: 'DRY_RUN' };
      },
    };
    const { input } = parseInput('bitwig_scroll_track_bank_window', {
      scope: 'tracks', expectedScope: projectScope, context, expectedCurrentOffset: 0,
      expectedCount: 8, targetOffset: 3, confirm: true,
      acknowledgeBankRetarget: true, dryRun: true,
    });

    const result = await callThroughOfflineMcp('bitwig_scroll_track_bank_window', input, service);

    assert.equal(result.success, true);
    assert.equal(result.executed, false);
    assert.equal(result.state, 'DRY_RUN');
    assert.deepEqual(calls, [{
      op: 'trackBankWindow', action: 'scroll', scope: 'tracks', expectedScope: projectScope,
      context, expectedCurrentOffset: 0, expectedCount: 8, targetOffset: 3,
      confirm: true, acknowledgeBankRetarget: true, dryRun: true,
    }]);
  });
});

function remotePageService() {
  const calls = [], reads = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: { extensionInstanceId: projectScope.extensionInstanceId, buildId: projectScope.buildId },
  };
  const values = {
    'project.getRootTrackGroup.channelId': 'offline-root',
    'project.getRootTrackGroup.exists': true,
    'application.projectName': 'Offline Test Project',
    'cursorTrack.channelId': 'track-1',
    'devices.0.exists': true,
    'devices.0.name': 'Filter+',
    'devices.0.position': 0,
    'devices.0.remote.pageNames': ['Low', 'High'],
    'devices.0.remote.pageCount': 2,
    'devices.0.remote.selectedPageIndex': 0,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false,
  };
  return {
    calls, reads, bridge,
    async read(path) {
      reads.push(path);
      assert.ok(Object.hasOwn(values, path), `unexpected remote-page read ${path}`);
      return {
        success: true, verified: true, value: values[path], observedRevision: 1,
        context: path === 'devices.0.name' ? 'device-context' : `context:${path}`,
      };
    },
    async call(command) {
      calls.push(command);
      assert.equal(command.op, 'set');
      return { success: true, verified: true, executed: false, state: 'DRY_RUN' };
    },
  };
}

test('remote-page handlers read a stable owner snapshot and dry-run only the guarded selected-page setter', async () => {
  const service = remotePageService();
  const read = parseInput('bitwig_get_remote_control_pages', {
    expectedScope: projectScope,
    binding: { deviceHandle: 'devices.0', context: 'device-context', trackId: 'track-1', deviceName: 'Filter+', devicePosition: 0 },
  });
  const snapshotResult = await read.tool.handler(service, read.input);
  assert.equal(snapshotResult.success, true);
  assert.equal(snapshotResult.verified, true);
  assert.deepEqual(snapshotResult.snapshot.pageNames, ['Low', 'High']);
  assert.equal(snapshotResult.snapshot.selectedPageIndex, 0);
  assert.ok(service.reads.filter(path => path === 'devices.0.remote.pageNames').length >= 2);
  assert.deepEqual(service.calls, []);

  const select = parseInput('bitwig_select_remote_control_page', {
    snapshot: snapshotResult.snapshot, index: 1, confirm: true, dryRun: true,
  });
  const result = await select.tool.handler(service, select.input);
  assert.equal(result.success, true);
  assert.equal(result.verified, false);
  assert.equal(result.executed, false);
  assert.equal(result.state, 'DRY_RUN');
  assert.equal(service.calls.length, 1);
  assert.equal(service.calls[0].path, 'devices.0.remote.selectedPageIndex');
  assert.equal(service.calls[0].value, 1);
  assert.equal(service.calls[0].expectedCurrent, 0);
  assert.equal(service.calls[0].dryRun, true);
  assert.ok(service.calls[0].preconditions.some(item => item.path === 'devices.0.remote.pageCount' && item.value === 2));
  assert.ok(service.calls[0].preconditions.some(item => item.path === 'transport.isPlaying' && item.value === false));
});

test('remote-page read and selection pass through the registered MCP SDK client', async t => {
  let remoteSnapshot;
  await t.test('bitwig_get_remote_control_pages', async () => {
    const service = remotePageService();
    const { input } = parseInput('bitwig_get_remote_control_pages', {
      expectedScope: projectScope,
      binding: { deviceHandle: 'devices.0', context: 'device-context', trackId: 'track-1', deviceName: 'Filter+', devicePosition: 0 },
    });

    const result = await callThroughOfflineMcp('bitwig_get_remote_control_pages', input, service);

    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.deepEqual(result.snapshot.pageNames, ['Low', 'High']);
    assert.equal(result.snapshot.selectedPageIndex, 0);
    assert.ok(service.reads.filter(path => path === 'devices.0.remote.pageNames').length >= 2);
    assert.deepEqual(service.calls, []);
    remoteSnapshot = result.snapshot;
  });

  await t.test('bitwig_select_remote_control_page', async () => {
    assert.ok(remoteSnapshot, 'the read case supplied a snapshot from the MCP SDK route');
    const service = remotePageService();
    const { input } = parseInput('bitwig_select_remote_control_page', {
      snapshot: remoteSnapshot, index: 1, confirm: true, dryRun: true,
    });

    const result = await callThroughOfflineMcp('bitwig_select_remote_control_page', input, service);

    assert.equal(result.success, true);
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(service.calls.length, 1);
    assert.equal(service.calls[0].path, 'devices.0.remote.selectedPageIndex');
    assert.equal(service.calls[0].value, 1);
    assert.equal(service.calls[0].expectedCurrent, 0);
    assert.equal(service.calls[0].dryRun, true);
    assert.ok(service.calls[0].preconditions.some(item => item.path === 'devices.0.remote.pageCount' && item.value === 2));
    assert.ok(service.calls[0].preconditions.some(item => item.path === 'transport.isPlaying' && item.value === false));
  });
});

function sceneMutationService() {
  const commands = [], scenes = Array.from({ length: 18 }, (_, sceneIndex) => ({
    sceneIndex, name: `Scene ${sceneIndex}`, color: [0.1, 0.2, 0.3, 1], clipCount: 0,
  }));
  let position = 7;
  return {
    commands,
    bridge: {
      connected: true, compatible: true,
      state: { extensionInstanceId: projectScope.extensionInstanceId, buildId: projectScope.buildId },
    },
    async read(path) {
      if (path === 'project.getRootTrackGroup.channelId') return { value: projectScope.projectRootId, observedRevision: 1, context: 'project-context' };
      if (path === 'project.getRootTrackGroup.exists') return { value: true, observedRevision: 1, context: 'project-context' };
      if (path === 'application.projectName') return { value: projectScope.project, observedRevision: 1, context: 'project-context' };
      if (path === 'scenes.itemCount') return { value: scenes.length, observedRevision: 1, context: 'scene-bank-context' };
      if (path === 'scenes.scrollPosition') return { value: position, observedRevision: 1, context: 'scene-bank-context' };
      if (path === 'transport.isPlaying') return { value: false, observedRevision: 1, context: 'transport-context' };
      const row = path.match(/^scenes\.(\d+)\.(exists|sceneIndex|name|color|clipCount)$/);
      if (row) {
        const [_, slotText, field] = row, slot = Number(slotText), scene = scenes[position + slot];
        return { value: field === 'exists' ? Boolean(scene) : scene?.[field], observedRevision: 1, context: `scene:${position + slot}` };
      }
      throw new Error(`unexpected scene-handler read ${path}`);
    },
    async page(path, value) { assert.equal(path, 'scenes.scrollPosition'); position = value; commands.push({ op: 'page', path, value }); },
    async call(command) {
      commands.push(command);
      if (command.op === 'projectIdentity') return { success: true, data: { project: projectScope.project, projectRootId: projectScope.projectRootId } };
      if (command.op === 'launcherWindow' || command.op === 'launcherItems') {
        const offset = command.offset ?? position;
        return syntheticLauncherReceipt(projectScope, {
          kind: 'scenes', size: 16, count: scenes.length, offset,
          items: command.op === 'launcherItems' ? structuredClone(scenes.slice(offset, offset + command.limit)) : [],
          itemsIncluded: command.op === 'launcherItems', valueFreshness: 'stableGetters',
        });
      }
      if (command.op === 'sceneMutation') return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
      throw new Error(`unexpected scene-handler operation ${command.op}`);
    },
  };
}

test('create/control scene handlers validate complete inventory and dispatch scoped dry-runs only', async () => {
  const create = parseInput('bitwig_create_scene', { expectedCount: 18, confirm: true, dryRun: true });
  const createService = sceneMutationService(), created = await create.tool.handler(createService, create.input);
  assert.equal(created.success, true);
  assert.equal(created.verified, false);
  assert.equal(created.executed, false);
  assert.equal(createService.commands.filter(command => command.op === 'sceneMutation').length, 1);
  assert.equal(createService.commands.find(command => command.op === 'sceneMutation').action, 'create');
  assert.equal(createService.commands.find(command => command.op === 'sceneMutation').expectedCount, 18);

  const control = parseInput('bitwig_control_scene', {
    sceneIndex: 3, expectedCount: 18, expectedName: 'Scene 3', action: 'rename',
    newName: 'Renamed Scene', confirm: true, dryRun: true,
  });
  const controlService = sceneMutationService(), renamed = await control.tool.handler(controlService, control.input);
  assert.equal(renamed.success, true);
  assert.equal(renamed.verified, false);
  assert.equal(renamed.executed, false);
  const request = controlService.commands.find(command => command.op === 'sceneMutation');
  assert.equal(request.action, 'rename');
  assert.equal(request.path, 'scenes.3');
  assert.equal(request.newName, 'Renamed Scene');
  assert.ok(request.preconditions.some(item => item.path === 'scenes.3.name' && item.value === 'Scene 3'));
  assert.equal(controlService.commands.filter(command => command.op === 'sceneMutation').length, 1);
});

test('scene creation and control dry runs pass through the registered MCP SDK client', async t => {
  await t.test('bitwig_create_scene', async () => {
    const { input } = parseInput('bitwig_create_scene', { expectedCount: 18, confirm: true, dryRun: true });
    const service = sceneMutationService();

    const result = await callThroughOfflineMcp('bitwig_create_scene', input, service);

    assert.equal(result.success, true);
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.equal(service.commands.filter(command => command.op === 'sceneMutation').length, 1);
    assert.equal(service.commands.find(command => command.op === 'sceneMutation').action, 'create');
    assert.equal(service.commands.find(command => command.op === 'sceneMutation').expectedCount, 18);
  });

  await t.test('bitwig_control_scene', async () => {
    const { input } = parseInput('bitwig_control_scene', {
      sceneIndex: 3, expectedCount: 18, expectedName: 'Scene 3', action: 'rename',
      newName: 'Renamed Scene', confirm: true, dryRun: true,
    });
    const service = sceneMutationService();

    const result = await callThroughOfflineMcp('bitwig_control_scene', input, service);

    assert.equal(result.success, true);
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    const request = service.commands.find(command => command.op === 'sceneMutation');
    assert.equal(request.action, 'rename');
    assert.equal(request.path, 'scenes.3');
    assert.equal(request.newName, 'Renamed Scene');
    assert.ok(request.preconditions.some(item => item.path === 'scenes.3.name' && item.value === 'Scene 3'));
    assert.equal(service.commands.filter(command => command.op === 'sceneMutation').length, 1);
  });
});

test('control-scene handler rejects a stale scene name before its native command', async () => {
  const { tool, input } = parseInput('bitwig_control_scene', {
    sceneIndex: 3, expectedCount: 18, expectedName: 'Stale Name', action: 'rename',
    newName: 'Renamed Scene', confirm: true, dryRun: true,
  });
  const service = sceneMutationService();
  await assert.rejects(tool.handler(service, input), error => error.code === 'STALE_TARGET');
  assert.equal(service.commands.some(command => command.op === 'sceneMutation'), false);
});

test('mixer handler returns both complete synthetic windows without overstating project completeness', async () => {
  const commands = [];
  let inventoryCalls = 0;
  const tracks = [{ id: 'track-1', name: 'Synthetic Bass', type: 'Audio' }];
  const projectIdentity = { project: projectScope.project, projectRootId: projectScope.projectRootId };
  const page = prefix => {
    const target = prefix === 'tracks.' ? 'tracks.0.name' : 'master.name';
    const value = prefix === 'tracks.' ? 'Synthetic Bass' : 'Master';
    const context = `sample:${target}`;
    const sample = { target, context, value };
    return {
      success: true,
      verified: true,
      executed: false,
      executionUnknown: false,
      projectIdentity,
      data: { [target]: sample },
      entries: [{ target, verified: true, sample }],
      coverage: {
        prefix,
        offset: 0,
        limit: 256,
        totalRegisteredValues: 1,
        returnedEntries: 1,
        nextOffset: null,
        valuesRead: 1,
        unavailableTargets: 0,
        failedValues: 0,
      },
    };
  };
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: { extensionInstanceId: projectScope.extensionInstanceId, buildId: projectScope.buildId },
    },
    async listTracks() {
      inventoryCalls++;
      return { success: true, verified: true, executed: false, tracks };
    },
    async call(command) {
      commands.push(command);
      if (command.op === 'projectIdentity') return { success: true, data: projectIdentity };
      if (command.op === 'sessionSnapshot') return page(command.path);
      throw new Error(`unexpected mixer operation ${command.op}`);
    },
  };

  const result = await definition('bitwig_get_mixer_state').handler(service, {});

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
  assert.equal(result.state, 'REGISTERED_STATE_WINDOWS_READ');
  assert.deepEqual(result.tracks, tracks);
  assert.equal(result.window['tracks.0.name'].value, 'Synthetic Bass');
  assert.equal(result.master['master.name'].value, 'Master');
  assert.equal(result.coverage.pagesRead, 2);
  assert.equal(result.coverage.allRequestedPagesRead, true);
  assert.equal(result.coverage.completeProjectState, false);
  assert.equal(result.atomic, false);
  assert.equal(inventoryCalls, 1);
  assert.deepEqual(commands.map(command => command.op), [
    'projectIdentity', 'sessionSnapshot', 'sessionSnapshot', 'projectIdentity',
  ]);
  assert.deepEqual(commands.filter(command => command.op === 'sessionSnapshot').map(command => command.path), [
    'tracks.', 'master.',
  ]);
});

test('mixer handler stops after one uncertain native snapshot page without retrying or continuing sections', async () => {
  const commands = [];
  let inventoryCalls = 0;
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: { extensionInstanceId: projectScope.extensionInstanceId, buildId: projectScope.buildId },
    },
    async listTracks() { inventoryCalls++; return { tracks: [] }; },
    async call(command) {
      commands.push(command);
      if (command.op === 'projectIdentity') return { success: true, data: { project: projectScope.project, projectRootId: projectScope.projectRootId } };
      if (command.op === 'sessionSnapshot') return { success: false, verified: false, executed: null, executionUnknown: true, state: 'EXECUTION_UNKNOWN' };
      throw new Error(`unexpected mixer operation ${command.op}`);
    },
  };
  const result = await definition('bitwig_get_mixer_state').handler(service, {});
  assert.equal(result.success, false);
  assert.equal(result.executionUnknown, true);
  assert.equal(result.noAutomaticRetry, true);
  assert.equal(inventoryCalls, 1);
  assert.deepEqual(commands.map(command => command.op), ['projectIdentity', 'sessionSnapshot']);
  assert.equal(result.coverage.pagesRead, 1);
});

test('track-property handler resolves the explicit track and forwards a dry-run setter receipt', async () => {
  const writes = [];
  const service = {
    async track(target) { assert.deepEqual(target, { id: 'track-1', nameMatch: 'exact' }); return { id: 'track-1', handle: 'tracks.0' }; },
    async set(path, value, options) { writes.push({ path, value, options }); return { success: true, verified: false, executed: false, state: 'DRY_RUN' }; },
  };
  const { tool, input } = parseInput('bitwig_set_track_property', {
    track: { id: 'track-1' }, property: 'mute', value: true, confirm: true, dryRun: true,
  });
  const result = await tool.handler(service, input);
  assert.equal(result.state, 'DRY_RUN');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].path, 'tracks.0.mute');
  assert.equal(writes[0].value, true);
  assert.equal(writes[0].options.confirm, true);
  assert.equal(writes[0].options.dryRun, true);
});

test('bitwig_set_track_property passes its explicit track dry run through the registered MCP SDK client', async () => {
  const writes = [];
  const service = {
    async track(target) { assert.deepEqual(target, { id: 'track-1', nameMatch: 'exact' }); return { id: 'track-1', handle: 'tracks.0' }; },
    async set(path, value, options) { writes.push({ path, value, options }); return { success: true, verified: false, executed: false, state: 'DRY_RUN' }; },
  };
  const { input } = parseInput('bitwig_set_track_property', {
    track: { id: 'track-1' }, property: 'mute', value: true, confirm: true, dryRun: true,
  });

  const result = await callThroughOfflineMcp('bitwig_set_track_property', input, service);

  assert.equal(result.state, 'DRY_RUN');
  assert.equal(result.executed, false);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].path, 'tracks.0.mute');
  assert.equal(writes[0].value, true);
  assert.equal(writes[0].options.confirm, true);
  assert.equal(writes[0].options.dryRun, true);
});

function clipRangeService() {
  const calls = [], reads = [];
  const current = { playStart: 0, playStop: 4, loopStart: 0, loopLength: 4, loopEnabled: true };
  const values = {
    'project.getRootTrackGroup.channelId': 'offline-root',
    'application.projectName': 'Offline Test Project',
    'project.getRootTrackGroup.exists': true,
    'clip.exists': true,
    'clip.track.channelId': 'track-1',
    'clip.clipLauncherSlot.exists': true,
    'clip.clipLauncherSlot.sceneIndex': 3,
    'clip.clipLauncherSlot.name': 'Bass',
    'clip.clipLauncherSlot.hasContent': true,
    'clip.isPinned': true,
    'clip.getPlayStart': current.playStart,
    'clip.getPlayStop': current.playStop,
    'clip.getLoopStart': current.loopStart,
    'clip.getLoopLength': current.loopLength,
    'clip.isLoopEnabled': current.loopEnabled,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false,
  };
  return {
    calls, reads,
    bridge: {
      connected: true,
      compatible: true,
      state: {
        extensionInstanceId: projectScope.extensionInstanceId,
        buildId: projectScope.buildId,
        clipPlaybackGuardVersion: 1,
      },
    },
    async read(path) {
      reads.push(path);
      assert.ok(Object.hasOwn(values, path), `unexpected clip-range read ${path}`);
      return { success: true, verified: true, value: values[path], observedRevision: 1, context: 'clip-context' };
    },
    async call(command) {
      calls.push(command);
      if (command.op === 'clipPlayRangeBinding') return {
        success: true, verified: true, executed: false, context: 'clip-context',
        bindingRoot: 'clip', bindingGuardVersion: 1,
      };
      if (command.op === 'set') return { success: true, verified: true, executed: true, getterPasses: 2, clipPlaybackGuardVerified: true };
      throw new Error(`unexpected clip-range operation ${command.op}`);
    },
  };
}

test('clip play-range handler plans a guarded update in dry-run and rejects stale complete pre-values before any setter', async () => {
  const expectedCurrent = { playStart: 0, playStop: 4, loopStart: 0, loopLength: 4, loopEnabled: true };
  const makeInput = expected => parseInput('bitwig_clip_play_range', {
    expectedScope: projectScope,
    request: {
      cursor: 'track', context: 'clip-context', action: 'update', expectedCurrent: expected,
      changes: { loopLength: 8 }, confirm: true, dryRun: true,
    },
  });
  const dryService = clipRangeService(), dry = makeInput(expectedCurrent);
  const plan = await dry.tool.handler(dryService, dry.input);
  assert.equal(plan.success, true);
  assert.equal(plan.verified, false);
  assert.equal(plan.executed, false);
  assert.equal(plan.state, 'DRY_RUN');
  assert.deepEqual(plan.plan.map(item => [item.field, item.previous, item.requested]), [['loopLength', 4, 8]]);
  assert.ok(dryService.calls.every(command => command.op === 'clipPlayRangeBinding'));

  const staleExpected = { ...expectedCurrent, loopLength: 3 };
  const staleService = clipRangeService(), stale = makeInput(staleExpected);
  const rejected = await stale.tool.handler(staleService, stale.input);
  assert.equal(rejected.success, false);
  assert.equal(rejected.error.code, 'CONCURRENT_CHANGE');
  assert.ok(staleService.calls.every(command => command.op === 'clipPlayRangeBinding'));
});

test('clip-content duplicate handler forwards the complete acknowledgement and dry-run contract exactly once', async () => {
  const commands = [];
  const receipt = { success: true, verified: false, executed: false, state: 'DRY_RUN' };
  const tool = definition('bitwig_duplicate_clip_content');
  const input = z.object(tool.schema).strict().parse({
    cursor: 'selection', context: 'bound-clip-context',
    expectedCurrent: { playStart: 0, playStop: 4, loopStart: 0, loopLength: 4, loopEnabled: true },
    expectedAfter: { playStart: 0, playStop: 8, loopStart: 0, loopLength: 8, loopEnabled: true },
    confirm: true, acknowledgeWholeContent: true, acknowledgeContentUnverified: true, dryRun: true,
  });
  const service = { async call(command) { commands.push(command); return receipt; } };
  assert.strictEqual(await tool.handler(service, input), receipt);
  assert.equal(commands.length, 1);
  assert.deepEqual(commands[0], { op: 'clipContentDuplicate', ...input });
});

function launcherClipService({ occupiedDestination = false, activeSource = false } = {}) {
  const commands = [], positions = new Map(), boundTracks = new Map();
  const tracks = {
    source: { id: 'source', handle: 'cursorTrack', name: 'Source', isMaster: false },
    destination: { id: 'destination', handle: 'cursorTrack', name: 'Destination', isMaster: false },
  };
  const empty = sceneIndex => ({
    sceneIndex, name: '', color: null, hasContent: false, isSelected: false,
    isPlaying: false, isRecording: false, isPlaybackQueued: false,
    isRecordingQueued: false, isStopQueued: false,
  });
  const inventories = {
    source: [
      { ...empty(0), name: 'Pattern', color: [0.1, 0.2, 0.3, 1], hasContent: true, isPlaying: activeSource },
      empty(1),
    ],
    destination: [empty(0), occupiedDestination ? { ...empty(1), name: 'Occupied', color: [0.2, 0.3, 0.4, 1], hasContent: true } : empty(1)],
  };
  const nativeScope = projectScope;
  const bridge = {
    connected: true, compatible: true,
    state: { extensionInstanceId: nativeScope.extensionInstanceId, buildId: nativeScope.buildId },
  };
  return {
    commands, bridge,
    async track(target) { return tracks[target.id] ?? { ...tracks.source, id: target.id }; },
    async focusTrack(target) { return tracks[target.id]; },
    async read(path) {
      if (path === 'project.getRootTrackGroup.channelId') return { value: nativeScope.projectRootId, observedRevision: 1 };
      if (path === 'project.getRootTrackGroup.exists') return { value: true, observedRevision: 1 };
      if (path === 'application.projectName') return { value: nativeScope.project, observedRevision: 1 };
      if (path === 'cursorTrack.clipLauncherSlotBank.itemCount') return { value: 2, observedRevision: 1 };
      if (path.endsWith('.scrollPosition')) return { value: positions.get(path) ?? 0, observedRevision: 1 };
      throw new Error(`unexpected launcher-clip read ${path}`);
    },
    async page(path, value) { positions.set(path, value); commands.push({ op: 'page', path, value }); },
    async set(path, value, options) { commands.push({ op: 'set', path, value, options }); return { success: true, verified: true, executed: false }; },
    async call(command) {
      commands.push(command);
      if (command.op === 'launcherWindow' || command.op === 'launcherItems') {
        const bank = command.trackPath + '.clipLauncherSlotBank';
        const offset = command.offset ?? positions.get(bank + '.scrollPosition') ?? 0;
        const rows = inventories[command.trackId];
        return syntheticLauncherReceipt(nativeScope, {
          kind: 'clips', trackPath: command.trackPath, trackId: command.trackId, size: 16,
          count: rows.length, offset,
          items: command.op === 'launcherItems' ? structuredClone(rows.slice(offset, offset + command.limit)) : [],
          itemsIncluded: command.op === 'launcherItems', valueFreshness: 'stableGetters',
        });
      }
      if (command.op === 'launcherBindTrack') {
        boundTracks.set(command.scope, command.trackId);
        return { success: true, verified: true, executed: false };
      }
      if (command.op === 'launcherSlotState') {
        const trackId = boundTracks.get(command.scope), sceneIndex = positions.get(command.scope + '.bank.scrollPosition');
        const slot = inventories[trackId][sceneIndex];
        return { success: true, verified: true, executed: false, data: {
          project: nativeScope.project, trackId, sceneIndex, offset: sceneIndex,
          slotCount: inventories[trackId].length, trackPinned: true, exists: true, ...structuredClone(slot),
        } };
      }
      if (command.op === 'mutateLauncherClip') {
        assert.equal(command.dryRun, true, 'fixture permits only handler dry-runs');
        return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
      }
      throw new Error(`unexpected launcher-clip operation ${command.op}`);
    },
  };
}

function launcherArgs(toolName) {
  return parseInput(toolName, {
    track: { id: 'source' }, sceneIndex: 0, expectedName: 'Pattern',
    destination: { track: { id: 'destination' }, sceneIndex: 1 }, confirm: true, dryRun: true,
  });
}

test('copy/move clip handlers bind both slots and dispatch only a dry-run with the correct action', async () => {
  for (const [toolName, action] of [['bitwig_copy_clip', 'copy'], ['bitwig_move_clip', 'move']]) {
    const { tool, input } = launcherArgs(toolName), service = launcherClipService();
    const result = await tool.handler(service, input);
    assert.equal(result.success, true);
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.equal(result.state, 'DRY_RUN');
    const requests = service.commands.filter(command => command.op === 'mutateLauncherClip');
    assert.equal(requests.length, 1);
    assert.equal(requests[0].action, action);
    assert.equal(requests[0].dryRun, true);
    assert.equal(requests[0].beforeSource.trackId, 'source');
    assert.equal(requests[0].beforeSource.sceneIndex, 0);
    assert.equal(requests[0].beforeTarget.trackId, 'destination');
    assert.equal(requests[0].beforeTarget.sceneIndex, 1);
  }
});

test('copy/move clip handlers reject occupied or active slots before any mutation dispatch', async () => {
  for (const [toolName] of [['bitwig_copy_clip'], ['bitwig_move_clip']]) {
    for (const [options, code] of [
      [{ occupiedDestination: true }, 'CLIP_OVERWRITE_FORBIDDEN'],
      [{ activeSource: true }, 'CLIP_ACTIVE'],
    ]) {
      const { tool, input } = launcherArgs(toolName), service = launcherClipService(options);
      const result = await tool.handler(service, input);
      assert.equal(result.success, false);
      assert.equal(result.executed, false);
      assert.equal(result.error.code, code);
      assert.equal(service.commands.some(command => command.op === 'mutateLauncherClip'), false);
    }
  }
});

test('mixer and clip cases pass through their registered MCP SDK handlers', async t => {
  await t.test('bitwig_get_mixer_state remains read-only', async () => {
    const commands = [];
    let inventoryCalls = 0;
    const tracks = [{ id: 'track-1', name: 'Synthetic Bass', type: 'Audio' }];
    const projectIdentity = { project: projectScope.project, projectRootId: projectScope.projectRootId };
    const page = prefix => {
      const target = prefix === 'tracks.' ? 'tracks.0.name' : 'master.name';
      const value = prefix === 'tracks.' ? 'Synthetic Bass' : 'Master';
      const context = `sample:${target}`;
      const sample = { target, context, value };
      return {
        success: true,
        verified: true,
        executed: false,
        projectIdentity,
        data: { [target]: sample },
        entries: [{ target, verified: true, sample }],
        coverage: {
          prefix,
          offset: 0,
          limit: 256,
          totalRegisteredValues: 1,
          returnedEntries: 1,
          nextOffset: null,
          valuesRead: 1,
          unavailableTargets: 0,
          failedValues: 0,
        },
      };
    };
    const service = {
      bridge: {
        connected: true,
        compatible: true,
        state: { extensionInstanceId: projectScope.extensionInstanceId, buildId: projectScope.buildId },
      },
      async listTracks() {
        inventoryCalls++;
        return { success: true, verified: true, executed: false, tracks };
      },
      async call(command) {
        commands.push(command);
        if (command.op === 'projectIdentity') return { success: true, data: projectIdentity };
        if (command.op === 'sessionSnapshot') return page(command.path);
        throw new Error(`unexpected mixer operation ${command.op}`);
      },
    };
    const { input } = parseInput('bitwig_get_mixer_state', {});

    const result = await callThroughOfflineMcp('bitwig_get_mixer_state', input, service);

    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, false);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'REGISTERED_STATE_WINDOWS_READ');
    assert.deepEqual(result.tracks, tracks);
    assert.equal(result.window['tracks.0.name'].value, 'Synthetic Bass');
    assert.equal(result.master['master.name'].value, 'Master');
    assert.equal(result.coverage.pagesRead, 2);
    assert.equal(result.coverage.allRequestedPagesRead, true);
    assert.equal(result.coverage.completeProjectState, false);
    assert.equal(result.atomic, false);
    assert.equal(inventoryCalls, 1);
    assert.deepEqual(commands.map(command => command.op), [
      'projectIdentity', 'sessionSnapshot', 'sessionSnapshot', 'projectIdentity',
    ]);
    assert.deepEqual(commands.filter(command => command.op === 'sessionSnapshot').map(command => command.path), [
      'tracks.', 'master.',
    ]);
  });

  await t.test('bitwig_clip_play_range keeps the request in dry-run', async () => {
    const expectedCurrent = { playStart: 0, playStop: 4, loopStart: 0, loopLength: 4, loopEnabled: true };
    const { input } = parseInput('bitwig_clip_play_range', {
      expectedScope: projectScope,
      request: {
        cursor: 'track', context: 'clip-context', action: 'update', expectedCurrent,
        changes: { loopLength: 8 }, confirm: true, dryRun: true,
      },
    });
    const service = clipRangeService();

    const result = await callThroughOfflineMcp('bitwig_clip_play_range', input, service);

    assert.equal(result.success, true);
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.equal(result.state, 'DRY_RUN');
    assert.deepEqual(result.plan.map(item => [item.field, item.previous, item.requested]), [['loopLength', 4, 8]]);
    assert.ok(service.calls.every(command => command.op === 'clipPlayRangeBinding'));
  });

  await t.test('bitwig_duplicate_clip_content is dry-run only', async () => {
    const commands = [];
    const receipt = { success: true, verified: false, executed: false, state: 'DRY_RUN' };
    const { input } = parseInput('bitwig_duplicate_clip_content', {
      cursor: 'selection', context: 'bound-clip-context',
      expectedCurrent: { playStart: 0, playStop: 4, loopStart: 0, loopLength: 4, loopEnabled: true },
      expectedAfter: { playStart: 0, playStop: 8, loopStart: 0, loopLength: 8, loopEnabled: true },
      confirm: true, acknowledgeWholeContent: true, acknowledgeContentUnverified: true, dryRun: true,
    });
    const service = { async call(command) { commands.push(command); return receipt; } };

    const result = await callThroughOfflineMcp('bitwig_duplicate_clip_content', input, service);

    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.executed, false);
    assert.equal(commands.length, 1);
    assert.deepEqual(commands[0], { op: 'clipContentDuplicate', ...input });
  });

  for (const [toolName, action] of [['bitwig_copy_clip', 'copy'], ['bitwig_move_clip', 'move']]) {
    await t.test(toolName, async () => {
      const { input } = launcherArgs(toolName);
      const service = launcherClipService();

      const result = await callThroughOfflineMcp(toolName, input, service);

      assert.equal(result.success, true);
      assert.equal(result.verified, false);
      assert.equal(result.executed, false);
      assert.equal(result.state, 'DRY_RUN');
      const requests = service.commands.filter(command => command.op === 'mutateLauncherClip');
      assert.equal(requests.length, 1);
      assert.equal(requests[0].action, action);
      assert.equal(requests[0].dryRun, true);
      assert.equal(requests[0].beforeSource.trackId, 'source');
      assert.equal(requests[0].beforeSource.sceneIndex, 0);
      assert.equal(requests[0].beforeTarget.trackId, 'destination');
      assert.equal(requests[0].beforeTarget.sceneIndex, 1);
    });
  }
});
