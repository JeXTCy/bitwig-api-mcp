import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { syntheticLauncherReceipt } from './fixtures/launcher-inventory-protocol.mjs';
import { syntheticSceneLauncherWindow } from './fixtures/scene-native-protocol.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const context = 'a'.repeat(64);
const projectScope = {
  project: 'Offline Test Project',
  projectRootId: 'offline-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000001',
  buildId: context,
};
const hash = value => createHash('sha256').update(value).digest('hex');

function syntheticTrackBankReceipt(scope, rows, { includeItems = false, offset = 0 } = {}) {
  const count = rows.length;
  const items = includeItems ? rows.map((row, windowIndex) => ({
    mute: false,
    solo: false,
    mutedBySolo: false,
    ...row,
    index: offset + windowIndex,
    bankIndex: offset + windowIndex,
    windowIndex,
  })) : [];
  const profile = includeItems ? 'track' : 'identity';
  const detailFields = includeItems
    ? ['isGroupExpanded', 'volume', 'pan', 'mute', 'solo', 'mutedBySolo', 'arm', 'isActivated', 'monitorMode', 'color', 'canHoldAudioData', 'canHoldNoteData', 'volumeDisplay', 'panDisplay']
    : [];
  const observed = Object.fromEntries([
    ['project.getRootTrackGroup.channelId', projectScope.projectRootId],
    ['application.projectName', projectScope.project],
    [scope + '.itemCount', count],
    [scope + '.scrollPosition', offset],
    [scope + '.exists', count > 0],
  ].map(([path, value]) => [path, { value, revision: 1, epoch: 1 }]));
  const scrollFrameContext = JSON.stringify([projectScope.buildId, projectScope.extensionInstanceId, scope, 16, count, projectScope.projectRootId, null]);
  const frameContext = JSON.stringify([scrollFrameContext, includeItems, observed, items, profile]);
  const actual = {
    scope, profile, detailFields, exists: count > 0, count, offset, size: 16, capacity: 16,
    ownerTrackId: null, project: projectScope.project, projectRootId: projectScope.projectRootId,
    buildId: projectScope.buildId, extensionInstanceId: projectScope.extensionInstanceId,
    itemsIncluded: includeItems, items, observed, scrollFrameContext,
    scrollContext: hash(scrollFrameContext), frameContext, context: hash(frameContext),
  };
  const before = { sampleTick: 0 };
  const samples = [{ ...actual, sampleTick: 1 }, { ...actual, sampleTick: 2 }];
  return {
    success: true, verified: true, executed: false, executionUnknown: false, guardExecutionUnknown: false,
    action: 'state', scope, getterPasses: 2, before, actual: samples[1], samples,
    ...(includeItems ? { data: { items, count, offset, parentTrackId: null, project: projectScope.project } } : {}),
  };
}

function definition(name) {
  const found = definitions.find(item => item.name === name);
  assert.ok(found, `missing MCP definition: ${name}`);
  return found;
}

function commandService(reply = { success: true, verified: true, executed: false, state: 'READ_ONLY_FIXTURE' }) {
  const commands = [];
  return {
    commands,
    async call(command) {
      commands.push(command);
      return reply;
    },
  };
}

async function assertToolDispatch(name, args, expectedCommand) {
  const tool = definition(name);
  const input = z.object(tool.schema).strict().parse(args);
  const service = commandService();
  const result = await tool.handler(service, input);
  assert.deepEqual(service.commands, [expectedCommand], `${name} bridge command`);
  assert.deepEqual(result, { success: true, verified: true, executed: false, state: 'READ_ONLY_FIXTURE' });
}

test('track inventory tool delegates exactly once and preserves the service receipt', async () => {
  const expected = { success: true, verified: true, tracks: [{ id: 'offline-track', name: 'Fixture Track' }] };
  let calls = 0;
  const tool = definition('bitwig_list_tracks');
  const input = z.object(tool.schema).strict().parse({});
  const result = await tool.handler({
    async listTracks() {
      calls++;
      return expected;
    },
  }, input);
  assert.equal(calls, 1);
  assert.strictEqual(result, expected);
});

test('bitwig_list_tracks passes through the registered MCP SDK call handler', async () => {
  const expectedTracks = [{ id: 'offline-track', name: 'Fixture Track' }];
  let calls = 0;
  const session = await connectOfflineMcpClient({
    async listTracks() {
      calls++;
      return { success: true, verified: true, tracks: expectedTracks };
    },
  });
  try {
    const response = await session.client.callTool({ name: 'bitwig_list_tracks', arguments: {} });
    assert.notEqual(response.isError, true);
    assert.equal(response.structuredContent.success, true);
    assert.deepEqual(response.structuredContent.tracks, expectedTracks);
    assert.equal(calls, 1, 'the registered SDK route must reach listTracks exactly once');
  } finally {
    await session.close();
  }
});

test('track selection dry-run sends the exact scoped target guards and performs no follow-up reads', async t => {
  const tool = definition('bitwig_select_track');
  const args = z.object(tool.schema).strict().parse({
    track: { id: 'track-0' },
    expectedName: 'Track 0',
    mode: 'editor',
    confirm: true,
    dryRun: true,
  });
  const service = commandService();
  const reads = [];
  service.track = async target => {
    assert.deepEqual(target, { id: 'track-0', nameMatch: 'exact' });
    return { id: 'track-0', handle: 'tracks.0', name: 'Track 0' };
  };
  service.read = async path => {
    reads.push(path);
    return { value: path === 'application.projectName' ? 'Offline Test Project' : 1 };
  };
  const result = await tool.handler(service, args);
  assert.deepEqual(service.commands, [{
    op: 'selectTrack',
    path: 'tracks.0',
    trackId: 'track-0',
    selectionMode: 'editor',
    confirm: true,
    dryRun: true,
    preconditions: [
      { path: 'application.projectName', value: 'Offline Test Project' },
      { path: 'tracks.itemCount', value: 1 },
      { path: 'tracks.0.channelId', value: 'track-0' },
      { path: 'tracks.0.name', value: 'Track 0' },
      { path: 'tracks.0.exists', value: true },
    ],
  }]);
  assert.deepEqual(reads, ['application.projectName', 'tracks.itemCount']);
  assert.equal(result.state, 'READ_ONLY_FIXTURE');

  await t.test('registered MCP SDK route preserves the scoped dry-run', async () => {
    const session = await connectOfflineMcpClient(service);
    try {
      const response = await session.client.callTool({ name: 'bitwig_select_track', arguments: args });
      assert.equal(response.isError, false);
      const { requestId, ...receipt } = response.structuredContent;
      assert.match(requestId, /^[0-9a-f-]{36}$/i);
      assert.equal(receipt.success, true);
      assert.equal(receipt.verified, true);
      assert.equal(receipt.executed, false);
      assert.equal(receipt.state, 'READ_ONLY_FIXTURE');
      assert.equal(receipt.preview.requested, true);
      assert.equal(receipt.preview.targetMutationVerifiedByPreview, false);
      assert.deepEqual(service.commands, [
        {
          op: 'selectTrack', path: 'tracks.0', trackId: 'track-0', selectionMode: 'editor',
          confirm: true, dryRun: true,
          preconditions: [
            { path: 'application.projectName', value: 'Offline Test Project' },
            { path: 'tracks.itemCount', value: 1 },
            { path: 'tracks.0.channelId', value: 'track-0' },
            { path: 'tracks.0.name', value: 'Track 0' },
            { path: 'tracks.0.exists', value: true },
          ],
        },
        {
          op: 'selectTrack', path: 'tracks.0', trackId: 'track-0', selectionMode: 'editor',
          confirm: true, dryRun: true,
          preconditions: [
            { path: 'application.projectName', value: 'Offline Test Project' },
            { path: 'tracks.itemCount', value: 1 },
            { path: 'tracks.0.channelId', value: 'track-0' },
            { path: 'tracks.0.name', value: 'Track 0' },
            { path: 'tracks.0.exists', value: true },
          ],
        },
      ]);
      assert.deepEqual(reads, [
        'application.projectName', 'tracks.itemCount',
        'application.projectName', 'tracks.itemCount',
      ]);
    } finally {
      await session.close();
    }
  });
});

test('track state handler returns one complete synthetic registered-state page', async t => {
  const tool = definition('bitwig_get_track');
  const args = z.object(tool.schema).strict().parse({ track: { id: 'track-0' } });
  const commands = [];
  const values = {
    'tracks.0.channelId': 'track-0',
    'tracks.0.name': 'Track 0',
    'tracks.0.volume': 0.5,
  };
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: { extensionInstanceId: projectScope.extensionInstanceId, buildId: projectScope.buildId },
    },
    async track(target) {
      assert.deepEqual(target, { id: 'track-0', nameMatch: 'exact' });
      return { id: 'track-0', handle: 'tracks.0', name: 'Track 0', context: 'track-context' };
    },
    async call(command) {
      commands.push(command);
      if (command.op === 'projectIdentity') {
        return { success: true, data: { project: projectScope.project, projectRootId: projectScope.projectRootId } };
      }
      if (command.op === 'read') {
        assert.equal(command.path, 'tracks.0.channelId');
        return { success: true, verified: true, executed: false, value: 'track-0', context: 'track-context' };
      }
      if (command.op === 'sessionSnapshot') {
        assert.deepEqual(command, { op: 'sessionSnapshot', path: 'tracks.0.', offset: 0, limit: 256 });
        const entries = Object.keys(values).sort().map(target => {
          const sample = { target, context: 'snapshot-context', value: values[target] };
          return { target, verified: true, state: 'PUBLIC_GETTER_READ', sample };
        });
        const data = Object.fromEntries(entries.map(entry => [entry.target, entry.sample]));
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          projectIdentity: { project: projectScope.project, projectRootId: projectScope.projectRootId },
          entries,
          data,
          coverage: {
            prefix: 'tracks.0.', offset: 0, limit: 256, totalRegisteredValues: entries.length,
            returnedEntries: entries.length, nextOffset: null, valuesRead: entries.length,
            unavailableTargets: 0, failedValues: 0,
          },
        };
      }
      throw new Error(`unexpected operation ${command.op}`);
    },
  };

  const result = await tool.handler(service, args);

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
  assert.equal(result.snapshotState, 'REGISTERED_STATE_WINDOWS_READ');
  assert.equal(result.state['tracks.0.name'].value, 'Track 0');
  assert.equal(result.state['tracks.0.volume'].value, 0.5);
  assert.equal(result.coverage.pagesRead, 1);
  assert.equal(result.coverage.completeProjectState, false);
  assert.deepEqual(commands.map(command => command.op), ['projectIdentity', 'read', 'sessionSnapshot', 'projectIdentity', 'read']);

  await t.test('read-only MCP SDK route returns the same scoped snapshot', async () => {
    const start = commands.length;
    const session = await connectOfflineMcpClient(service);
    try {
      const response = await session.client.callTool({ name: 'bitwig_get_track', arguments: args });
      assert.equal(response.isError, false);
      const { requestId, ...sdkResult } = response.structuredContent;
      assert.match(requestId, /^[0-9a-f-]{36}$/i);
      assert.equal(sdkResult.success, true);
      assert.equal(sdkResult.verified, true);
      assert.equal(sdkResult.executed, false);
      assert.equal(sdkResult.snapshotState, 'REGISTERED_STATE_WINDOWS_READ');
      assert.equal(sdkResult.state['tracks.0.name'].value, 'Track 0');
      assert.equal(sdkResult.state['tracks.0.volume'].value, 0.5);
      assert.deepEqual(commands.slice(start).map(command => command.op), ['projectIdentity', 'read', 'sessionSnapshot', 'projectIdentity', 'read']);
      assert.ok(commands.slice(start).every(command => command.op !== 'invoke' && command.op !== 'set'));
    } finally {
      await session.close();
    }
  });
});

test('track state handler rejects a stale resolved channel before snapshot dispatch', async () => {
  const tool = definition('bitwig_get_track');
  const args = z.object(tool.schema).strict().parse({ track: { id: 'track-0' } });
  const commands = [];
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: { extensionInstanceId: projectScope.extensionInstanceId, buildId: projectScope.buildId },
    },
    async track(target) {
      assert.deepEqual(target, { id: 'track-0', nameMatch: 'exact' });
      return { id: 'track-0', handle: 'tracks.0', name: 'Track 0', context: 'track-context' };
    },
    async call(command) {
      commands.push(command);
      if (command.op === 'projectIdentity') {
        return { success: true, data: { project: projectScope.project, projectRootId: projectScope.projectRootId } };
      }
      if (command.op === 'read') {
        assert.deepEqual(command, { op: 'read', path: 'tracks.0.channelId', mode: 'normalized' });
        return { success: true, verified: true, value: 'different-track', context: 'track-context' };
      }
      throw new Error(`unexpected operation ${command.op}`);
    },
  };

  const result = await tool.handler(service, args);

  assert.equal(result.success, false);
  assert.equal(result.verified, false);
  assert.equal(result.error.code, 'STALE_TARGET');
  assert.equal(result.executionUnknown, false);
  assert.equal(result.noAutomaticRetry, true);
  assert.deepEqual(commands.map(command => command.op), ['projectIdentity', 'read']);
});

test('track move handler returns a guarded dry-run plan without a native move', async t => {
  const tool = definition('bitwig_move_track');
  const args = z.object(tool.schema).strict().parse({
    track: { id: 'track-1' },
    expectedName: 'Track 1',
    destination: {
      track: { id: 'track-0' },
      expectedName: 'Track 0',
      position: 'before',
      expectedParentTrackId: null,
    },
    confirm: true,
    dryRun: true,
  });
  const tracks = [
    { id: 'track-0', name: 'Track 0', type: 'Audio', isGroup: false, isGroupExpanded: false, volume: 0.5, pan: 0.5, mute: false, solo: false, arm: false, isActivated: true, monitorMode: 'OFF', color: [0.2, 0.3, 0.4, 1], canHoldAudioData: true, canHoldNoteData: false },
    { id: 'track-1', name: 'Track 1', type: 'Audio', isGroup: false, isGroupExpanded: false, volume: 0.6, pan: 0.5, mute: false, solo: false, arm: false, isActivated: true, monitorMode: 'OFF', color: [0.4, 0.3, 0.2, 1], canHoldAudioData: true, canHoldNoteData: false },
  ];
  const master = { id: 'master', name: 'Master', type: 'Master', isMaster: true, isGroup: false, isGroupExpanded: false, volume: 0.8, pan: 0.5, mute: false, solo: false, arm: false, isActivated: true, monitorMode: 'OFF', color: [0.5, 0.5, 0.5, 1], canHoldAudioData: true, canHoldNoteData: false };
  const rootBank = [...tracks, master];
  const scopeSnapshot = {
    projectRootId: projectScope.projectRootId,
    rootRevision: 1,
    project: projectScope.project,
    nameRevision: 1,
    extension: { instance: projectScope.extensionInstanceId, build: projectScope.buildId },
  };
  const commands = [];
  const pages = [];
  const offsets = { tracks: 0, trackRoots: 0, devices: 0, 'cursorTrack.clipLauncherSlotBank': 0 };
  const pinState = { 'cursorDevice.isPinned': false, 'deviceProbe.isPinned': false };
  let cursorTrackId = null;
  const trackById = new Map(tracks.map((track, index) => [track.id, { ...track, handle: `tracks.${index}`, context: `track-context-${track.id}` }]));
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: { extensionInstanceId: projectScope.extensionInstanceId, buildId: projectScope.buildId },
    },
    async read(path) {
      const scoped = value => ({ value, observedRevision: 1 });
      if (path === 'project.getRootTrackGroup.channelId') return scoped(projectScope.projectRootId);
      if (path === 'application.projectName') return scoped(projectScope.project);
      if (path === 'project.getRootTrackGroup.exists') return scoped(true);
      if (path === 'cursorTrack.exists') return { value: cursorTrackId !== null };
      if (path === 'cursorTrack.channelId') return { value: cursorTrackId };
      if (path === 'cursorTrack.isGroup') return { value: false };
      if (path === 'cursorTrack.clipLauncherSlotBank.itemCount') return { value: 0 };
      if (path === 'devices.itemCount' || path === 'devices.scrollPosition') return { value: 0 };
      if (path === 'cursorDevice.isPinned' || path === 'deviceProbe.isPinned') return { value: pinState[path] };
      if (path === 'trackRoots.itemCount') return { value: rootBank.length, observedRevision: 1 };
      if (path === 'trackRoots.scrollPosition') return { value: offsets.trackRoots, observedRevision: 1 };
      if (path === 'trackRoots.exists') return { value: true, observedRevision: 1 };
      if (path === 'tracks.itemCount') return { value: rootBank.length, observedRevision: 1 };
      if (path === 'tracks.scrollPosition') return { value: offsets.tracks, observedRevision: 1 };
      if (path === 'tracks.exists') return { value: true, observedRevision: 1 };
      if (path.startsWith('cursorTrack.')) {
        const selected = trackById.get(cursorTrackId);
        const property = path.slice('cursorTrack.'.length);
        if (property in (selected ?? {})) return { value: selected[property] };
      }
      throw new Error(`unexpected read ${path}`);
    },
    async set(path, value) {
      if (!(path in pinState)) throw new Error(`unexpected setter ${path}`);
      pinState[path] = value;
      return { success: true, verified: true, executed: false };
    },
    async page(path, value) {
      pages.push({ path, value });
      const bank = path.slice(0, -'.scrollPosition'.length);
      if (bank in offsets) offsets[bank] = value;
    },
    async focusTrack(target) {
      cursorTrackId = target.id;
      return trackById.get(target.id);
    },
    async track(target) {
      return trackById.get(target.id);
    },
    async listTracks() {
      return {
        success: true,
        verified: true,
        projectScope: scopeSnapshot,
        tracks: tracks.map((track, index) => ({ ...track, index, bankIndex: index })),
        bankItems: rootBank.map((track, bankIndex) => ({ ...track, bankIndex })),
        bankWindow: { size: 16, offset: 0 },
        master,
        count: tracks.length,
        bankItemCount: rootBank.length,
      };
    },
    async call(command) {
      commands.push(command);
      if (command.op === 'trackBankWindow' && command.action === 'state') {
        return syntheticTrackBankReceipt(command.scope, rootBank, { includeItems: false, offset: offsets[command.scope] ?? 0 });
      }
      if (command.op === 'trackWindow') {
        const offset = offsets[command.scope] ?? 0;
        return syntheticTrackBankReceipt(command.scope, rootBank, { includeItems: true, offset });
      }
      if (command.op === 'targetTrack') {
        const target = trackById.get(command.trackId);
        assert.ok(target, `unknown target track ${command.trackId}`);
        cursorTrackId = target.id;
        return { success: true, verified: true, trackId: target.id, name: target.name, type: target.type, isGroup: false, observedParentTrackId: master.id };
      }
      if (command.op === 'deviceBankItems') return { success: true, data: { items: [], capacity: 16, offset: 0, totalItems: 0 } };
      if (command.op === 'launcherWindow') {
        return syntheticLauncherReceipt({ ...projectScope, buildId: projectScope.buildId, extensionInstanceId: projectScope.extensionInstanceId }, {
          kind: command.kind, trackPath: command.trackPath, trackId: command.trackId,
          count: 0, offset: 0, items: [], itemsIncluded: false, valueFreshness: 'stableGetters',
        });
      }
      if (command.op === 'inspect') return { success: true, data: { context: 'move-insertion-context' } };
      if (command.op === 'invoke') return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
      throw new Error(`unexpected operation ${command.op}`);
    },
  };

  const result = await tool.handler(service, args);

  assert.equal(result.success, true);
  assert.equal(result.verified, false);
  assert.equal(result.executed, false);
  assert.equal(result.state, 'DRY_RUN');
  const move = commands.find(command => command.op === 'invoke');
  assert.deepEqual(move, {
    op: 'invoke',
    path: 'tracks.0.beforeTrackInsertionPoint',
    method: 'moveTracks',
    args: [[{ handle: 'cursorTrack' }]],
    context: 'move-insertion-context',
    preconditions: [
      { path: 'application.projectName', value: projectScope.project },
      { path: 'project.getRootTrackGroup.channelId', value: projectScope.projectRootId, observedRevision: 1 },
      { path: 'tracks.itemCount', value: rootBank.length },
      { path: 'cursorTrack.channelId', value: 'track-1' },
      { path: 'cursorTrack.exists', value: true },
      { path: 'cursorTrack.name', value: 'Track 1' },
      { path: 'cursorTrack.trackType', value: 'Audio' },
      { path: 'tracks.0.channelId', value: 'track-0' },
      { path: 'tracks.0.exists', value: true },
      { path: 'tracks.0.name', value: 'Track 0' },
      { path: 'tracks.0.trackType', value: 'Audio' },
    ],
    confirm: true,
    dryRun: true,
  });
  assert.equal(commands.filter(command => command.op === 'invoke').length, 1);
  assert.ok(commands.every(command => command.op !== 'invoke' || command.dryRun === true));
  assert.ok(pages.length > 0);

  await t.test('registered MCP SDK route keeps the guarded move in dry-run mode', async () => {
    commands.length = 0;
    pages.length = 0;
    cursorTrackId = null;
    offsets.tracks = 0;
    offsets.trackRoots = 0;
    offsets.devices = 0;
    offsets['cursorTrack.clipLauncherSlotBank'] = 0;
    pinState['cursorDevice.isPinned'] = false;
    pinState['deviceProbe.isPinned'] = false;
    const session = await connectOfflineMcpClient(service);
    try {
      const response = await session.client.callTool({ name: 'bitwig_move_track', arguments: args });
      assert.equal(response.isError, false);
      const { requestId, ...sdkResult } = response.structuredContent;
      assert.match(requestId, /^[0-9a-f-]{36}$/i);
      assert.equal(sdkResult.success, true);
      assert.equal(sdkResult.verified, false);
      assert.equal(sdkResult.executed, false);
      assert.equal(sdkResult.state, 'DRY_RUN');
      const moveCalls = commands.filter(command => command.op === 'invoke');
      assert.equal(moveCalls.length, 1);
      assert.equal(moveCalls[0].method, 'moveTracks');
      assert.equal(moveCalls[0].dryRun, true);
      assert.deepEqual(tracks.map(track => track.id), ['track-0', 'track-1']);
      assert.ok(pages.length > 0);
    } finally {
      await session.close();
    }
  });
});

test('track move handler refuses the Master before hierarchy traversal or dispatch', async () => {
  const tool = definition('bitwig_move_track');
  const args = z.object(tool.schema).strict().parse({
    track: { id: 'master' },
    expectedName: 'Master',
    destination: {
      track: { id: 'track-0' },
      expectedName: 'Track 0',
      position: 'before',
      expectedParentTrackId: null,
    },
    confirm: true,
    dryRun: false,
  });
  const service = commandService();
  service.bridge = {
    connected: true,
    compatible: true,
    state: { extensionInstanceId: projectScope.extensionInstanceId, buildId: projectScope.buildId },
  };
  service.read = async path => {
    const values = {
      'project.getRootTrackGroup.channelId': projectScope.projectRootId,
      'application.projectName': projectScope.project,
      'project.getRootTrackGroup.exists': true,
    };
    assert.ok(path in values, `unexpected scope read ${path}`);
    return { value: values[path], observedRevision: 1 };
  };
  service.listTracks = async () => ({ success: true, count: 1, bankItemCount: 2, tracks: [], master: { id: 'master' } });
  service.track = async target => target.id === 'master'
    ? { id: 'master', name: 'Master', type: 'Master', isMaster: true }
    : { id: 'track-0', name: 'Track 0', type: 'Audio', isMaster: false };
  const result = await tool.handler(service, args);
  assert.equal(result.success, false);
  assert.equal(result.executed, false);
  assert.equal(result.error.code, 'MASTER_MOVE_FORBIDDEN');
  assert.deepEqual(service.commands, []);
});

test('track state handler stops after one uncertain snapshot receipt and never retries', async () => {
  const tool = definition('bitwig_get_track');
  const args = z.object(tool.schema).strict().parse({ track: { id: 'track-0' } });
  const commands = [];
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: { extensionInstanceId: projectScope.extensionInstanceId, buildId: projectScope.buildId },
    },
    async track(target) {
      assert.equal(target.id, 'track-0');
      return { id: 'track-0', name: 'Track 0', handle: 'tracks.0', context: 'track-context' };
    },
    async call(command) {
      commands.push(command);
      if (command.op === 'projectIdentity') return { success: true, data: { project: projectScope.project, projectRootId: projectScope.projectRootId } };
      if (command.op === 'read') return { success: true, verified: true, value: 'track-0', context: 'track-context' };
      if (command.op === 'sessionSnapshot') return { success: false, verified: false, executed: null, executionUnknown: true, state: 'EXECUTION_UNKNOWN' };
      throw new Error(`unexpected operation ${command.op}`);
    },
  };
  const result = await tool.handler(service, args);
  assert.equal(result.success, false);
  assert.equal(result.executionUnknown, true);
  assert.equal(result.noAutomaticRetry, true);
  assert.deepEqual(commands.map(command => command.op), ['projectIdentity', 'read', 'sessionSnapshot']);
});

test('clip playhead and playback-settings tools validate and dispatch exact operation contracts', async () => {
  await assertToolDispatch('bitwig_get_clip_playhead', {
    cursor: 'selection',
    context,
  }, {
    op: 'clipPlayhead',
    cursor: 'selection',
    context,
  });

  await assertToolDispatch('bitwig_get_clip_playback_settings', {
    cursor: 'selection',
  }, {
    op: 'clipPlaybackSettings',
    action: 'read',
    cursor: 'selection',
  });

  await assertToolDispatch('bitwig_set_clip_playback_setting', {
    cursor: 'selection',
    context,
    setting: { property: 'shuffle', value: true, expectedCurrent: false },
    confirm: true,
    allowUnverifiedAudibleImpact: true,
    dryRun: true,
  }, {
    op: 'clipPlaybackSettings',
    action: 'set',
    cursor: 'selection',
    context,
    confirm: true,
    allowUnverifiedAudibleImpact: true,
    dryRun: true,
    property: 'shuffle',
    value: true,
    expectedCurrent: false,
  });
});

test('clip playback-setting update rejects a missing compare-and-set prevalue before dispatch', async () => {
  const tool = definition('bitwig_set_clip_playback_setting');
  const service = commandService();
  let inputError;

  try {
    const args = z.object(tool.schema).strict().parse({
      cursor: 'selection',
      context,
      setting: { property: 'shuffle', value: true },
      confirm: true,
      allowUnverifiedAudibleImpact: true,
      dryRun: true,
    });
    await tool.handler(service, args);
  } catch (error) {
    inputError = error;
  }

  assert.ok(inputError?.issues?.some(issue => issue.path.join('.') === 'setting.expectedCurrent'),
    'a playback-setting write must include the property-specific expected prevalue');
  assert.deepEqual(service.commands, [], 'invalid compare-and-set input must not reach the service');
});

test('launcher capture, activity, and defaults tools preserve the scoped command payload', async () => {
  await assertToolDispatch('bitwig_capture_launcher_scene', {
    confirm: true,
    acknowledgeBitwigChoosesDestination: true,
    acknowledgeCaptureNoRollback: true,
    acknowledgeContentUnverified: true,
    context,
    expectedDestinationSceneIndex: 2,
    dryRun: true,
  }, {
    op: 'sceneCapture',
    confirm: true,
    acknowledgeBitwigChoosesDestination: true,
    acknowledgeCaptureNoRollback: true,
    acknowledgeContentUnverified: true,
    context,
    expectedDestinationSceneIndex: 2,
    dryRun: true,
  });

  await assertToolDispatch('bitwig_get_launcher_activity', {
    valueFreshness: 'stableGetters',
  }, {
    op: 'launcherActivity',
    valueFreshness: 'stableGetters',
  });

  await assertToolDispatch('bitwig_get_launcher_defaults', {
    valueFreshness: 'stableGetters',
  }, {
    op: 'launcherDefaults',
    action: 'state',
    valueFreshness: 'stableGetters',
  });

  await assertToolDispatch('bitwig_set_launcher_default', {
    expectedScope: projectScope,
    context,
    target: {
      property: 'defaultLaunchQuantization',
      value: '1/4',
      expectedCurrent: 'none',
    },
    confirm: true,
    acknowledgeAffectsFutureLauncherOperations: true,
    acknowledgeUnverifiedProjectLauncherQueues: true,
    dryRun: true,
  }, {
    op: 'launcherDefaults',
    action: 'set',
    expectedScope: projectScope,
    context,
    target: {
      property: 'defaultLaunchQuantization',
      value: '1/4',
      expectedCurrent: 'none',
    },
    confirm: true,
    acknowledgeAffectsFutureLauncherOperations: true,
    acknowledgeUnverifiedProjectLauncherQueues: true,
    dryRun: true,
  });
});

test('bitwig_capture_launcher_scene dry-run passes its exact payload through the MCP SDK client', async () => {
  const tool = definition('bitwig_capture_launcher_scene');
  const input = z.object(tool.schema).strict().parse({
    confirm: true,
    acknowledgeBitwigChoosesDestination: true,
    acknowledgeCaptureNoRollback: true,
    acknowledgeContentUnverified: true,
    context,
    expectedDestinationSceneIndex: 2,
    dryRun: true,
  });
  const dryRunReceipt = { success: true, verified: false, executed: false, state: 'DRY_RUN' };
  const service = commandService(dryRunReceipt);
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({ name: 'bitwig_capture_launcher_scene', arguments: input });
    assert.equal(response.isError, false);
    const { requestId, ...result } = response.structuredContent;
    assert.match(requestId, /^[0-9a-f-]{36}$/i);
    assert.equal(result.success, true);
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.equal(result.state, 'DRY_RUN');
    assert.deepEqual(service.commands, [{ op: 'sceneCapture', ...input }]);
    assert.equal(service.commands[0].dryRun, true);
    assert.equal(service.bridge.connected, false);
  } finally {
    await session.close();
  }
});

test('registered bitwig_capture_launcher_scene routes one synthetic capture and a separate scene inventory confirms metadata only', async () => {
  const capture = definition('bitwig_capture_launcher_scene');
  const list = definition('bitwig_list_scenes');
  const captureArgs = z.object(capture.schema).strict().parse({
    confirm: true,
    acknowledgeBitwigChoosesDestination: true,
    acknowledgeCaptureNoRollback: true,
    acknowledgeContentUnverified: true,
    context,
    expectedDestinationSceneIndex: 2,
    dryRun: false,
  });
  const listArgs = z.object(list.schema).strict().parse({ offset: 0, limit: 16 });
  const scenes = [
    { sceneIndex: 0, name: 'Source A', color: [0.1, 0.2, 0.3, 1], clipCount: 1 },
    { sceneIndex: 1, name: 'Source B', color: [0.3, 0.2, 0.1, 1], clipCount: 0 },
  ];
  let offset = 0;
  const commands = [];
  const sceneScope = {
    project: 'New 1',
    projectRootId: 'root',
    extensionInstanceId: '00000000-0000-4000-8000-000000000001',
    buildId: 'c'.repeat(64),
  };
  const service = {
    synthetic: true,
    bridge: { connected: true, compatible: true, state: { extensionInstanceId: sceneScope.extensionInstanceId, buildId: sceneScope.buildId } },
    commands,
    read: async path => {
      const values = {
        'project.getRootTrackGroup.channelId': sceneScope.projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': sceneScope.project,
        'transport.isPlaying': false,
        'scenes.itemCount': scenes.length,
        'scenes.scrollPosition': offset,
      };
      if (Object.hasOwn(values, path)) return { value: values[path], observedRevision: 1, context: `offline:${path}` };
      throw new Error(`unexpected synthetic scene read: ${path}`);
    },
    page: async (path, value) => {
      assert.equal(path, 'scenes.scrollPosition');
      offset = value;
      return { success: true, verified: true, executed: false, value };
    },
    call: async request => {
      commands.push(structuredClone(request));
      if (request.op === 'sceneCapture') {
        scenes.push({ sceneIndex: 2, name: 'Captured Scene', color: [0.25, 0.5, 0.75, 1], clipCount: 1 });
        return {
          success: false,
          verified: false,
          executed: true,
          executionUnknown: false,
          executionScope: 'scene_capture_mutation_only',
          state: 'CAPTURE_CONTENT_UNVERIFIED',
          sceneMatrixVerified: true,
          getterPasses: 2,
          noAutomaticRetry: true,
          rollbackPerformed: false,
          clipContentVerified: false,
          persistentClipIdentityVerified: false,
          allProjectCaptureSourcesVerified: false,
          audioVerified: false,
          nativeBitwigVerified: false,
          error: {
            code: 'CAPTURE_CONTENT_UNVERIFIED',
            message: 'Synthetic fixture: scene and slot metadata are modeled; copied MIDI/audio content is not verified.',
          },
        };
      }
      if (request.op === 'projectIdentity') {
        return { success: true, data: { project: sceneScope.project, projectRootId: sceneScope.projectRootId } };
      }
      if (request.op === 'launcherWindow' || request.op === 'launcherItems') {
        const windowOffset = request.op === 'launcherItems' ? request.offset : offset;
        const items = request.op === 'launcherItems'
          ? structuredClone(scenes.slice(windowOffset, windowOffset + request.limit))
          : [];
        return syntheticSceneLauncherWindow(request, {
          count: scenes.length,
          offset: windowOffset,
          items,
          itemsIncluded: request.op === 'launcherItems',
          valueFreshness: 'stableGetters',
        });
      }
      throw new Error(`unexpected synthetic scene operation: ${request.op}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const captureResponse = await session.client.callTool({ name: 'bitwig_capture_launcher_scene', arguments: captureArgs });
    assert.equal(captureResponse.isError, true, 'an executed capture with unverified content remains a fail-closed tool result');
    const captureReceipt = captureResponse.structuredContent;
    assert.equal(captureReceipt.success, false, 'captured clip contents remain explicitly unverified');
    assert.equal(captureReceipt.verified, false);
    assert.equal(captureReceipt.executed, true, JSON.stringify(captureReceipt));
    assert.equal(captureReceipt.executionUnknown, false);
    assert.equal(captureReceipt.state, 'CAPTURE_CONTENT_UNVERIFIED');
    assert.equal(captureReceipt.sceneMatrixVerified, true, 'only scene and slot metadata are represented by this receipt');
    assert.equal(captureReceipt.clipContentVerified, false);
    assert.equal(captureReceipt.noAutomaticRetry, true);
    assert.equal(captureReceipt.rollbackPerformed, false);
    assert.deepEqual(commands.filter(command => command.op === 'sceneCapture'), [{ op: 'sceneCapture', ...captureArgs }]);

    const inventoryResponse = await session.client.callTool({ name: 'bitwig_list_scenes', arguments: listArgs });
    assert.equal(inventoryResponse.isError, false, JSON.stringify(inventoryResponse.structuredContent));
    const inventory = inventoryResponse.structuredContent;
    assert.equal(inventory.success, true);
    assert.equal(inventory.verified, true);
    assert.equal(inventory.complete, true);
    assert.equal(inventory.totalItems, 3);
    assert.deepEqual(inventory.items.slice(0, 2).map(({ sceneIndex, name, color, clipCount }) => ({ sceneIndex, name, color, clipCount })), [
      { sceneIndex: 0, name: 'Source A', color: [0.1, 0.2, 0.3, 1], clipCount: 1 },
      { sceneIndex: 1, name: 'Source B', color: [0.3, 0.2, 0.1, 1], clipCount: 0 },
    ]);
    assert.deepEqual(
      (({ sceneIndex, name, color, clipCount }) => ({ sceneIndex, name, color, clipCount }))(inventory.items[2]),
      { sceneIndex: 2, name: 'Captured Scene', color: [0.25, 0.5, 0.75, 1], clipCount: 1 },
    );
    assert.equal(service.synthetic, true);
    assert.equal(commands.filter(command => command.op === 'sceneCapture').length, 1, 'the fake accepts exactly one capture request');
    assert.ok(commands.some(command => command.op === 'launcherItems'), 'the separate inventory tool obtains its own scene items');
  } finally {
    await session.close();
  }
});

test('read-only clip and launcher tools pass through the registered MCP SDK call handler', async t => {
  const cases = [
    {
      name: 'bitwig_get_clip_playhead',
      input: { cursor: 'selection', context },
      expectedCommand: { op: 'clipPlayhead', cursor: 'selection', context },
    },
    {
      name: 'bitwig_get_clip_playback_settings',
      input: { cursor: 'selection' },
      expectedCommand: { op: 'clipPlaybackSettings', action: 'read', cursor: 'selection' },
    },
    {
      name: 'bitwig_get_launcher_activity',
      input: { valueFreshness: 'stableGetters' },
      expectedCommand: { op: 'launcherActivity', valueFreshness: 'stableGetters' },
    },
    {
      name: 'bitwig_get_launcher_defaults',
      input: { valueFreshness: 'stableGetters' },
      expectedCommand: {
        op: 'launcherDefaults',
        action: 'state',
        valueFreshness: 'stableGetters',
      },
    },
  ];

  for (const scenario of cases) {
    await t.test(scenario.name, async () => {
      const tool = definition(scenario.name);
      const input = z.object(tool.schema).strict().parse(scenario.input);
      const service = commandService();
      const session = await connectOfflineMcpClient(service);
      try {
        const response = await session.client.callTool({
          name: scenario.name,
          arguments: input,
        });

        assert.equal(response.isError, false, `${scenario.name} MCP SDK call succeeds`);
        const { requestId, ...receipt } = response.structuredContent;
        assert.match(requestId, /^[0-9a-f-]{36}$/i, `${scenario.name} carries the MCP request id`);
        assert.deepEqual(receipt, {
          success: true,
          verified: true,
          executed: false,
          state: 'READ_ONLY_FIXTURE',
        });
        assert.deepEqual(service.commands, [scenario.expectedCommand]);
      } finally {
        await session.close();
      }
    });
  }
});

test('clip and launcher mutation tools pass through MCP SDK only as dry-runs', async t => {
  const dryRunReceipt = { success: true, verified: false, executed: false, state: 'DRY_RUN' };
  const cases = [
    {
      name: 'bitwig_set_clip_playback_setting',
      input: {
        cursor: 'selection', context,
        setting: { property: 'shuffle', value: true, expectedCurrent: false },
        confirm: true, allowUnverifiedAudibleImpact: true, dryRun: true,
      },
      expectedCommand: {
        op: 'clipPlaybackSettings', action: 'set', cursor: 'selection', context,
        confirm: true, allowUnverifiedAudibleImpact: true, dryRun: true,
        property: 'shuffle', value: true, expectedCurrent: false,
      },
    },
    {
      name: 'bitwig_set_launcher_default',
      input: {
        expectedScope: projectScope, context,
        target: { property: 'defaultLaunchQuantization', value: '1/4', expectedCurrent: 'none' },
        confirm: true,
        acknowledgeAffectsFutureLauncherOperations: true,
        acknowledgeUnverifiedProjectLauncherQueues: true,
        dryRun: true,
      },
      expectedCommand: {
        op: 'launcherDefaults', action: 'set', expectedScope: projectScope, context,
        target: { property: 'defaultLaunchQuantization', value: '1/4', expectedCurrent: 'none' },
        confirm: true,
        acknowledgeAffectsFutureLauncherOperations: true,
        acknowledgeUnverifiedProjectLauncherQueues: true,
        dryRun: true,
      },
    },
  ];

  for (const scenario of cases) {
    await t.test(scenario.name, async () => {
      const tool = definition(scenario.name);
      const input = z.object(tool.schema).strict().parse(scenario.input);
      const service = commandService(dryRunReceipt);
      const session = await connectOfflineMcpClient(service);
      try {
        const response = await session.client.callTool({ name: scenario.name, arguments: input });
        assert.equal(response.isError, false);
        const { requestId, ...receipt } = response.structuredContent;
        assert.match(requestId, /^[0-9a-f-]{36}$/i);
        assert.equal(receipt.success, dryRunReceipt.success);
        assert.equal(receipt.verified, dryRunReceipt.verified);
        assert.equal(receipt.executed, dryRunReceipt.executed);
        assert.equal(receipt.state, dryRunReceipt.state);
        assert.equal(receipt.preview.requested, true);
        assert.equal(receipt.preview.mainApiExecutionReported, false);
        assert.deepEqual(service.commands, [scenario.expectedCommand]);
        assert.equal(service.commands[0].dryRun, true);
      } finally {
        await session.close();
      }
    });
  }
});
