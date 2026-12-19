import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const scope = {
  project: 'Offline Browser Test',
  projectRootId: 'offline-root',
  buildId: 'a'.repeat(64),
  extensionInstanceId: '00000000-0000-4000-8000-000000000001',
};

const context = 'offline-browser-context';
const browserHandlerCases = [
  {
    tool: 'bitwig_device_presets',
    input: { request: { action: 'state' } },
    command: { op: 'devicePresets', action: 'state' },
  },
  {
    tool: 'bitwig_browser_control',
    input: { request: { action: 'state' } },
    command: { op: 'browserControl', action: 'state' },
  },
  {
    tool: 'bitwig_select_browser_filter_wildcard',
    input: {
      column: 'category', context, confirm: true, expectedName: '*',
      expectedCurrent: false, allowUnverifiedAudition: true, dryRun: true,
    },
    command: {
      op: 'browserFilters', action: 'wildcard', column: 'category', context,
      confirm: true, expectedName: '*', expectedCurrent: false,
      allowUnverifiedAudition: true, dryRun: true,
    },
  },
  {
    tool: 'bitwig_scroll_browser_filter_window',
    input: {
      column: 'category', context, confirm: true, expectedCurrent: 0,
      offset: 16, acknowledgeWindowRetarget: true, dryRun: true,
    },
    command: {
      op: 'browserFilters', action: 'scroll', column: 'category', context,
      confirm: true, expectedCurrent: 0, offset: 16,
      acknowledgeWindowRetarget: true, dryRun: true,
    },
  },
  {
    tool: 'bitwig_get_browser_result_window',
    input: { scope: 'session' },
    command: { op: 'browserResults', action: 'window', scope: 'session' },
  },
  {
    tool: 'bitwig_select_browser_result',
    input: {
      context, confirm: true, dryRun: true, index: 3, expectedName: 'Observed Synth',
      allowUnverifiedAudition: true, expectedCurrent: false,
    },
    command: {
      op: 'browserResults', action: 'select', context, confirm: true,
      dryRun: true, index: 3, expectedName: 'Observed Synth',
      allowUnverifiedAudition: true, expectedCurrent: false,
    },
  },
  {
    tool: 'bitwig_navigate_browser_results',
    input: {
      context, confirm: true, dryRun: true, index: 4, expectedName: 'Observed Bass',
      allowUnverifiedAudition: true, direction: 'next',
    },
    command: {
      op: 'browserResults', action: 'navigate', context, confirm: true,
      dryRun: true, index: 4, expectedName: 'Observed Bass',
      allowUnverifiedAudition: true, direction: 'next',
    },
  },
  {
    tool: 'bitwig_scroll_browser_result_window',
    input: {
      context, confirm: true, dryRun: true, expectedCurrent: 0,
      offset: 32, acknowledgeWindowRetarget: true,
    },
    command: {
      op: 'browserResults', action: 'scroll', context, confirm: true,
      dryRun: true, expectedCurrent: 0, offset: 32,
      acknowledgeWindowRetarget: true,
    },
  },
  {
    tool: 'bitwig_cancel_browser',
    input: {
      context, confirm: true, dryRun: true, acknowledgeBrowserCancellation: true,
    },
    command: {
      op: 'browserResults', action: 'cancel', context, confirm: true,
      dryRun: true, acknowledgeBrowserCancellation: true,
    },
  },
  {
    tool: 'bitwig_get_browser_device_commit_state',
    input: {},
    command: { op: 'browserDeviceCommit', action: 'state' },
  },
  {
    tool: 'bitwig_commit_browser_device',
    input: {
      context, expectedSelectedResultName: 'Observed Device',
      expectedDeviceName: 'Loaded Device', confirm: true, dryRun: true,
      acknowledgeCommitNoRollback: true, allowUnverifiedAudibleImpact: true,
    },
    command: {
      op: 'browserDeviceCommit', action: 'commit', context,
      expectedSelectedResultName: 'Observed Device', expectedDeviceName: 'Loaded Device',
      confirm: true, dryRun: true, acknowledgeCommitNoRollback: true,
      allowUnverifiedAudibleImpact: true,
    },
  },
  {
    tool: 'bitwig_open_cursor_device_browser',
    input: {
      context, confirm: true, dryRun: true, placement: 'before',
      acknowledgeBrowserTarget: true, allowUnverifiedAudibleImpact: true,
    },
    command: {
      op: 'cursorDeviceControls', action: 'browse', context, confirm: true,
      dryRun: true, placement: 'before', acknowledgeBrowserTarget: true,
      allowUnverifiedAudibleImpact: true,
    },
  },
  {
    tool: 'bitwig_launcher_clip_browser',
    input: {
      request: {
        action: 'state', expectedScope: scope, trackPath: 'tracks.0',
        expectedTrackId: 'track-1', sceneIndex: 2,
      },
    },
    command: {
      op: 'launcherClipBrowser', action: 'state', expectedScope: scope,
      trackPath: 'tracks.0', expectedTrackId: 'track-1', sceneIndex: 2,
    },
  },
  {
    tool: 'bitwig_track_device_browser',
    input: { request: { action: 'state', expectedTrackId: 'track-1' } },
    command: { op: 'trackChainBrowser', action: 'state', expectedTrackId: 'track-1' },
  },
];

for (const scenario of browserHandlerCases) {
  test(`${scenario.tool} validates and dispatches its browser contract once`, async () => {
    const definition = definitions.find(({ name }) => name === scenario.tool);
    assert.ok(definition, `missing definition: ${scenario.tool}`);

    const args = z.object(definition.schema).parse(scenario.input);
    const receipt = { success: true, verified: true, executed: false, offline: true };
    const calls = [];
    const service = {
      browserBinding: { trackId: 'preserve-me', revision: 7 },
      async call(command) {
        calls.push(command);
        return receipt;
      },
    };

    const result = await definition.handler(service, args);

    assert.deepEqual(calls, [scenario.command]);
    assert.equal(result, receipt);
    assert.deepEqual(service.browserBinding, { trackId: 'preserve-me', revision: 7 });
  });
}

test('browser family cases pass through the registered MCP SDK call handler', async () => {
  const calls = [];
  const receipt = { success: true, verified: true, executed: false, offline: true };
  const session = await connectOfflineMcpClient({
    browserBinding: { trackId: 'preserve-me', revision: 7 },
    async call(command) { calls.push(command); return receipt; },
  });
  try {
    for (const scenario of browserHandlerCases) {
      const response = await session.client.callTool({name: scenario.tool, arguments: scenario.input});
      assert.notEqual(response.isError, true, `${scenario.tool} returned an MCP error`);
      assert.equal(response.structuredContent.success, true, `${scenario.tool} did not return the synthetic success receipt`);
      assert.deepEqual(calls.at(-1), scenario.command, `${scenario.tool} changed its dispatched command`);
    }
    assert.equal(calls.length, browserHandlerCases.length);
  } finally {
    await session.close();
  }
});

test('browser device commit unknown receipt blocks a repeated commit through the service adapter', async () => {
  const scenario = browserHandlerCases.find(({ tool }) => tool === 'bitwig_commit_browser_device');
  const definition = definitions.find(({ name }) => name === scenario.tool);
  const args = z.object(definition.schema).parse(scenario.input);
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      buildId: 'c'.repeat(64),
      extensionInstanceId: '00000000-0000-4000-8000-000000000044',
    },
    async call(command) {
      commands.push(structuredClone(command));
      return {
        success: false,
        verified: false,
        executed: null,
        executionUnknown: true,
        state: 'EXECUTION_UNKNOWN',
      };
    },
  };
  const service = createService(bridge);

  const first = await definition.handler(service, args);

  assert.deepEqual(commands, [scenario.command]);
  assert.equal(first.executionUnknown, true);
  assert.equal(first.executed, null);
  assert.equal(service.nativeSafety.status.quarantined, true);
  await assert.rejects(
    definition.handler(service, args),
    error => error.code === 'NATIVE_SCOPE_QUARANTINED',
  );
  assert.equal(commands.length, 1);
});

test('bitwig_get_browser_result_window routes the results scope through its registered handler', async () => {
  const definition = definitions.find(({ name }) => name === 'bitwig_get_browser_result_window');
  assert.ok(definition, 'missing definition: bitwig_get_browser_result_window');
  const args = z.object(definition.schema).parse({ scope: 'results' });
  const receipt = { success: true, verified: false, executed: false, state: 'SYNTHETIC_RESULTS_WINDOW' };
  const calls = [];
  const result = await definition.handler({
    async call(command) {
      calls.push(command);
      return receipt;
    },
  }, args);

  assert.deepEqual(calls, [{ op: 'browserResults', action: 'window', scope: 'results' }]);
  assert.equal(result, receipt);
});

test('browser_open refuses to adopt a browser session that was already open', async () => {
  const definition = definitions.find(({ name }) => name === 'bitwig_browser_open');
  const args = z.object(definition.schema).parse({ track: { id: 'track-1' } });
  let focusCalls = 0;
  let invokeCalls = 0;
  const service = {
    read: async () => ({ value: true, observedRevision: 12 }),
    focusTrack: async () => { focusCalls += 1; return { id: 'track-1' }; },
    invoke: async () => { invokeCalls += 1; return { verified: true }; },
  };

  await assert.rejects(
    definition.handler(service, args),
    error => error.code === 'BROWSER_ALREADY_OPEN',
  );
  assert.equal(focusCalls, 0);
  assert.equal(invokeCalls, 0);
});

test('browser_open binds only a verified session opened by its own dispatch', async () => {
  const definition = definitions.find(({ name }) => name === 'bitwig_browser_open');
  const args = z.object(definition.schema).parse({ track: { id: 'track-1' } });
  const reads = [];
  const invokes = [];
  const service = {
    read: async path => {
      reads.push(path);
      return { value: path === 'popupBrowser.exists' && reads.length > 1, observedRevision: 13 };
    },
    focusTrack: async target => ({ id: target.id }),
    invoke: async (...command) => {
      invokes.push(command);
      return { success: true, verified: true, executed: true };
    },
  };

  const result = await definition.handler(service, args);

  assert.equal(result.verified, true);
  assert.equal(invokes.length, 1);
  assert.equal(invokes[0][0], 'cursorTrack.endOfDeviceChainInsertionPoint');
  assert.equal(invokes[0][1], 'browse');
  assert.deepEqual(service.browserBinding, { trackId: 'track-1', revision: 13 });
});

test('bitwig_browser_open dry-run success passes through the registered MCP SDK client', async () => {
  const definition = definitions.find(({ name }) => name === 'bitwig_browser_open');
  const args = z.object(definition.schema).parse({ track: { id: 'track-1' }, dryRun: true });
  const reads = [];
  const focuses = [];
  const invokes = [];
  const service = {
    browserBinding: null,
    async read(path) { reads.push(path); return { value: false, observedRevision: 13 }; },
    async focusTrack(target) { focuses.push(structuredClone(target)); return { id: 'track-1' }; },
    async invoke(...command) {
      invokes.push(structuredClone(command));
      return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
    },
  };
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({ name: 'bitwig_browser_open', arguments: args });
    assert.equal(response.isError, false);
    assert.equal(response.structuredContent.state, 'DRY_RUN');
    assert.equal(response.structuredContent.executed, false);
    assert.deepEqual(reads, ['popupBrowser.exists']);
    assert.deepEqual(focuses, [{ id: 'track-1', nameMatch: 'exact' }]);
    assert.equal(invokes.length, 1);
    assert.deepEqual(invokes[0].slice(0, 5), [
      'cursorTrack.endOfDeviceChainInsertionPoint', 'browse', [], 'popupBrowser.exists', true,
    ]);
    assert.deepEqual(invokes[0][5], args);
    assert.equal(service.browserBinding, null);
    assert.equal(service.bridge.connected, false);
  } finally {
    await session.close();
  }
});

test('browser_search returns only matching names from a stable paged session', async () => {
  const definition = definitions.find(({ name }) => name === 'bitwig_browser_search');
  const args = z.object(definition.schema).parse({ query: 'synth', offset: 0, limit: 3 });
  let currentPage = 0;
  const pageChanges = [];
  const names = ['Kick Synth', 'Pad', 'SYNTH Bass'];
  const service = {
    async page(path, offset) {
      assert.equal(path, 'browserResults.scrollPosition');
      currentPage = offset;
      pageChanges.push(offset);
    },
    async read(path) {
      if (path === 'popupBrowser.exists') return { value: true, observedRevision: 9 };
      if (path === 'browserResults.itemCount') return { value: 3, observedRevision: 9 };
      if (path === 'browserResults.scrollPosition') return { value: currentPage, observedRevision: 9 };
      const nameMatch = /^browserResults\.(\d+)\.name$/.exec(path);
      if (nameMatch) return { value: names[Number(nameMatch[1])], observedRevision: 9 };
      throw new Error(`unexpected browser read: ${path}`);
    },
  };

  const result = await definition.handler(service, args);

  assert.equal(result.success, true);
  assert.equal(result.requestedRangeComplete, true);
  assert.equal(result.complete, true);
  assert.deepEqual(result.results, [
    { index: 0, name: 'Kick Synth' },
    { index: 2, name: 'SYNTH Bass' },
  ]);
  assert.deepEqual(pageChanges, [0]);
});

test('bitwig_browser_search success passes through the registered MCP SDK client', async () => {
  const definition = definitions.find(({ name }) => name === 'bitwig_browser_search');
  const args = z.object(definition.schema).parse({ query: 'synth', offset: 0, limit: 3 });
  let currentPage = 0;
  const pageChanges = [];
  const reads = [];
  const names = ['Kick Synth', 'Pad', 'SYNTH Bass'];
  const service = {
    async page(path, offset) {
      assert.equal(path, 'browserResults.scrollPosition');
      currentPage = offset;
      pageChanges.push(offset);
    },
    async read(path) {
      reads.push(path);
      if (path === 'popupBrowser.exists') return { value: true, observedRevision: 9 };
      if (path === 'browserResults.itemCount') return { value: 3, observedRevision: 9 };
      if (path === 'browserResults.scrollPosition') return { value: currentPage, observedRevision: 9 };
      const nameMatch = /^browserResults\.(\d+)\.name$/.exec(path);
      if (nameMatch) return { value: names[Number(nameMatch[1])], observedRevision: 9 };
      throw new Error(`unexpected browser read: ${path}`);
    },
  };
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({ name: 'bitwig_browser_search', arguments: args });
    assert.equal(response.isError, false);
    const result = response.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.requestedRangeComplete, true);
    assert.equal(result.complete, true);
    assert.deepEqual(result.results, [
      { index: 0, name: 'Kick Synth' },
      { index: 2, name: 'SYNTH Bass' },
    ]);
    assert.deepEqual(pageChanges, [0]);
    assert.ok(reads.includes('browserResults.0.name'));
    assert.ok(reads.includes('browserResults.1.name'));
    assert.ok(reads.includes('browserResults.2.name'));
    assert.equal(service.bridge.connected, false);
  } finally {
    await session.close();
  }
});

test('browser_search resumes a nonzero global offset inside the correct result bank', async () => {
  const definition = definitions.find(({ name }) => name === 'bitwig_browser_search');
  const args = z.object(definition.schema).parse({ query: 'synth', offset: 33, limit: 1 });
  let currentPage = 0;
  const pageChanges = [];
  const nameReads = [];
  const service = {
    async page(path, offset) {
      assert.equal(path, 'browserResults.scrollPosition');
      currentPage = offset;
      pageChanges.push(offset);
    },
    async read(path) {
      if (path === 'popupBrowser.exists') return { value: true, observedRevision: 9 };
      if (path === 'browserResults.itemCount') return { value: 40, observedRevision: 9 };
      if (path === 'browserResults.scrollPosition') return { value: currentPage, observedRevision: 9 };
      const nameMatch = /^browserResults\.(\d+)\.name$/.exec(path);
      if (nameMatch) {
        nameReads.push(Number(nameMatch[1]));
        return { value: nameMatch[1] === '1' ? 'Synth at global index 33' : 'Unexpected bank item', observedRevision: 9 };
      }
      throw new Error(`unexpected browser read: ${path}`);
    },
  };

  const result = await definition.handler(service, args);

  assert.deepEqual(pageChanges, [32]);
  assert.deepEqual(nameReads, [1]);
  assert.deepEqual(result.results, [{ index: 33, name: 'Synth at global index 33' }]);
  assert.deepEqual(result.requestedRange, { offset: 33, limit: 1, endExclusive: 34 });
  assert.deepEqual(result.inspectedRange, { offset: 33, endExclusive: 34 });
  assert.equal(result.requestedRangeComplete, true);
  assert.equal(result.completeIndexCoverage, false);
  assert.equal(result.complete, false);
  assert.equal(result.nextOffset, 34);
});

test('browser_search rejects a closed browser before paging results', async () => {
  const definition = definitions.find(({ name }) => name === 'bitwig_browser_search');
  const args = z.object(definition.schema).parse({ query: 'synth' });
  let pageCalls = 0;
  const service = {
    read: async () => ({ value: false, observedRevision: 3 }),
    page: async () => { pageCalls += 1; },
  };

  await assert.rejects(
    definition.handler(service, args),
    error => error.code === 'BROWSER_NOT_OPEN',
  );
  assert.equal(pageCalls, 0);
});

test('launcher clip browser clears stale device-browser binding after unknown open', async () => {
  const definition = definitions.find(({ name }) => name === 'bitwig_launcher_clip_browser');
  const args = z.object(definition.schema).parse({
    request: {
      action: 'open', expectedScope: scope, trackPath: 'tracks.0', expectedTrackId: 'track-1',
      sceneIndex: 2, context: 'b'.repeat(64), confirm: true,
      allowUnverifiedAudibleImpact: true, acknowledgeNoAutomaticRollback: true,
      acknowledgeBrowserTarget: true,
    },
  });
  const calls = [];
  const service = {
    browserBinding: { trackId: 'track-1', revision: 10 },
    call: async command => { calls.push(command); return { executed: null, executionUnknown: true }; },
  };

  const result = await definition.handler(service, args);

  assert.equal(result.executionUnknown, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].op, 'launcherClipBrowser');
  assert.equal(service.browserBinding, null);
});

test('track device browser clears stale device-browser binding after unknown commit', async () => {
  const definition = definitions.find(({ name }) => name === 'bitwig_track_device_browser');
  const args = z.object(definition.schema).parse({
    request: {
      action: 'commit', expectedTrackId: 'track-1', expectedScope: scope,
      context: 'b'.repeat(64), confirm: true, allowUnverifiedAudibleImpact: true,
      acknowledgeNoAutomaticRollback: true, expectedSelectedResultName: 'Observed Device',
      expectedDeviceName: 'Expected Device',
    },
  });
  const calls = [];
  const service = {
    browserBinding: { trackId: 'track-1', revision: 11 },
    call: async command => { calls.push(command); return { executed: null, executionUnknown: true }; },
  };

  const result = await definition.handler(service, args);

  assert.equal(result.executionUnknown, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].op, 'trackChainBrowser');
  assert.equal(calls[0].action, 'commit');
  assert.equal(service.browserBinding, null);
});
