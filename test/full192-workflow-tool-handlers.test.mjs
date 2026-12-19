import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {createBatchJournalStore} from '../src/legacy/batch-journal.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';

const expectedScope = {
  project: 'Synthetic Workflow Project',
  projectRootId: 'synthetic-workflow-root',
  buildId: 'a'.repeat(64),
  extensionInstanceId: '00000000-0000-4000-8000-000000000001',
};

function definition(name) {
  const found = definitions.find(item => item.name === name);
  assert.ok(found, `missing MCP definition: ${name}`);
  return found;
}

function parse(name, input) {
  const tool = definition(name);
  return {tool, input: z.object(tool.schema).strict().parse(input)};
}

function midiFixture() {
  const header = Buffer.alloc(14);
  header.write('MThd', 0, 'ascii');
  header.writeUInt32BE(6, 4);
  header.writeUInt16BE(0, 8);
  header.writeUInt16BE(1, 10);
  header.writeUInt16BE(480, 12);
  const events = Buffer.from([0, 0x90, 60, 100, 0x83, 0x60, 0x80, 60, 64, 0, 0xff, 0x2f, 0]);
  const track = Buffer.alloc(8);
  track.write('MTrk', 0, 'ascii');
  track.writeUInt32BE(events.length, 4);
  return Buffer.concat([header, track, events]);
}

async function callThroughOfflineMcp(name, input, service) {
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({name, arguments: input});
    assert.equal(response.isError, false, `${name} MCP SDK call succeeds: ${JSON.stringify(response.structuredContent)}`);
    assert.ok(response.structuredContent, `${name} returns structured content`);
    return response.structuredContent;
  } finally {
    await session.close();
  }
}

test('bitwig_batch_status reads only the supplied local journal store and preserves RUNNING as historical state', async () => {
  const executionId = '11111111-1111-4111-8111-111111111111';
  const journal = {
    schemaVersion: 1,
    executionId,
    expectedScope,
    status: 'RUNNING',
    receipts: [{id: 'first', tool: 'bitwig_api_read', result: {success: true, verified: true}}],
    result: null,
  };
  const calls = [];
  const {tool, input} = parse('bitwig_batch_status', {executionId, expectedScope});
  const result = await tool.handler({
    batchJournalStore: {
      async read(...args) {
        calls.push(args);
        return structuredClone(journal);
      },
    },
  }, input);

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.targetStateReverified, false);
  assert.equal(result.journal.status, 'RUNNING');
  assert.deepEqual(calls, [[executionId, expectedScope]]);
});

test('bitwig_batch dry-run validates its plan without reading the project or dispatching a bridge command', async () => {
  const {tool, input} = parse('bitwig_batch', {
    expectedScope,
    steps: [{id: 'read', tool: 'bitwig_api_read', arguments: {path: 'transport.isPlaying'}}],
    confirm: true,
    dryRun: true,
  });
  const calls = [];
  const service = {
    async read(path) { calls.push(['read', path]); throw new Error('dry-run must not read native state'); },
    async call(command) { calls.push(['call', command]); throw new Error('dry-run must not dispatch'); },
  };

  const result = await tool.handler(service, input);

  assert.equal(result.success, true);
  assert.equal(result.state, 'BATCH_PLAN_VALIDATED');
  assert.equal(result.executed, false);
  assert.equal(result.nativePreflightPerformed, false);
  assert.equal(result.stepsPlanned, 1);
  assert.deepEqual(calls, []);
});

test('bitwig_batch executes one verified MCP read, checks its expectation and persists a terminal journal', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'full192-batch-positive-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const executionId = '22222222-2222-4222-8222-222222222222';
  const reads = [];
  const calls = [];
  const unexpectedReads = [];
  const values = {
    'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
    'project.getRootTrackGroup.exists': true,
    'application.projectName': expectedScope.project,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false,
  };
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: {buildId: expectedScope.buildId, extensionInstanceId: expectedScope.extensionInstanceId},
    },
    batchJournalStore: createBatchJournalStore(join(directory, 'journal')),
    async read(path) {
      reads.push(path);
      if (!Object.hasOwn(values, path)) unexpectedReads.push(path);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        value: values[path],
        observedRevision: 1,
        context: `offline-batch:${path}`,
      };
    },
    async call(command) {
      calls.push(structuredClone(command));
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        value: false,
        observedRevision: 1,
        context: 'offline-batch:transport.isPlaying',
      };
    },
  };
  const {input} = parse('bitwig_batch', {
    executionId,
    expectedScope,
    steps: [{
      id: 'transport',
      tool: 'bitwig_api_read',
      arguments: {path: 'transport.isPlaying'},
      expect: [{path: '/value', value: false}],
    }],
    confirm: true,
    dryRun: false,
  });

  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({name: 'bitwig_batch', arguments: input});
    assert.equal(response.isError, false, JSON.stringify({result: response.structuredContent, calls, reads, unexpectedReads}));
    const result = response.structuredContent;

    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, false);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'BATCH_TARGETS_VERIFIED');
    assert.equal(result.completedSteps, 1);
    assert.deepEqual(result.unstartedSteps, []);
    assert.equal(result.atomic, false);
    assert.equal(result.persistenceVerified, false);
    assert.equal(result.noAutomaticRetry, true);
    assert.equal(result.executionId, executionId);
    assert.equal(result.journalAvailable, true);
    assert.equal(result.journalStatus, 'TERMINAL');
    assert.equal(result.receipts.length, 1);
    assert.equal(result.receipts[0].result.value, false);
    assert.deepEqual(calls, [{op: 'read', path: 'transport.isPlaying', mode: 'normalized'}], JSON.stringify(calls));
    assert.deepEqual(unexpectedReads, []);
    assert.ok(reads.includes('project.getRootTrackGroup.channelId'));

    const journalResponse = await session.client.callTool({name: 'bitwig_batch_status', arguments: {executionId, expectedScope}});
    assert.equal(journalResponse.isError, false, JSON.stringify(journalResponse.structuredContent));
    const journal = journalResponse.structuredContent;
    assert.equal(journal.success, true);
    assert.equal(journal.verified, true);
    assert.equal(journal.executed, false);
    assert.equal(journal.targetStateReverified, false);
    assert.equal(journal.journal.status, 'TERMINAL');
    assert.deepEqual(journal.journal.receipts, result.receipts);
    assert.equal(journal.journal.result.state, 'BATCH_TARGETS_VERIFIED');
  } finally {
    await session.close();
  }
});

test('bitwig_build_production dry-run compiles a production plan without calling a service', async () => {
  const {tool, input} = parse('bitwig_build_production', {
    expectedScope,
    expectedSceneCount: 0,
    sections: [{key: 'intro', name: 'Intro', lengthBeats: 4}],
    tracks: [{name: 'Synthetic Track'}],
    confirm: true,
    dryRun: true,
  });
  const calls = [];
  const service = {
    async read(...args) { calls.push(['read', ...args]); throw new Error('dry-run must not read native state'); },
    async call(...args) { calls.push(['call', ...args]); throw new Error('dry-run must not dispatch'); },
  };

  const result = await tool.handler(service, input);

  assert.equal(result.success, true);
  assert.equal(result.state, 'BATCH_PLAN_VALIDATED');
  assert.equal(result.executed, false);
  assert.equal(result.nativePreflightPerformed, false);
  assert.equal(result.productionScope, 'new_tracks_and_launcher_sections');
  assert.ok(result.stepsPlanned >= 2);
  assert.deepEqual(calls, []);
});

test('bitwig_transport stop dry-run delegates only to the synthetic invoke adapter', async () => {
  const {tool, input} = parse('bitwig_transport', {action: 'stop', dryRun: true});
  const invokes = [];
  const result = await tool.handler({
    async invoke(...args) {
      invokes.push(args);
      return {success: true, verified: false, executed: false, state: 'DRY_RUN'};
    },
  }, input);

  assert.equal(result.state, 'DRY_RUN');
  assert.equal(result.executed, false);
  assert.equal(invokes.length, 1);
  assert.deepEqual(invokes[0].slice(0, 5), ['transport', 'stop', [], 'transport.isPlaying', false]);
  assert.equal(invokes[0][5].dryRun, true);
});

test('bitwig_invoke_action project guard matches one synthetic catalog row and dispatches one dry-run action', async () => {
  const action = {id: 'com.synthetic.action', name: 'Synthetic Action', menu: 'Synthetic Menu'};
  const commands = [];
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: {buildId: expectedScope.buildId, extensionInstanceId: expectedScope.extensionInstanceId},
    },
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'application.projectName': expectedScope.project,
        'project.getRootTrackGroup.exists': true,
        'transport.isPlaying': false,
        'transport.isArrangerRecordEnabled': false,
        'transport.isArrangerAutomationWriteEnabled': false,
        'transport.isClipLauncherAutomationWriteEnabled': false,
      };
      assert.ok(Object.hasOwn(values, path), `unexpected guard read ${path}`);
      return {success: true, verified: true, executed: false, value: values[path], observedRevision: 1, context: 'synthetic-context'};
    },
    async call(command) {
      commands.push(command);
      if (command.op === 'actions') return {success: true, verified: true, executed: false, data: [action]};
      return {success: true, verified: false, executed: false, state: 'DRY_RUN'};
    },
  };
  const {tool, input} = parse('bitwig_invoke_action', {
    actionId: action.id,
    confirm: true,
    dryRun: true,
    projectGuard: {
      expectedScope,
      expectedAction: {name: action.name, menu: action.menu},
      requireStopped: true,
    },
  });

  const result = await tool.handler(service, input);

  assert.equal(result.success, true);
  assert.equal(result.executed, false);
  assert.equal(result.projectGuardEvidence.catalogMetadataFreshlyMatched, true);
  assert.deepEqual(commands.map(command => command.op), ['actions', 'action']);
  assert.equal(commands[1].actionId, action.id);
  assert.equal(commands[1].dryRun, true);
  assert.equal(commands[1].preconditions.length, 7);
});

test('bitwig_import_launcher_file fails closed on a missing local source before any service access', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'full192-import-handler-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const sourcePath = resolve(directory, 'missing.mid');
  const serviceCalls = [];
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: {
        buildId: expectedScope.buildId,
        extensionInstanceId: expectedScope.extensionInstanceId,
        launcherFileImportVersion: 1,
      },
    },
    async read(...args) { serviceCalls.push(['read', ...args]); throw new Error('file rejection must precede service reads'); },
    async call(...args) { serviceCalls.push(['call', ...args]); throw new Error('file rejection must precede service dispatch'); },
  };
  const {tool, input} = parse('bitwig_import_launcher_file', {
    expectedScope,
    trackId: 'synthetic-track',
    expectedTrackName: 'Synthetic Track',
    sceneIndex: 0,
    source: {path: sourcePath, sha256: '0'.repeat(64)},
    expectedClipName: 'Synthetic Clip',
    confirm: true,
    dryRun: true,
  });

  const result = await tool.handler(service, input);

  assert.equal(result.success, false);
  assert.equal(result.executed, false);
  assert.equal(result.error.code, 'IMPORT_FILE_UNREADABLE');
  assert.deepEqual(serviceCalls, []);
});

test('bitwig_import_launcher_file validates an empty-slot target in a synthetic dry-run without import dispatch', async t => {
  const directory = await mkdtemp(join(process.cwd(), '.full192-import-dry-run-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const sourcePath = resolve(directory, 'one-note.mid');
  const bytes = midiFixture();
  await writeFile(sourcePath, bytes);
  const sourceSha256 = createHash('sha256').update(bytes).digest('hex');
  const {syntheticLauncherReceipt} = await import('./fixtures/launcher-inventory-protocol.mjs');
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      buildId: expectedScope.buildId,
      extensionInstanceId: expectedScope.extensionInstanceId,
      launcherFileImportVersion: 1,
    },
  };
  const calls = [], pages = [], reads = [];
  const service = {
    bridge,
    async track(target) {
      assert.deepEqual(target, {id: 'synthetic-track'});
      return {id: 'synthetic-track', name: 'Synthetic Track', handle: 'cursorTrack', isMaster: false};
    },
    async read(path) {
      reads.push(path);
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'application.projectName': expectedScope.project,
        'project.getRootTrackGroup.exists': true,
        'transport.isPlaying': false,
        'transport.isArrangerRecordEnabled': false,
        'transport.isArrangerAutomationWriteEnabled': false,
        'transport.isClipLauncherAutomationWriteEnabled': false,
      };
      assert.ok(Object.hasOwn(values, path), `unexpected synthetic read ${path}`);
      return {success: true, verified: true, executed: false, value: values[path], observedRevision: 1, context: 'synthetic-import-context'};
    },
    async page(path, value) {
      pages.push({path, value});
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'launcherWindow') {
        return syntheticLauncherReceipt(expectedScope, {
          kind: 'clips', trackPath: 'cursorTrack', trackId: 'synthetic-track',
          size: 16, count: 1, offset: 0, itemsIncluded: false, valueFreshness: 'stableGetters',
        });
      }
      if (command.op === 'launcherItems') {
        return syntheticLauncherReceipt(expectedScope, {
          kind: 'clips', trackPath: 'cursorTrack', trackId: 'synthetic-track',
          size: 16, count: 1, offset: 0, itemsIncluded: true, valueFreshness: 'stableGetters',
          items: [{sceneIndex: 0, name: 'Empty Slot', hasContent: false, isSelected: false,
            isPlaying: false, isPlaybackQueued: false, isRecording: false,
            isRecordingQueued: false, isStopQueued: false}],
        });
      }
      throw new Error(`unexpected import dry-run dispatch: ${command.op}`);
    },
  };
  const {tool, input} = parse('bitwig_import_launcher_file', {
    expectedScope,
    trackId: 'synthetic-track',
    expectedTrackName: 'Synthetic Track',
    sceneIndex: 0,
    source: {path: sourcePath, sha256: sourceSha256},
    expectedClipName: 'Synthetic Clip',
    confirm: true,
    dryRun: true,
  });

  const result = await tool.handler(service, input);

  assert.equal(result.success, true);
  assert.equal(result.verified, false);
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
  assert.equal(result.state, 'DRY_RUN');
  assert.equal(result.source.container.kind, 'midi');
  assert.equal(result.source.sha256, sourceSha256);
  assert.equal(result.nativeImportDispatched, false);
  assert.equal(result.preparationNavigationPerformed, true);
  assert.ok(reads.includes('transport.isPlaying'));
  assert.deepEqual(calls.map(command => command.op), ['launcherWindow', 'launcherItems', 'launcherWindow', 'launcherWindow', 'launcherWindow']);
  assert.ok(pages.length >= 2, 'the synthetic empty-slot inventory pages and restores its bank');
  assert.ok(pages.every(page => page.path === 'cursorTrack.clipLauncherSlotBank.scrollPosition' && page.value === 0));
});

test('bitwig_create_cue_marker dry-run forwards the exact create request once', async () => {
  const {tool, input} = parse('bitwig_create_cue_marker', {
    expectedScope,
    markerContext: 'synthetic-marker-context',
    transportContext: 'synthetic-transport-context',
    expectedPositionBeats: 16,
    confirm: true,
    acknowledgeNoAutomaticRollback: true,
    acknowledgeUnverifiedMarkerIdentity: true,
    dryRun: true,
  });
  const calls = [];
  const result = await tool.handler({
    async call(command) {
      calls.push(command);
      return {success: true, verified: false, executed: false, state: 'DRY_RUN'};
    },
  }, input);

  assert.equal(result.state, 'DRY_RUN');
  assert.equal(result.executed, false);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], {op: 'cueStructure', action: 'create', ...input});
});

test('bitwig_cue_markers verifies a synthetic complete marker window and sorts public metadata', async () => {
  const rows = [
    {index: 0, slot: 0, handle: 'markers.0', exists: true, name: 'Outro', position: 48},
    {index: 1, slot: 1, handle: 'markers.1', exists: true, name: 'Intro', position: 0},
    {index: 2, slot: 2, handle: 'markers.2', exists: false},
    {index: 3, slot: 3, handle: 'markers.3', exists: false},
  ];
  const calls = [];
  const {tool, input} = parse('bitwig_cue_markers', {request: {action: 'window'}});
  const result = await tool.handler({
    async call(command) {
      calls.push(command);
      return {
        success: true,
        verified: true,
        executed: false,
        actual: {complete: true, capacity: 4, totalCount: 2, offset: 0, items: rows},
      };
    },
  }, input);

  assert.equal(result.success, true);
  assert.equal(result.markerRowsVerified, true);
  assert.deepEqual(result.markerRows, [
    {name: 'Intro', positionBeats: 0},
    {name: 'Outro', positionBeats: 48},
  ]);
  assert.deepEqual(calls, [{op: 'cueMarkers', action: 'window'}]);
});

test('bitwig_transaction routes begin, status, commit, and rollback only to the synthetic journal adapter', async () => {
  const calls = [];
  const tx = {
    async begin(id) {
      calls.push(['begin', id]);
      return {id, state: 'OPEN'};
    },
    get(id) {
      calls.push(['status', id]);
      return {id, state: 'OPEN', changes: []};
    },
    async commit(id) {
      calls.push(['commit', id]);
      return {id, state: 'COMMITTED', verified: true};
    },
    async rollback(id) {
      calls.push(['rollback', id]);
      return {id, state: 'ROLLED_BACK', verified: true};
    },
  };
  const service = {tx};
  const {tool} = parse('bitwig_transaction', {action: 'begin'});

  const began = await tool.handler(service, {action: 'begin'});
  assert.match(began.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(began.state, 'OPEN');

  const id = began.id;
  assert.deepEqual(await tool.handler(service, {action: 'status', id}), {id, state: 'OPEN', changes: []});
  assert.deepEqual(await tool.handler(service, {action: 'commit', id}), {id, state: 'COMMITTED', verified: true});
  assert.deepEqual(await tool.handler(service, {action: 'rollback', id}), {id, state: 'ROLLED_BACK', verified: true});
  assert.deepEqual(calls, [['begin', id], ['status', id], ['commit', id], ['rollback', id]]);

  await assert.rejects(tool.handler(service, {action: 'status'}), error => error.code === 'INVALID_VALUE');
  assert.equal(calls.length, 4, 'missing transaction ID must not touch the journal adapter');
});

test('bitwig_transaction begin/status/commit/rollback pass through the registered MCP SDK call handler', async () => {
  const calls = [];
  const tx = {
    async begin(actualId) { calls.push(['begin', actualId]); return {success: true, verified: false, id: actualId, state: 'OPEN', changes: []}; },
    get(actualId) { calls.push(['status', actualId]); return {success: true, verified: false, id: actualId, state: 'OPEN', changes: []}; },
    async commit(actualId) { calls.push(['commit', actualId]); return {success: true, verified: true, id: actualId, state: 'COMMITTED'}; },
    async rollback(actualId) { calls.push(['rollback', actualId]); return {success: true, verified: true, id: actualId, state: 'ROLLED_BACK'}; },
  };
  const session = await connectOfflineMcpClient({tx});
  try {
    const began = await session.client.callTool({name: 'bitwig_transaction', arguments: {action: 'begin'}});
    assert.notEqual(began.isError, true);
    assert.equal(began.structuredContent.success, true);
    assert.match(began.structuredContent.id, /^[0-9a-f-]{36}$/i);
    const actualId = began.structuredContent.id;
    for (const action of ['status', 'commit', 'rollback']) {
      const response = await session.client.callTool({name: 'bitwig_transaction', arguments: {action, id: actualId}});
      assert.notEqual(response.isError, true, `${action} returned an MCP error`);
      assert.equal(response.structuredContent.success, true);
      assert.equal(response.structuredContent.id, actualId);
    }
    assert.deepEqual(calls, [['begin', actualId], ['status', actualId], ['commit', actualId], ['rollback', actualId]]);
  } finally {
    await session.close();
  }
});

test('positive workflow dry-run fixtures pass through their registered MCP SDK call handlers', async t => {
  await t.test('bitwig_batch', async () => {
    const {input} = parse('bitwig_batch', {
      expectedScope,
      steps: [{id: 'read', tool: 'bitwig_api_read', arguments: {path: 'transport.isPlaying'}}],
      confirm: true,
      dryRun: true,
    });
    const calls = [];
    const service = {
      async read(path) { calls.push(['read', path]); throw new Error('dry-run must not read native state'); },
      async call(command) { calls.push(['call', command]); throw new Error('dry-run must not dispatch'); },
    };

    const result = await callThroughOfflineMcp('bitwig_batch', input, service);

    assert.equal(result.success, true);
    assert.equal(result.state, 'BATCH_PLAN_VALIDATED');
    assert.equal(result.executed, false);
    assert.equal(result.nativePreflightPerformed, false);
    assert.equal(result.stepsPlanned, 1);
    assert.deepEqual(calls, []);
  });

  await t.test('bitwig_build_production', async () => {
    const {input} = parse('bitwig_build_production', {
      expectedScope,
      expectedSceneCount: 0,
      sections: [{key: 'intro', name: 'Intro', lengthBeats: 4}],
      tracks: [{name: 'Synthetic Track'}],
      confirm: true,
      dryRun: true,
    });
    const calls = [];
    const service = {
      async read(...args) { calls.push(['read', ...args]); throw new Error('dry-run must not read native state'); },
      async call(...args) { calls.push(['call', ...args]); throw new Error('dry-run must not dispatch'); },
    };

    const result = await callThroughOfflineMcp('bitwig_build_production', input, service);

    assert.equal(result.success, true);
    assert.equal(result.state, 'BATCH_PLAN_VALIDATED');
    assert.equal(result.executed, false);
    assert.equal(result.nativePreflightPerformed, false);
    assert.equal(result.productionScope, 'new_tracks_and_launcher_sections');
    assert.ok(result.stepsPlanned >= 2);
    assert.deepEqual(calls, []);
  });

  await t.test('bitwig_transport', async () => {
    const {input} = parse('bitwig_transport', {action: 'stop', dryRun: true});
    const invokes = [];
    const service = {
      async invoke(...args) {
        invokes.push(args);
        return {success: true, verified: false, executed: false, state: 'DRY_RUN'};
      },
    };

    const result = await callThroughOfflineMcp('bitwig_transport', input, service);

    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.executed, false);
    assert.equal(invokes.length, 1);
    assert.deepEqual(invokes[0].slice(0, 5), ['transport', 'stop', [], 'transport.isPlaying', false]);
    assert.equal(invokes[0][5].dryRun, true);
  });

  await t.test('bitwig_invoke_action', async () => {
    const action = {id: 'com.synthetic.action', name: 'Synthetic Action', menu: 'Synthetic Menu'};
    const commands = [];
    const service = {
      bridge: {
        connected: true,
        compatible: true,
        state: {buildId: expectedScope.buildId, extensionInstanceId: expectedScope.extensionInstanceId},
      },
      async read(path) {
        const values = {
          'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
          'application.projectName': expectedScope.project,
          'project.getRootTrackGroup.exists': true,
          'transport.isPlaying': false,
          'transport.isArrangerRecordEnabled': false,
          'transport.isArrangerAutomationWriteEnabled': false,
          'transport.isClipLauncherAutomationWriteEnabled': false,
        };
        assert.ok(Object.hasOwn(values, path), `unexpected guard read ${path}`);
        return {success: true, verified: true, executed: false, value: values[path], observedRevision: 1, context: 'synthetic-context'};
      },
      async call(command) {
        commands.push(command);
        if (command.op === 'actions') return {success: true, verified: true, executed: false, data: [action]};
        return {success: true, verified: false, executed: false, state: 'DRY_RUN'};
      },
    };
    const {input} = parse('bitwig_invoke_action', {
      actionId: action.id,
      confirm: true,
      dryRun: true,
      projectGuard: {
        expectedScope,
        expectedAction: {name: action.name, menu: action.menu},
        requireStopped: true,
      },
    });

    const result = await callThroughOfflineMcp('bitwig_invoke_action', input, service);

    assert.equal(result.success, true);
    assert.equal(result.executed, false);
    assert.equal(result.projectGuardEvidence.catalogMetadataFreshlyMatched, true);
    assert.deepEqual(commands.map(command => command.op), ['actions', 'action']);
    assert.equal(commands[1].actionId, action.id);
    assert.equal(commands[1].dryRun, true);
    assert.equal(commands[1].preconditions.length, 7);
  });

  await t.test('bitwig_import_launcher_file', async t => {
    const directory = await mkdtemp(join(process.cwd(), '.full192-import-sdk-dry-run-'));
    t.after(() => rm(directory, {recursive: true, force: true}));
    const sourcePath = resolve(directory, 'one-note.mid');
    const bytes = midiFixture();
    await writeFile(sourcePath, bytes);
    const sourceSha256 = createHash('sha256').update(bytes).digest('hex');
    const {syntheticLauncherReceipt} = await import('./fixtures/launcher-inventory-protocol.mjs');
    const bridge = {
      connected: true,
      compatible: true,
      state: {
        buildId: expectedScope.buildId,
        extensionInstanceId: expectedScope.extensionInstanceId,
        launcherFileImportVersion: 1,
      },
    };
    const calls = [], pages = [], reads = [];
    const service = {
      bridge,
      async track(target) {
        assert.deepEqual(target, {id: 'synthetic-track'});
        return {id: 'synthetic-track', name: 'Synthetic Track', handle: 'cursorTrack', isMaster: false};
      },
      async read(path) {
        reads.push(path);
        const values = {
          'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
          'application.projectName': expectedScope.project,
          'project.getRootTrackGroup.exists': true,
          'transport.isPlaying': false,
          'transport.isArrangerRecordEnabled': false,
          'transport.isArrangerAutomationWriteEnabled': false,
          'transport.isClipLauncherAutomationWriteEnabled': false,
        };
        assert.ok(Object.hasOwn(values, path), `unexpected synthetic read ${path}`);
        return {success: true, verified: true, executed: false, value: values[path], observedRevision: 1, context: 'synthetic-import-context'};
      },
      async page(path, value) {
        pages.push({path, value});
      },
      async call(command) {
        calls.push(structuredClone(command));
        if (command.op === 'launcherWindow') {
          return syntheticLauncherReceipt(expectedScope, {
            kind: 'clips', trackPath: 'cursorTrack', trackId: 'synthetic-track',
            size: 16, count: 1, offset: 0, itemsIncluded: false, valueFreshness: 'stableGetters',
          });
        }
        if (command.op === 'launcherItems') {
          return syntheticLauncherReceipt(expectedScope, {
            kind: 'clips', trackPath: 'cursorTrack', trackId: 'synthetic-track',
            size: 16, count: 1, offset: 0, itemsIncluded: true, valueFreshness: 'stableGetters',
            items: [{sceneIndex: 0, name: 'Empty Slot', hasContent: false, isSelected: false,
              isPlaying: false, isPlaybackQueued: false, isRecording: false,
              isRecordingQueued: false, isStopQueued: false}],
          });
        }
        throw new Error(`unexpected import dry-run dispatch: ${command.op}`);
      },
    };
    const {input} = parse('bitwig_import_launcher_file', {
      expectedScope,
      trackId: 'synthetic-track',
      expectedTrackName: 'Synthetic Track',
      sceneIndex: 0,
      source: {path: sourcePath, sha256: sourceSha256},
      expectedClipName: 'Synthetic Clip',
      confirm: true,
      dryRun: true,
    });

    const result = await callThroughOfflineMcp('bitwig_import_launcher_file', input, service);

    assert.equal(result.success, true);
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.source.container.kind, 'midi');
    assert.equal(result.source.sha256, sourceSha256);
    assert.equal(result.nativeImportDispatched, false);
    assert.equal(result.preparationNavigationPerformed, true);
    assert.ok(reads.includes('transport.isPlaying'));
    assert.deepEqual(calls.map(command => command.op), ['launcherWindow', 'launcherItems', 'launcherWindow', 'launcherWindow', 'launcherWindow']);
    assert.ok(pages.length >= 2, 'the synthetic empty-slot inventory pages and restores its bank');
    assert.ok(pages.every(page => page.path === 'cursorTrack.clipLauncherSlotBank.scrollPosition' && page.value === 0));
  });

  await t.test('bitwig_create_cue_marker', async () => {
    const {input} = parse('bitwig_create_cue_marker', {
      expectedScope,
      markerContext: 'synthetic-marker-context',
      transportContext: 'synthetic-transport-context',
      expectedPositionBeats: 16,
      confirm: true,
      acknowledgeNoAutomaticRollback: true,
      acknowledgeUnverifiedMarkerIdentity: true,
      dryRun: true,
    });
    const calls = [];
    const service = {
      async call(command) {
        calls.push(command);
        return {success: true, verified: false, executed: false, state: 'DRY_RUN'};
      },
    };

    const result = await callThroughOfflineMcp('bitwig_create_cue_marker', input, service);

    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.executed, false);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], {op: 'cueStructure', action: 'create', ...input});
  });

  await t.test('bitwig_cue_markers', async () => {
    const rows = [
      {index: 0, slot: 0, handle: 'markers.0', exists: true, name: 'Outro', position: 48},
      {index: 1, slot: 1, handle: 'markers.1', exists: true, name: 'Intro', position: 0},
      {index: 2, slot: 2, handle: 'markers.2', exists: false},
      {index: 3, slot: 3, handle: 'markers.3', exists: false},
    ];
    const calls = [];
    const {input} = parse('bitwig_cue_markers', {request: {action: 'window'}});
    const service = {
      async call(command) {
        calls.push(command);
        return {
          success: true,
          verified: true,
          executed: false,
          actual: {complete: true, capacity: 4, totalCount: 2, offset: 0, items: rows},
        };
      },
    };

    const result = await callThroughOfflineMcp('bitwig_cue_markers', input, service);

    assert.equal(result.success, true);
    assert.equal(result.markerRowsVerified, true);
    assert.deepEqual(result.markerRows, [
      {name: 'Intro', positionBeats: 0},
      {name: 'Outro', positionBeats: 48},
    ]);
    assert.deepEqual(calls, [{op: 'cueMarkers', action: 'window'}]);
  });
});
