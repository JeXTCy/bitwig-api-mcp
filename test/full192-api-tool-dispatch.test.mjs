import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const cases = [
  {
    tool: 'bitwig_api_list_handles',
    input: { prefix: 'application.' },
    expected: parsed => ({ op: 'handles', path: parsed.prefix }),
  },
  {
    tool: 'bitwig_api_inspect',
    input: { path: 'application' },
    expected: parsed => ({ op: 'inspect', ...parsed }),
  },
  {
    tool: 'bitwig_api_read',
    input: { path: 'application.projectName', mode: 'raw' },
    expected: parsed => ({ op: 'read', path: parsed.path, mode: parsed.mode }),
  },
  {
    tool: 'bitwig_api_query',
    input: { path: 'application', method: 'getName', args: [] },
    expected: parsed => ({ op: 'query', ...parsed }),
  },
  {
    tool: 'bitwig_api_invoke',
    input: {
      path: 'application', method: 'cancel', context: 'offline-api-context',
      confirm: true, dryRun: true,
    },
    expected: parsed => ({ op: 'invoke', ...parsed }),
  },
  {
    tool: 'bitwig_midi',
    input: { request: { action: 'state' } },
    expected: parsed => ({ op: 'midi', ...parsed.request }),
  },
];

for (const scenario of cases) {
  test(scenario.tool + ' validates and dispatches the declared API command once', async () => {
    const definition = byName.get(scenario.tool);
    assert.ok(definition, scenario.tool + ' is registered');
    const input = z.object(definition.schema).parse(scenario.input);
    const calls = [];
    const service = {
      call: async command => {
        calls.push(structuredClone(command));
        return { success: true, verified: false, executed: false, executionUnknown: false, receipt: 'offline-only' };
      },
    };

    const result = await definition.handler(service, input);

    assert.deepEqual(calls, [scenario.expected(input)]);
    assert.equal(result.receipt, 'offline-only');
  });
}

test('API and MIDI dispatch cases pass through the registered MCP SDK call handler', async () => {
  const calls = [];
  const session = await connectOfflineMcpClient({
    async call(command) {
      calls.push(structuredClone(command));
      return {success: true, verified: false, executed: false, executionUnknown: false, receipt: 'offline-only'};
    },
  });
  try {
    for (const scenario of cases) {
      const definition = byName.get(scenario.tool);
      const response = await session.client.callTool({name: scenario.tool, arguments: scenario.input});
      assert.notEqual(response.isError, true, `${scenario.tool} returned an MCP error`);
      assert.equal(response.structuredContent.success, true, `${scenario.tool} lost its synthetic receipt`);
      assert.deepEqual(calls.at(-1), scenario.expected(z.object(definition.schema).parse(scenario.input)));
    }
    assert.equal(calls.length, cases.length);
  } finally {
    await session.close();
  }
});

test('bitwig_api_inspect preserves an unknown application receipt and quarantines createService before a follow-up', async () => {
  const definition = byName.get('bitwig_api_inspect');
  assert.ok(definition, 'bitwig_api_inspect is registered');
  const input = z.object(definition.schema).parse({ path: 'application' });
  const unknownReceipt = {
    success: false,
    verified: false,
    executed: null,
    executionUnknown: true,
    noAutomaticRetry: true,
    state: 'EXECUTION_UNKNOWN',
    error: { code: 'EXECUTION_UNKNOWN' },
  };
  const calls = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      projectName: 'Offline Inspect Fixture',
      extensionInstanceId: '00000000-0000-4000-8000-000000000091',
      buildId: 'inspect-receipt-test-build',
    },
    async call(command) {
      calls.push(structuredClone(command));
      return unknownReceipt;
    },
  };
  const service = createService(bridge);

  const result = await definition.handler(service, input);

  assert.deepEqual(calls, [{ op: 'inspect', path: 'application' }]);
  assert.strictEqual(result, unknownReceipt, 'the handler must preserve the original bridge receipt');
  assert.equal(result.executed, null);
  assert.equal(result.executionUnknown, true);
  assert.equal(result.noAutomaticRetry, true);
  assert.equal(service.nativeSafety.status.quarantined, true);

  await assert.rejects(
    definition.handler(service, input),
    error => error.code === 'NATIVE_SCOPE_QUARANTINED',
  );
  assert.equal(calls.length, 1, 'quarantine must stop the follow-up before a second bridge call');
});

test('bitwig_api_inspect returns a complete synthetic application receipt through the registered MCP SDK handler', async () => {
  const definition = byName.get('bitwig_api_inspect');
  assert.ok(definition, 'bitwig_api_inspect is registered');
  const input = z.object(definition.schema).parse({ path: 'application' });
  const effects = [
    { target: 'project.getRootTrackGroup.channelId', apiCall: 'StringValue.get()', returned: true },
    { target: 'application.projectName', apiCall: 'StringValue.get()', returned: true },
    { target: 'tracks.scrollPosition', apiCall: 'IntegerValue.get()', returned: true },
    { target: 'cursorTrack.channelId', apiCall: 'StringValue.get()', returned: true },
    { target: 'devices.scrollPosition', apiCall: 'IntegerValue.get()', returned: true },
  ];
  const receipt = {
    success: true,
    verified: true,
    executed: true,
    executionUnknown: false,
    state: 'TARGET_STATE_READ',
    executionScope: 'application_inspect_context_getters_only',
    verificationScope: 'inspection_metadata_and_five_observed_context_getters_only',
    enteredApiCalls: 5,
    returnedApiCalls: 5,
    data: {
      target: 'application',
      methods: [{ name: 'getName', signature: 'public java.lang.String Application.getName()', returnType: 'String', parameters: [], deprecated: false, callable: true }],
      children: ['application.projectName'],
      context: 'synthetic-complete-application-context',
    },
    nativeCallEvidence: {
      available: true,
      coverage: 'instrumented_public_api_calls_only',
      entered: 5,
      returned: 5,
      effectsTruncated: false,
      untrackedMutationPossible: false,
      effects,
    },
  };
  const calls = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      projectName: 'Synthetic API Inspect Project',
      extensionInstanceId: '00000000-0000-4000-8000-000000000093',
      buildId: 'synthetic-api-inspect-success-build',
    },
    async call(command) {
      calls.push(structuredClone(command));
      return receipt;
    },
  };
  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({ name: 'bitwig_api_inspect', arguments: input });
    assert.notEqual(response.isError, true, 'the SDK call succeeds');
    const { requestId, ...structuredReceipt } = response.structuredContent;
    assert.equal(typeof requestId, 'string', 'the MCP handler adds a request correlation ID');
    assert.deepEqual(structuredReceipt, receipt, 'the complete synthetic read receipt survives the MCP handler');
    assert.deepEqual(calls, [{ op: 'inspect', path: 'application' }], 'exactly one inspect command reaches the synthetic service');
    assert.equal(service.nativeSafety.status.quarantined, false, 'the complete known read receipt does not quarantine the synthetic bridge');
  } finally {
    await session.close();
  }
});

test('bitwig_api_inspect quarantines a successful generic receipt without execution status before follow-up', async () => {
  const definition = byName.get('bitwig_api_inspect');
  assert.ok(definition, 'bitwig_api_inspect is registered');
  const input = z.object(definition.schema).parse({ path: 'application.projectName' });
  const calls = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      projectName: 'Offline Inspect Fixture',
      extensionInstanceId: '00000000-0000-4000-8000-000000000092',
      buildId: 'inspect-generic-receipt-test-build',
    },
    async call(command) {
      calls.push(structuredClone(command));
      return { success: true, verified: true, data: { target: input.path, context: 'synthetic-partial-context' } };
    },
  };
  const service = createService(bridge);

  const result = await definition.handler(service, input);

  assert.deepEqual(calls, [{ op: 'inspect', path: 'application.projectName' }]);
  assert.equal(result.success, true, 'the original response is preserved for its caller');
  assert.equal(result.executed, undefined, 'the synthetic response has no execution receipt');
  assert.equal(service.nativeSafety.status.quarantined, true, 'a successful inspect without an explicit execution boolean is uncertain');

  await assert.rejects(
    service.call({ op: 'read', path: 'application.projectName' }),
    error => error.code === 'NATIVE_SCOPE_QUARANTINED',
  );
  assert.equal(calls.length, 1, 'quarantine must stop the follow-up before a second bridge call');
});

test('bitwig_midi rejects SysEx sent to NoteInput before handler dispatch', async () => {
  const definition = byName.get('bitwig_midi');
  assert.ok(definition, 'bitwig_midi is registered');
  let serviceCalls = 0;
  const service = {
    async call() {
      serviceCalls++;
      return {success: true};
    },
  };
  let parseError;

  try {
    const input = z.object(definition.schema).parse({
      request: {
        action: 'send', destination: 'noteInput', port: 0,
        message: {type: 'sysex', hex: 'F07D01F7'},
        context: 'offline-midi-context', confirm: true,
        allowUnverifiedDestination: true, dryRun: true,
      },
    });
    await definition.handler(service, input);
  } catch (error) {
    parseError = error;
  }

  assert.ok(parseError?.issues?.some(issue => issue.message.includes('SysEx benötigt einen MIDI-Ausgang')),
    'SysEx on a NoteInput destination must fail the registered tool schema');
  assert.equal(serviceCalls, 0, 'schema rejection must happen before command dispatch');
});

test('bitwig_api_invoke rejects an unconfirmed call before service dispatch', async () => {
  const definition = byName.get('bitwig_api_invoke');
  assert.ok(definition, 'bitwig_api_invoke is registered');
  const serviceCalls = [];
  const service = {
    async call(command) {
      serviceCalls.push(structuredClone(command));
      return { success: true };
    },
  };
  let inputError;

  try {
    const input = z.object(definition.schema).parse({
      path: 'application',
      method: 'cancel',
      args: [],
      context: 'offline-api-context',
      confirm: false,
      dryRun: true,
    });
    await definition.handler(service, input);
  } catch (error) {
    inputError = error;
  }

  assert.ok(inputError?.issues?.some(issue => issue.path.includes('confirm')),
    'confirm must be the literal true before an API invocation can be dispatched');
  assert.deepEqual(serviceCalls, [], 'an unconfirmed API invocation must not reach the service');
});

test('bitwig_api_set_value forwards the validated compare-and-set request to the synthetic service', async () => {
  const definition = byName.get('bitwig_api_set_value');
  assert.ok(definition);
  const input = z.object(definition.schema).parse({
    path: 'application.panelLayout',
    value: 'left',
    expectedCurrent: 'right',
  });
  const calls = [];
  const service = {
    set: async (path, value, options) => {
      calls.push({ path, value, options: structuredClone(options) });
      return { success: true, verified: false, executed: false, executionUnknown: false, receipt: 'offline-only' };
    },
  };

  const result = await definition.handler(service, input);

  assert.deepEqual(calls, [{ path: input.path, value: input.value, options: input }]);
  assert.equal(result.receipt, 'offline-only');
});

test('bitwig_api_set_value MCP route reads the observed context before one synthetic set and preserves its receipt', async () => {
  const path = 'application.panelLayout';
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 1,
    scopeGeneration: 1,
    state: {
      buildId: 'b'.repeat(64),
      extensionInstanceId: '22222222-2222-4222-8222-222222222222',
      projectName: 'Offline API Set-Value Test',
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'read' && command.path === path) {
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          value: 'right',
          context: 'synthetic-observed-context',
          observedRevision: 4,
        };
      }
      if (command.op === 'set' && command.path === path) {
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'TARGET_STATE_VERIFIED',
          target: path,
          previous: 'right',
          requested: 'left',
          actual: 'left',
          getterPasses: 2,
          verificationScope: 'requested_observed_value_and_bound_project_scope',
        };
      }
      assert.fail(`Unexpected offline Bridge command: ${JSON.stringify(command)}`);
    },
  };
  const session = await connectOfflineMcpClient(createService(bridge));
  try {
    const response = await session.client.callTool({
      name: 'bitwig_api_set_value',
      arguments: { path, value: 'left', expectedCurrent: 'right' },
    });

    assert.notEqual(response.isError, true);
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.verified, true);
    assert.equal(response.structuredContent.executed, true);
    assert.equal(response.structuredContent.executionUnknown, false);
    assert.equal(response.structuredContent.actual, 'left');
    assert.equal(response.structuredContent.getterPasses, 2);
    assert.equal(response.structuredContent.verificationScope, 'requested_observed_value_and_bound_project_scope');
    const { requestId, ...receipt } = response.structuredContent;
    assert.equal(typeof requestId, 'string');
    assert.deepEqual(receipt, {
      success: true,
      verified: true,
      executed: true,
      executionUnknown: false,
      state: 'TARGET_STATE_VERIFIED',
      target: path,
      previous: 'right',
      requested: 'left',
      actual: 'left',
      getterPasses: 2,
      verificationScope: 'requested_observed_value_and_bound_project_scope',
    });
    assert.deepEqual(commands, [
      { op: 'read', path, mode: 'normalized' },
      {
        path,
        value: 'left',
        mode: 'normalized',
        expectedCurrent: 'right',
        dryRun: false,
        tolerance: 1e-6,
        op: 'set',
        context: 'synthetic-observed-context',
      },
    ]);
  } finally {
    await session.close();
  }
});

test('bitwig_api_invoke preserves UNKNOWN and quarantines the next MCP call before another Bridge dispatch', async () => {
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 1,
    scopeGeneration: 1,
    state: {
      buildId: 'c'.repeat(64),
      extensionInstanceId: '33333333-3333-4333-8333-333333333333',
      projectName: 'Offline API Invoke UNKNOWN Test',
    },
    async call(command) {
      commands.push(structuredClone(command));
      return {
        success: false,
        verified: false,
        executed: null,
        executionUnknown: true,
        state: 'EXECUTION_UNKNOWN',
        noAutomaticRetry: true,
        error: { code: 'EXECUTION_UNKNOWN', message: 'Synthetic UNKNOWN fixture; do not retry.' },
      };
    },
  };
  const session = await connectOfflineMcpClient(createService(bridge));
  const input = {
    path: 'application',
    method: 'cancel',
    args: [],
    context: 'synthetic-api-context',
    confirm: true,
  };
  try {
    const first = await session.client.callTool({ name: 'bitwig_api_invoke', arguments: input });
    assert.equal(first.isError, true);
    assert.equal(first.structuredContent.success, false);
    assert.equal(first.structuredContent.verified, false);
    assert.equal(first.structuredContent.executed, null);
    assert.equal(first.structuredContent.executionUnknown, true);
    assert.equal(first.structuredContent.noAutomaticRetry, true);
    assert.equal(first.structuredContent.error.code, 'EXECUTION_UNKNOWN');
    assert.equal(commands.length, 1);

    const second = await session.client.callTool({ name: 'bitwig_api_invoke', arguments: input });
    assert.equal(second.isError, true);
    assert.equal(second.structuredContent.success, false);
    assert.equal(second.structuredContent.error.code, 'NATIVE_SCOPE_QUARANTINED');
    assert.equal(commands.length, 1, 'the quarantined follow-up must be rejected before any second Bridge dispatch');
  } finally {
    await session.close();
  }
});
