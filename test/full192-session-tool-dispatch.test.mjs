import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const scope = {
  project: 'Offline Session Test',
  projectRootId: '00000000-0000-4000-8000-000000000010',
  extensionInstanceId: '00000000-0000-4000-8000-000000000011',
  buildId: 'a'.repeat(64),
};
const context = 'offline-session-handler-context';

const cases = [
  {
    tool: 'bitwig_get_session_snapshot',
    input: {},
    expected: parsed => ({
      op: 'sessionSnapshot', path: parsed.prefix, offset: parsed.offset, limit: parsed.limit,
    }),
  },
  {
    tool: 'bitwig_list_actions',
    input: {},
    expected: () => ({ op: 'actions' }),
  },
  {
    tool: 'bitwig_get_workspace_state',
    input: {},
    expected: parsed => ({ op: 'workspaceUi', action: 'state', ...parsed }),
  },
  {
    tool: 'bitwig_set_workspace_view',
    input: {
      expectedScope: scope,
      context,
      target: {
        area: 'arranger',
        property: 'areCueMarkersVisible',
        value: true,
        expectedCurrent: false,
      },
      confirm: true,
    },
    expected: parsed => ({ op: 'workspaceUi', action: 'set', ...parsed }),
  },
  {
    tool: 'bitwig_nudge_transport',
    input: { request: { action: 'state' } },
    expected: parsed => ({ op: 'transportNavigation', ...parsed.request }),
  },
  {
    tool: 'bitwig_tap_tempo',
    input: { request: { action: 'state' } },
    expected: parsed => ({ op: 'transportNavigation', ...parsed.request }),
  },
  {
    tool: 'bitwig_transport_automation',
    input: { request: { action: 'state' } },
    expected: parsed => ({ op: 'transportAutomation', ...parsed.request }),
  },
  {
    tool: 'bitwig_transport_automation',
    input: {
      request: {
        action: 'launcherWrite',
        value: true,
        expectedCurrent: false,
        context,
        confirm: true,
        allowWhilePlaying: false,
        dryRun: true,
      },
    },
    expected: parsed => ({ op: 'transportAutomation', ...parsed.request }),
  },
  {
    tool: 'bitwig_restart_transport',
    input: { request: { action: 'state' } },
    expected: parsed => ({ op: 'transportRestart', ...parsed.request }),
  },
  {
    tool: 'bitwig_continue_transport',
    input: { request: { action: 'state' } },
    expected: parsed => ({ op: 'transportContinue', ...parsed.request }),
  },
  {
    tool: 'bitwig_launch_cue_marker',
    input: { request: { action: 'state' } },
    expected: parsed => ({ op: 'cueLaunch', ...parsed.request }),
  },
  {
    tool: 'bitwig_delete_cue_marker',
    input: {
      expectedScope: scope,
      markerContext: context,
      transportContext: context,
      expectedPositionBeats: 16,
      confirm: true,
      acknowledgeNoAutomaticRollback: true,
      acknowledgeUnverifiedMarkerIdentity: true,
      index: 0,
      expectedName: 'Intro',
      expectedMarkerPositionBeats: 0,
    },
    expected: parsed => ({ op: 'cueStructure', action: 'delete', ...parsed }),
  },
];

for (const scenario of cases) {
  test(scenario.tool + ' validates and dispatches its declared session command once', async () => {
    const definition = byName.get(scenario.tool);
    assert.ok(definition, scenario.tool + ' is registered');
    const input = z.object(definition.schema).parse(scenario.input);
    const calls = [];
    const service = {
      call: async command => {
        calls.push(structuredClone(command));
        return { success: true, verified: false, executed: false, executionUnknown: false, marker: 'offline-only' };
      },
    };

    const result = await definition.handler(service, input);

    assert.deepEqual(calls, [scenario.expected(input)]);
    assert.equal(result.marker, 'offline-only');
  });
}

test('session tool cases pass through the registered MCP SDK call handler', async () => {
  const calls = [];
  const session = await connectOfflineMcpClient({
    async call(command) {
      calls.push(structuredClone(command));
      return {success: true, verified: false, executed: false, executionUnknown: false, offline: true};
    },
  });
  try {
    for (const scenario of cases) {
      const definition = byName.get(scenario.tool);
      const parsed = z.object(definition.schema).parse(scenario.input);
      const response = await session.client.callTool({name: scenario.tool, arguments: scenario.input});
      assert.notEqual(response.isError, true, `${scenario.tool} returned an MCP error`);
      assert.equal(response.structuredContent.success, true, `${scenario.tool} lost its synthetic receipt`);
      assert.deepEqual(calls.at(-1), scenario.expected(parsed), `${scenario.tool} changed its command`);
    }
    assert.equal(calls.length, cases.length);
  } finally {
    await session.close();
  }
});

test('bitwig_tap_tempo quarantines createService after an uncertain tap and blocks a follow-up', async () => {
  const definition = byName.get('bitwig_tap_tempo');
  assert.ok(definition);
  const input = z.object(definition.schema).strict().parse({
    request: {
      action: 'tap',
      context,
      confirm: true,
      acknowledgeUnverifiedTempo: true,
      dryRun: false,
    },
  });
  const unknownReceipt = {
    success: false,
    verified: false,
    executed: null,
    executionUnknown: true,
    noAutomaticRetry: true,
    state: 'EXECUTION_UNKNOWN',
  };
  const calls = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      projectName: scope.project,
      extensionInstanceId: scope.extensionInstanceId,
      buildId: scope.buildId,
    },
    async call(command) {
      calls.push(structuredClone(command));
      return unknownReceipt;
    },
  };
  const service = createService(bridge);

  const result = await definition.handler(service, input);

  assert.deepEqual(calls, [{ op: 'transportNavigation', ...input.request }]);
  assert.equal(calls.length, 1);
  assert.strictEqual(result, unknownReceipt);
  assert.equal(result.executed, null);
  assert.equal(result.executionUnknown, true);
  assert.equal(service.nativeSafety.status.quarantined, true);

  await assert.rejects(definition.handler(service, input), error => error.code === 'NATIVE_SCOPE_QUARANTINED');
  assert.equal(calls.length, 1);
});

test('bitwig_nudge_transport quarantines createService after an uncertain nudge and blocks a follow-up', async () => {
  const definition = byName.get('bitwig_nudge_transport');
  assert.ok(definition);
  const input = z.object(definition.schema).strict().parse({
    request: {
      action: 'nudge',
      deltaBeats: 4,
      expectedCurrent: 8,
      context,
      confirm: true,
      dryRun: false,
    },
  });
  const unknownReceipt = {
    success: false,
    verified: false,
    executed: null,
    executionUnknown: true,
    noAutomaticRetry: true,
    state: 'EXECUTION_UNKNOWN',
  };
  const calls = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      projectName: scope.project,
      extensionInstanceId: scope.extensionInstanceId,
      buildId: scope.buildId,
    },
    async call(command) {
      calls.push(structuredClone(command));
      return unknownReceipt;
    },
  };
  const service = createService(bridge);

  const result = await definition.handler(service, input);

  assert.deepEqual(calls, [{ op: 'transportNavigation', ...input.request }]);
  assert.equal(calls.length, 1);
  assert.strictEqual(result, unknownReceipt);
  assert.equal(result.executed, null);
  assert.equal(result.executionUnknown, true);
  assert.equal(service.nativeSafety.status.quarantined, true);

  await assert.rejects(definition.handler(service, input), error => error.code === 'NATIVE_SCOPE_QUARANTINED');
  assert.equal(calls.length, 1);
});

test('bitwig_delete_cue_marker preserves explicit dry-run in its exact command', async () => {
  const definition = byName.get('bitwig_delete_cue_marker');
  assert.ok(definition);
  const input = z.object(definition.schema).strict().parse({
    expectedScope: scope,
    markerContext: context,
    transportContext: context,
    expectedPositionBeats: 16,
    confirm: true,
    acknowledgeNoAutomaticRollback: true,
    acknowledgeUnverifiedMarkerIdentity: true,
    index: 0,
    expectedName: 'Intro',
    expectedMarkerPositionBeats: 0,
    dryRun: true,
  });
  const calls = [];
  const service = {
    call: async command => {
      calls.push(structuredClone(command));
      return { success: true, verified: false, executed: false, executionUnknown: false, marker: 'offline-only' };
    },
  };

  const result = await definition.handler(service, input);

  assert.deepEqual(calls, [{ op: 'cueStructure', action: 'delete', ...input }]);
  assert.equal(calls[0].dryRun, true);
  assert.equal(result.marker, 'offline-only');
});

test('bitwig_search_tools returns a paged local registry result without requiring a service', async () => {
  const definition = byName.get('bitwig_search_tools');
  assert.ok(definition);
  const input = z.object(definition.schema).parse({
    query: 'bitwig_list_track_tree',
    offset: 0,
    limit: 4,
  });

  const result = await definition.handler(undefined, input);

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.verificationScope, 'local_registered_tool_metadata_only');
  assert.equal(result.dawConnectionVerified, false);
  assert.equal(result.toolRuntimeBehaviorVerified, false);
  assert.equal(result.total, 1);
  assert.equal(result.tools[0].name, 'bitwig_list_track_tree');
  assert.ok(result.tools[0].inputSchema.properties);
});
